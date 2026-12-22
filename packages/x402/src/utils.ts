import {
  decodePaymentSignatureHeader,
  type HTTPRequestContext,
} from "@x402/core/http";

export const resolveValue = async <T>(
  value: T | ((context: HTTPRequestContext) => T | Promise<T>),
  context: unknown,
): Promise<T> => {
  return typeof value === "function"
    ? await (value as (context: HTTPRequestContext) => T | Promise<T>)(
        context as HTTPRequestContext,
      )
    : value;
};

export const priceOf = (price: number | string) => {
  const value = String(price);
  if (!/^\d+(\.\d+)?$/.test(value) || Number(value) <= 0) {
    throw new Error(`price must be a positive amount, got ${value}`);
  }

  return value.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
};

export const paidFor = (paymentHeader: string | undefined) => {
  if (!paymentHeader) {
    return undefined;
  }

  try {
    return decodePaymentSignatureHeader(paymentHeader).accepted;
  } catch {
    return undefined;
  }
};

const unique = (networks: string[]) => [...new Set(networks)];

export const resolveNetworks = (
  available: string[],
  filter: { include?: string[]; exclude?: string[] } = {},
) => {
  const include = filter.include?.length ? filter.include : undefined;
  const exclude = unique(filter.exclude ?? []);
  const allowed = unique(include ?? available);
  const known = new Set(available);

  for (const network of allowed) {
    if (!known.has(network))
      throw new Error(
        `Kite does not take x402 payments on ${network} for this app`,
      );
  }

  if (include) {
    const contradiction = include.find((network) => exclude.includes(network));
    if (contradiction)
      throw new Error(
        `${contradiction} is in both include and exclude; pick one`,
      );
  }

  const excluded = new Set(exclude);
  return allowed.filter((network) => !excluded.has(network));
};

export const networksKey = (networks?: string[]) => {
  return networks?.length ? unique(networks).sort().join(",") : "*";
};
