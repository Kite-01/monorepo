import { decodePaymentSignatureHeader } from "@x402/core/http";

export const familyOf = (network: string) => {
  const family = network.split(":")[0];
  if (family === "eip155" || family === "stellar" || family === "gno") {
    return family;
  }

  return undefined;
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
