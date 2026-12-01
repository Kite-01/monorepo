import { describe, expect, it, vi } from "vitest";
import { createGno, paymentTx, type Adena } from "../src/browser/gno";
import { gno } from "./fixtures";

const ok = <T>(data: T) => ({
  status: "success" as const,
  type: "SUCCESS",
  message: "",
  data,
});

const fakeAdena = (chainId = "test11") => {
  return {
    AddEstablish: vi.fn(async () => ok({})),
    GetAccount: vi.fn(async () => ok({ address: "g1payer", chainId })),
    AddNetwork: vi.fn(async () => ok({})),
    SwitchNetwork: vi.fn(async () => ok({})),
    SignTx: vi.fn(async () => ok({ encodedTransaction: "c2lnbmVk" })),
  } satisfies Adena;
};

const context = { config: {}, choose: vi.fn() };

describe("gno", () => {
  it("signs a bank send of the amount to payTo, without broadcasting", async () => {
    const adena = fakeAdena();
    const connected = (await createGno({ adena } as never).connect(
      gno,
      context,
    ))!;

    expect(connected.address).toBe("g1payer");
    expect(await connected.pay(gno)).toEqual({ transaction: "c2lnbmVk" });
    expect(adena.SignTx).toHaveBeenCalledWith({
      messages: [
        {
          type: "/bank.MsgSend",
          value: {
            from_address: "g1payer",
            to_address: gno.payTo,
            amount: "250000ugnot",
          },
        },
      ],
      gasFee: 100_000,
      gasWanted: 10_000_000,
      memo: "",
    });
  });

  it("switches Adena to the requirements' chain", async () => {
    const adena = fakeAdena("portal-loop");
    adena.GetAccount.mockResolvedValueOnce(
      ok({ address: "g1payer", chainId: "portal-loop" }),
    );
    adena.GetAccount.mockResolvedValueOnce(
      ok({ address: "g1payer", chainId: "test11" }),
    );

    await createGno({ adena } as never).connect(gno, context);

    expect(adena.SwitchNetwork).toHaveBeenCalledWith("test11");
  });

  it("refuses requirements in anything but ugnot", () => {
    expect(() =>
      paymentTx("g1payer", { ...gno, asset: "gno.land/r/demo/foo20" }),
    ).toThrow(/ugnot only/);
  });

  it("asks for Adena when it isn't installed", async () => {
    await expect(createGno({} as never).connect(gno, context)).rejects.toThrow(
      /Install Adena/,
    );
  });
});
