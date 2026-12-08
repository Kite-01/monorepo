import {
  decodePaymentRequiredHeader,
  decodePaymentResponseHeader,
  encodePaymentSignatureHeader,
} from "@x402/core/http";
import type {
  PaymentRequired,
  PaymentRequirements,
  SettleResponse,
} from "@x402/core/types";
import { appendPaymentIdentifierToExtensions } from "@x402/extensions/payment-identifier";

export type Submitted =
  /** The resource, paid for. */
  | { kind: "paid"; response: Response; settlement: SettleResponse | null }
  /** The server wants a payment again, with its reason in `required.error`. */
  | { kind: "refused"; required: PaymentRequired }
  /** Settlement didn't finish while the page waited. */
  | { kind: "pending"; settlement: SettleResponse | null }
  | { kind: "failed"; response: Response };

export type SubmitOptions = {
  url: string;
  required: PaymentRequired;
  accepted: PaymentRequirements;
  payload: Record<string, unknown>;
  fetch?: typeof fetch;
  wait?: (ms: number) => Promise<unknown>;
  attempts?: number;
  intervalMs?: number;
  /** Called with the encoded payment signature before it's sent, so a pending payment can be resumed without signing again. */
  onSignature?: (signature: string) => void;
};

export type SubmitSignatureOptions = {
  url: string;
  signature: string;
  fetch?: typeof fetch;
  wait?: (ms: number) => Promise<unknown>;
  attempts?: number;
  intervalMs?: number;
};

const NavigationAccept =
  "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";

const settlementOf = (response: Response) => {
  const header = response.headers.get("PAYMENT-RESPONSE");
  if (!header) {
    return null;
  }

  try {
    return decodePaymentResponseHeader(header);
  } catch {
    return null;
  }
};

export const submitSignature = async (
  options: SubmitSignatureOptions,
): Promise<Submitted> => {
  const {
    fetch: request = globalThis.fetch.bind(globalThis),
    wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    attempts = 10,
    intervalMs = 2_000,
  } = options;

  let settlement: SettleResponse | null = null;

  for (let attempt = 0; attempt < attempts; attempt++) {
    if (attempt) {
      await wait(intervalMs);
    }

    const response = await request(options.url, {
      headers: {
        "PAYMENT-SIGNATURE": options.signature,
        Accept: NavigationAccept,
      },
      credentials: "same-origin",
      cache: "no-store",
    });

    settlement = settlementOf(response) ?? settlement;

    if (response.status !== 402) {
      return response.ok
        ? { kind: "paid", response, settlement }
        : { kind: "failed", response };
    }

    const required = response.headers.get("PAYMENT-REQUIRED");
    if (required) {
      try {
        return {
          kind: "refused",
          required: decodePaymentRequiredHeader(required),
        };
      } catch {
        return {
          kind: "failed",
          response,
        };
      }
    }

    if (!response.headers.has("PAYMENT-RESPONSE")) {
      return {
        kind: "failed",
        response,
      };
    }
  }

  return {
    kind: "pending",
    settlement,
  };
};

export const submit = async (options: SubmitOptions): Promise<Submitted> => {
  const extensions = options.required.extensions
    ? structuredClone(options.required.extensions)
    : undefined;

  if (extensions) {
    appendPaymentIdentifierToExtensions(extensions);
  }

  const signature = encodePaymentSignatureHeader({
    x402Version: 2,
    resource: options.required.resource,
    accepted: options.accepted,
    payload: options.payload,
    ...(extensions ? { extensions } : {}),
  });

  options.onSignature?.(signature);

  return submitSignature({
    url: options.url,
    signature,
    fetch: options.fetch,
    wait: options.wait,
    attempts: options.attempts,
    intervalMs: options.intervalMs,
  });
};
