import { resolveDisplays, type DisplayIo } from "../src/browser/metadata";
import { base, gno, required, stellar } from "./fixtures";
import { describe, expect, it, vi } from "vitest";
import { type PageConfig } from "../src/types";

const io = (overrides: Partial<DisplayIo> = {}): DisplayIo => ({
  chain: vi.fn(async () => ({
    name: "Base Sepolia",
    rpcUrls: ["https://rpc.test"],
  })),
  token: vi.fn(async () => ({ symbol: "USDC", decimals: 6 })),
  ...overrides,
});

describe("display metadata", () => {
  it("reads the chain name and token details for an offer without extra.kite", async () => {
    const config: PageConfig = {};
    const displays = io();

    const changed = await resolveDisplays(required([base]), config, displays);

    expect(changed).toBe(true);
    expect(config.networks?.[base.network]).toEqual({
      name: "Base Sepolia",
      symbol: "USDC",
      decimals: 6,
    });
    expect(displays.token).toHaveBeenCalledWith(base.network, base.asset, [
      "https://rpc.test",
    ]);
  });

  it("keeps the paywall's own display fields and skips reading the token", async () => {
    const config: PageConfig = {
      networks: {
        [base.network]: { name: "Base", symbol: "USDC", decimals: 6 },
      },
    };
    const displays = io();

    expect(await resolveDisplays(required([base]), config, displays)).toBe(
      false,
    );
    expect(displays.chain).not.toHaveBeenCalled();
    expect(displays.token).not.toHaveBeenCalled();
  });

  it("fills Stellar and Gno amounts when the offer names only the asset", async () => {
    const config: PageConfig = {};
    const displays = io({ chain: vi.fn(async () => ({})) });

    await resolveDisplays(required([stellar, gno]), config, displays);

    expect(config.networks?.["stellar:testnet"]).toMatchObject({
      name: "Stellar Testnet",
      decimals: 7,
    });
    expect(config.networks?.["gno:test11"]).toMatchObject({
      name: "Gno.land test11",
      decimals: 6,
      symbol: "GNOT",
    });
  });

  it("keeps the fallback when the chain or token can't be read", async () => {
    const config: PageConfig = {};
    const displays = io({
      chain: vi.fn(async () => {
        throw new Error("offline");
      }),
    });

    expect(await resolveDisplays(required([base]), config, displays)).toBe(
      false,
    );
    expect(config.networks?.[base.network]).toBeUndefined();
    expect(displays.token).not.toHaveBeenCalled();
  });
});
