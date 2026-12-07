import { describe, expect, it, vi } from "vitest";
import { showPaid } from "../src/browser/app";

describe("paid response", () => {
  it("redirects to the receipt return URL", async () => {
    const open = vi.fn();
    const replaceDocument = vi.fn();

    await showPaid(
      new Response(JSON.stringify({ returnUrl: "https://shop.test/thanks" }), {
        headers: { "content-type": "application/json" },
      }),
      { open, replaceDocument },
    );

    expect(open).toHaveBeenCalledWith("https://shop.test/thanks");
    expect(replaceDocument).not.toHaveBeenCalled();
  });

  it("opens a JSON response as a blob", async () => {
    const open = vi.fn();
    const replaceDocument = vi.fn();
    const createObjectURL = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:https://shop.test/paid");
    const body = '{"message":"<paid> & ready"}';

    await showPaid(
      new Response(body, {
        headers: { "content-type": "application/json; charset=utf-8" },
      }),
      { open, replaceDocument },
    );

    expect(replaceDocument).not.toHaveBeenCalled();
    expect(open).toHaveBeenCalledWith("blob:https://shop.test/paid");
    expect(createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
    createObjectURL.mockRestore();
  });
});
