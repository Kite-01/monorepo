import type { PaymentRequirements } from "@x402/core/types";
import type { NetworkDisplay, PaywallConfig } from "../types";

/** A base-unit amount as a decimal, without trailing zeros. */
export const formatUnits = (amount: string, decimals: number) => {
  if (!/^\d+$/.test(amount)) {
    return amount;
  }

  const digits = amount.padStart(decimals + 1, "0");
  const whole = digits
    .slice(0, digits.length - decimals)
    .replace(/^0+(?=\d)/, "");
  const fraction = digits.slice(digits.length - decimals).replace(/0+$/, "");

  return fraction ? `${whole}.${fraction}` : whole;
};

/**
 * A base-unit amount for people: digits grouped, and at most `maxFraction`
 * decimals, rounded down, so a balance never reads as more than it is.
 */
export const formatAmount = (
  units: bigint | string,
  decimals: number,
  maxFraction = decimals,
) => {
  const exact = formatUnits(units.toString(), decimals);
  if (!/^\d+(\.\d+)?$/.test(exact)) {
    return exact;
  }

  const [whole = "0", fraction = ""] = exact.split(".");
  const kept = fraction.slice(0, maxFraction).replace(/0+$/, "");
  const grouped = BigInt(whole).toLocaleString("en-US");

  if (!kept && whole === "0" && /[1-9]/.test(fraction)) {
    return `<0.${"0".repeat(Math.max(maxFraction - 1, 0))}1`;
  }

  return kept ? `${grouped}.${kept}` : grouped;
};

export const formatPrice = (price: string | number, currency: string) => {
  const amount = Number(price);
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: 6,
    }).format(amount);
  } catch {
    // not an ISO 4217 code
    return `${price} ${currency}`;
  }
};

export const shortAddress = (address: string) => {
  return address.length > 14
    ? `${address.slice(0, 6)}…${address.slice(-4)}`
    : address;
};

const titleCase = (value: string) => {
  return value.charAt(0).toUpperCase() + value.slice(1);
};

/** How a network shows when the server didn't describe it. */
export const networkDisplay = (
  network: string,
  config: PaywallConfig,
): NetworkDisplay => {
  const given = config.networks?.[network];
  if (given) {
    return given;
  }

  const [namespace = network, reference = ""] = network.split(":");
  if (namespace === "stellar") {
    return {
      name:
        reference === "pubnet" ? "Stellar" : `Stellar ${titleCase(reference)}`,
    };
  }

  if (namespace === "near") {
    return {
      name: reference === "mainnet" ? "NEAR" : `NEAR ${titleCase(reference)}`,
    };
  }

  if (namespace === "gno") {
    return { name: `Gno.land ${reference}` };
  }

  if (namespace === "eip155") {
    return { name: `EVM chain ${reference}` };
  }

  return { name: network };
};

/** What a chain charges, such as "0.01 USDC", or null without its token's details. */
export const chainAmount = (
  requirements: PaymentRequirements,
  display: NetworkDisplay,
) => {
  if (display.decimals === undefined) {
    return null;
  }

  const amount = formatAmount(requirements.amount, display.decimals);
  return display.symbol ? `${amount} ${display.symbol}` : amount;
};
