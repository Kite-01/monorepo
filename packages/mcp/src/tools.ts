import { KiteError, type Kite } from "@kite-01/sdk";
import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import spec from "../../../openapi/kite.json";
import * as schemas from "./gen/zod.gen";

type Operation = {
  operationId: string;
  summary?: string;
  parameters?: {
    in: string;
    required?: boolean;
  }[];
};

type Call = (options: object) => Promise<{
  data: unknown;
}>;

const generated = schemas as unknown as Record<string, z.ZodType>;

const pascal = (id: string) => {
  return id.replace(/(^|\.)(\w)/g, (_, _dot, c: string) => c.toUpperCase());
};

const snake = (id: string) => {
  return id.replace(/\./g, "_").replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
};

const json = (data: unknown) => {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(data),
      },
    ],
  };
};

const structured = (data: object) => {
  return {
    ...json(data),
    structuredContent: data as Record<string, unknown>,
  };
};

const outputSchema = (operation: Operation) => {
  const response = generated[`z${pascal(operation.operationId)}Response`];
  if (operation.operationId !== "paymentLinks.create") {
    return response;
  }

  return (response as z.ZodObject).extend({
    url: z.url(),
  });
};

const inputSchema = (operation: Operation) => {
  const name = pascal(operation.operationId);
  const path = generated[`z${name}Path`];
  const query = generated[`z${name}Query`];
  const body = generated[`z${name}Body`];
  const queryRequired = operation.parameters?.some(
    (parameter) => parameter.in === "query" && parameter.required,
  );

  return z.object({
    ...(path && { path }),
    ...(query && { query: queryRequired ? query : query.optional() }),
    ...(body && { body }),
  });
};

export const operations = Object.entries(spec.paths).flatMap(
  ([path, methods]) => {
    return Object.entries(methods as Record<string, Operation>).map(
      ([method, operation]) => {
        return {
          path,
          method,
          ...operation,
        };
      },
    );
  },
);

export const registerTools = (
  server: McpServer,
  kite: Kite,
  baseUrl: string,
) => {
  for (const operation of operations) {
    const path = operation.operationId.split(".");
    const action = path.pop()!;
    let api = kite as unknown as Record<string, unknown>;
    for (const part of path) {
      api = api[part] as Record<string, unknown>;
    }

    server.registerTool(
      snake(operation.operationId),
      {
        description: `${operation.summary}: ${operation.method.toUpperCase()} ${operation.path}`,
        inputSchema: inputSchema(operation),
        outputSchema: outputSchema(operation),
        annotations: {
          readOnlyHint: operation.method === "get",
          destructiveHint: operation.method === "delete",
        },
      },

      async (options) => {
        try {
          const call = api[action] as Call;
          const { data } = (await call.call(api, options)) as {
            data: object;
          };

          if (operation.operationId !== "paymentLinks.create") {
            return structured(data);
          }

          const { id } = data as {
            id: string;
          };

          return structured({
            ...data,
            url: new URL(`/pay/${id}`, baseUrl).href,
          });
        } catch (error) {
          if (!(error instanceof KiteError)) {
            throw error;
          }

          const { status, code, message } = error;
          return {
            ...json({ status, code, message }),
            isError: true,
          };
        }
      },
    );
  }

  server.registerTool(
    "discover_x402_resources",
    {
      description: "List recently paid HTTP resources in Kite's x402 catalog",
      inputSchema: {
        type: z.literal("http").optional(),
        limit: z.number().int().min(1).max(100).optional(),
        offset: z.number().int().min(0).optional(),
        appId: z.uuid().optional(),
      },
      annotations: {
        readOnlyHint: true,
      },
    },
    async ({ type, limit, offset, appId }) => {
      const url = new URL("/api/x402/discovery/resources", baseUrl);
      if (type) url.searchParams.set("type", type);
      if (limit !== undefined) url.searchParams.set("limit", String(limit));
      if (offset !== undefined) url.searchParams.set("offset", String(offset));
      if (appId) url.searchParams.set("appId", appId);

      const response = await fetch(url.toString());
      const data: unknown = await response.json();
      if (!response.ok) {
        return {
          ...json(data),
          isError: true,
        };
      }

      if (typeof data !== "object" || data === null) {
        throw new Error("Kite returned an invalid x402 discovery response");
      }

      return structured(data);
    },
  );
};
