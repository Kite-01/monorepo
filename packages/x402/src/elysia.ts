import {
  FacilitatorResponseError,
  SETTLEMENT_OVERRIDES_HEADER,
  checkIfBazaarNeeded,
  getFacilitatorResponseError,
  prepareHttpServer,
  withPrivateCacheControl,
  x402HTTPResourceServer,
  type HTTPAdapter,
  type HTTPRequestContext,
  type HTTPResponseInstructions,
  type PaywallConfig,
  type PaywallProvider,
  type RoutesConfig,
  type x402ResourceServer,
} from "@x402/core/server";
import { Elysia } from "elysia";

class ElysiaAdapter implements HTTPAdapter {
  private url: URL;

  constructor(private readonly request: Request) {
    this.url = new URL(request.url);
  }

  getHeader = (name: string) => this.request.headers.get(name) ?? undefined;
  getMethod = () => this.request.method;
  getPath = () => this.url.pathname;
  getUrl = () => this.request.url;
  getAcceptHeader = () => this.request.headers.get("accept") ?? "";
  getUserAgent = () => this.request.headers.get("user-agent") ?? "";

  getQueryParams = () => {
    const params: Record<string, string | string[]> = {};
    for (const key of new Set(this.url.searchParams.keys())) {
      const values = this.url.searchParams.getAll(key);
      params[key] = values.length === 1 ? values[0]! : values;
    }

    return params;
  };

  getQueryParam = (name: string) => this.getQueryParams()[name];
}

type Verified = Extract<
  Awaited<ReturnType<x402HTTPResourceServer["processHTTPRequest"]>>,
  { type: "payment-verified" }
> & { context: HTTPRequestContext };

const json = (body: unknown, status: number, headers?: HeadersInit) => {
  const response = new Response(JSON.stringify(body), {
    status,
    headers,
  });
  response.headers.set("content-type", "application/json");
  return response;
};

const instructed = (response: HTTPResponseInstructions) => {
  if (response.isHtml) {
    return new Response(String(response.body ?? ""), {
      status: response.status,
      headers: {
        ...response.headers,
        "content-type": "text/html; charset=utf-8",
      },
    });
  }

  return json(response.body ?? {}, response.status, response.headers);
};

const facilitatorError = (error: Error) => json({ error: error.message }, 502);

const internalError = (error: unknown) => {
  console.error(error);
  return json({ error: "Internal Server Error" }, 500);
};

// what Elysia would have sent for a handler's return value
const toResponse = (
  value: unknown,
  set: { status?: number | string; headers: Record<string, unknown> },
) => {
  const status = typeof set.status === "number" ? set.status : 200;
  const headers = new Headers();
  for (const [name, header] of Object.entries(set.headers)) {
    if (header !== undefined) headers.set(name, String(header));
  }

  if (value instanceof Response) {
    for (const [name, header] of headers) {
      if (!value.headers.has(name)) value.headers.set(name, header);
    }
    return value;
  }

  if (value === undefined || value === null) {
    return new Response(null, { status, headers });
  }

  if (typeof value === "object" && !(value instanceof Blob)) {
    if (!headers.has("content-type")) {
      headers.set("content-type", "application/json");
    }
    return new Response(JSON.stringify(value), { status, headers });
  }

  if (!headers.has("content-type") && typeof value === "string") {
    headers.set("content-type", "text/plain");
  }
  return new Response(value as BodyInit, { status, headers });
};

/**
 * x402's payment middleware for Elysia, built on `x402HTTPResourceServer` the
 * same way `@x402/hono` is: it verifies a payment, runs the route, and settles
 * only when the route answered below 400.
 */
export const paymentMiddlewareFromHTTPServer = (
  httpServer: x402HTTPResourceServer,
  paywallConfig?: PaywallConfig,
  paywall?: PaywallProvider,
  syncFacilitatorOnStart = true,
) => {
  const { init } = prepareHttpServer(
    httpServer,
    paywall,
    syncFacilitatorOnStart,
  );
  const verified = new WeakMap<Request, Verified>();

  let bazaar: Promise<void> | null = null;
  if (checkIfBazaarNeeded(httpServer.routes)) {
    bazaar = import("@x402/extensions/bazaar")
      .then(
        ({ bazaarResourceServerExtension, validateBazaarRouteExtensions }) => {
          if (!httpServer.server.hasExtension("bazaar")) {
            httpServer.server.registerExtension(bazaarResourceServerExtension);
          }
          validateBazaarRouteExtensions(httpServer.routes);
        },
      )
      .catch((error) =>
        console.error("Failed to load bazaar extension:", error),
      );
  }

  return new Elysia({ name: "@kite-01/x402" })
    .onBeforeHandle({ as: "global" }, async ({ request }) => {
      const adapter = new ElysiaAdapter(request);
      const path = adapter.getPath();
      let decodedPath = path;
      try {
        decodedPath = decodeURIComponent(path);
      } catch {}

      const context: HTTPRequestContext = {
        adapter,
        path,
        decodedPath,
        method: request.method,
        paymentHeader:
          adapter.getHeader("payment-signature") ??
          adapter.getHeader("x-payment"),
      };

      if (!httpServer.requiresPayment(context)) return;

      if (syncFacilitatorOnStart) {
        try {
          await init();
        } catch (error) {
          const failure = getFacilitatorResponseError(error);
          return failure ? facilitatorError(failure) : internalError(error);
        }
      }

      if (bazaar) {
        await bazaar;
        bazaar = null;
      }

      let result;
      try {
        result = await httpServer.processHTTPRequest(context, paywallConfig);
      } catch (error) {
        return error instanceof FacilitatorResponseError
          ? facilitatorError(error)
          : internalError(error);
      }

      if (result.type === "payment-error") {
        return instructed(result.response);
      }

      if (result.type === "payment-verified") {
        verified.set(request, { ...result, context });
      }
    })
    .onError({ as: "global" }, async ({ request, error }) => {
      const payment = verified.get(request);
      if (!payment) return;
      verified.delete(request);

      const cancelled = await payment.cancellationDispatcher.cancel({
        reason: "handler_threw",
        error,
      });
      if (!payment.beforeHandlerSettlement && !cancelled) return;

      const response = internalError(error);
      const headers = httpServer.createFailurePathSettlementHeaders(
        cancelled,
        payment.beforeHandlerSettlement,
        payment.paymentPayload,
        response.headers.get("cache-control"),
      );
      for (const [name, value] of Object.entries(headers ?? {})) {
        response.headers.set(name, value);
      }

      return response;
    })
    .mapResponse({ as: "global" }, async ({ request, responseValue, set }) => {
      const payment = verified.get(request);
      if (!payment) return;
      verified.delete(request);

      const response = toResponse(responseValue, set);

      if (response.status >= 400) {
        const cancelled = await payment.cancellationDispatcher.cancel({
          reason: "handler_failed",
          responseStatus: response.status,
        });
        response.headers.delete(SETTLEMENT_OVERRIDES_HEADER);
        const headers = httpServer.createFailurePathSettlementHeaders(
          cancelled,
          payment.beforeHandlerSettlement,
          payment.paymentPayload,
          response.headers.get("cache-control"),
        );
        for (const [name, value] of Object.entries(headers ?? {})) {
          response.headers.set(name, value);
        }

        return response;
      }

      try {
        const responseBody = Buffer.from(await response.arrayBuffer());
        const responseHeaders: Record<string, string> = {};
        response.headers.forEach((value, name) => {
          responseHeaders[name] = value;
        });

        const settled = await httpServer.processSettlement(
          payment.paymentPayload,
          payment.paymentRequirements,
          payment.declaredExtensions,
          { request: payment.context, responseBody, responseHeaders },
          undefined,
          payment.beforeHandlerSettlement,
        );

        if (!settled.success) {
          return instructed(settled.response);
        }

        const paid = new Response(responseBody, {
          status: response.status,
          headers: response.headers,
        });
        paid.headers.delete("transfer-encoding");
        for (const [name, value] of Object.entries(settled.headers)) {
          paid.headers.set(name, value);
        }
        paid.headers.set(
          "cache-control",
          withPrivateCacheControl(paid.headers.get("cache-control")),
        );
        paid.headers.delete(SETTLEMENT_OVERRIDES_HEADER);

        return paid;
      } catch (error) {
        if (error instanceof FacilitatorResponseError) {
          return facilitatorError(error);
        }

        console.error(error);
        return json({}, 402);
      }
    });
};

/** x402's payment middleware for Elysia: `app.use(paymentMiddleware(routes, server))`. */
export const paymentMiddleware = (
  routes: RoutesConfig,
  server: x402ResourceServer,
  paywallConfig?: PaywallConfig,
  paywall?: PaywallProvider,
  syncFacilitatorOnStart = true,
) =>
  paymentMiddlewareFromHTTPServer(
    new x402HTTPResourceServer(server, routes),
    paywallConfig,
    paywall,
    syncFacilitatorOnStart,
  );
