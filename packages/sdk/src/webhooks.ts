import { encoder, fromHex } from "./encoding";

/** The states a chain moves through, announced as Chain events. */
export type ChainStatus = "Live" | "Deactivated" | "Deleted";

/** The data of a Chain event. */
export type ChainEventData = {
  chainId: string;
  caip2Id: string;
  name: string;
  testnet: boolean;
  beta: boolean;
  settlementToken: {
    id: string;
    address: string;
    symbol: string;
    decimals: number;
  } | null;
  /** Whether Kite allows x402 on the chain at all. */
  x402: boolean;
  /** Whether payments on the chain can be paid out through CCTP. */
  CCTPPayout: boolean;
  /** Why, when there's more to say, e.g. a deploy dropped the chain. */
  reason?: string;
};

/** The states a CCTP payout moves through, announced as Payout events. */
export type PayoutStatus =
  "Pending" | "Burned" | "Attested" | "Delivered" | "Fallback" | "Failed";

/** The data of a Payout event. */
export type PayoutEventData = {
  transferId: string;
  status: PayoutStatus;
  destinationChainId: string;
  destinationCaip2Id: string;
  recipient: string;
  amount: string | null;
  maxFee: string;
  burnHash: string | null;
  burnExplorerUrl: string | null;
  destinationHash: string | null;
  destinationExplorerUrl: string | null;
  attested: boolean;
  attempts: number;
  error: string | null;
  createdAt: string;
  updatedAt: string;
};

/** The statuses of App, PriceFeed and Fee events. */
export type RecordStatus = "Created" | "Updated" | "Deleted";

/** The data of an App event. */
export type AppEventData = { appId: string; name: string };

export type WebhookEvent = {
  /** The delivery id; the same event retried keeps its eventId. */
  id: string;
  eventId: string;
  webhookId: string;
  /**
   * Chain, App, PriceFeed and Fee are system categories: they reach only
   * system webhooks, which the root key manages and which belong to no app.
   * Chain carries ChainEventData, App AppEventData, PriceFeed and Fee the row.
   * Payout events carry PayoutEventData.
   */
  category:
    | "Transfer"
    | "Deposit"
    | "Recovery"
    | "ExcessRefund"
    | "Chain"
    | "Payout"
    | "App"
    | "PriceFeed"
    | "Fee";
  previous: { status: string | null };
  current: { status: string };
  /**
   * For transfer events, the transfer with its quote, and the quote's
   * payment link (carrying your reference and meta) when it came from one.
   */
  data: unknown;
};

type HeaderBag = Headers | Record<string, string | string[] | undefined | null>;

export class WebhookVerificationError extends Error {
  override readonly name = "WebhookVerificationError";
}

const header = (headers: HeaderBag, name: string) => {
  if (headers instanceof Headers) return headers.get(name) ?? undefined;

  const match = Object.entries(headers).find(
    ([key]) => key.toLowerCase() === name,
  )?.[1];
  return Array.isArray(match) ? match[0] : (match ?? undefined);
};

/**
 * Checks a webhook delivery came from your Kite server and returns its event.
 * Pass the body exactly as it arrived, before any JSON parsing.
 */
export const verifyWebhook = async (input: {
  body: string | Uint8Array;
  headers: HeaderBag;
  secret: string;
  /** How old a delivery may be, in seconds. */
  tolerance?: number;
}): Promise<WebhookEvent> => {
  const signature = header(input.headers, "x-kite-signature");
  const timestamp = header(input.headers, "x-kite-timestamp");

  if (!signature || !timestamp) {
    throw new WebhookVerificationError(
      "x-kite-signature and x-kite-timestamp are required",
    );
  }

  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!/^\d+$/.test(timestamp) || !(age <= (input.tolerance ?? 300))) {
    throw new WebhookVerificationError(
      "The delivery is outside the allowed time window",
    );
  }

  const body =
    typeof input.body === "string"
      ? input.body
      : new TextDecoder().decode(input.body);

  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(input.secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );

  const expected = fromHex(signature);
  const valid =
    !!expected &&
    (await crypto.subtle.verify(
      "HMAC",
      key,
      expected,
      encoder.encode(`t=${timestamp}&${body}`),
    ));

  if (!valid) throw new WebhookVerificationError("Invalid webhook signature");
  return JSON.parse(body) as WebhookEvent;
};
