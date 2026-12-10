import {
  chainAmount,
  formatAmount,
  formatPrice,
  formatUnits,
  networkDisplay,
} from "../src/browser/format";
import { base, gno, solana, stellar } from "./fixtures";
import { describe, expect, it } from "vitest";
import { canPay, familyOf } from "../src/browser/families";

describe("format", () => {
  it("formats base units", () => {
    expect(formatUnits("10000", 6)).toBe("0.01");
    expect(formatUnits("1", 7)).toBe("0.0000001");
    expect(formatUnits("12500000", 6)).toBe("12.5");
    expect(formatUnits("5", 0)).toBe("5");
    expect(formatUnits("abc", 6)).toBe("abc");
  });

  it("groups digits and rounds balances down", () => {
    expect(formatAmount(25290065007n, 7, 4)).toBe("2,529.0065");
    expect(formatAmount(298784744n, 6, 4)).toBe("298.7847");
    expect(formatAmount(1_000_000_000n, 6, 4)).toBe("1,000");
    expect(formatAmount(5n, 6, 4)).toBe("<0.0001");
    expect(formatAmount(0n, 6, 4)).toBe("0");
    expect(formatAmount("455644", 6)).toBe("0.455644");
  });

  it("formats the price in its currency", () => {
    expect(formatPrice("0.01", "USD")).toMatch(/0\.01/);
    expect(formatPrice(5, "NOTACODE")).toBe("5 NOTACODE");
  });

  it("shows a chain's amount when the server describes its token", () => {
    expect(
      chainAmount(base, { name: "Base", symbol: "USDC", decimals: 6 }),
    ).toBe("0.01 USDC");
    expect(chainAmount(base, { name: "Base" })).toBeNull();
  });

  it("names networks the server didn't describe", () => {
    expect(networkDisplay("stellar:testnet", {})).toEqual({
      name: "Stellar Testnet",
    });
    expect(networkDisplay("stellar:pubnet", {}).name).toBe("Stellar");
    expect(
      networkDisplay("eip155:8453", {
        networks: { "eip155:8453": { name: "Base" } },
      }).name,
    ).toBe("Base");
  });

  it("pays on EVM, Stellar and Gno", () => {
    expect(familyOf(base.network)).toBe("eip155");
    expect(familyOf(stellar.network)).toBe("stellar");
    expect(familyOf(gno.network)).toBe("gno");
    expect(familyOf(solana.network)).toBeNull();
    expect(canPay("solana:mainnet")).toBe(false);
    expect(canPay("toString:x")).toBe(false);
    expect(canPay(base.network, ["stellar"])).toBe(false);
    expect(canPay(stellar.network, ["stellar"])).toBe(true);
  });
});
