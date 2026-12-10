import { describe, expect, it, vi } from "vitest";
import { showPaid } from "../src/browser/app";

describe("paid response", () => {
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

  it("replaces the page with HTML", async () => {
    const open = vi.fn();
    const replaceDocument = vi.fn();

    await showPaid(
      new Response("<p>paid</p>", {
        headers: { "content-type": "text/html; charset=utf-8" },
      }),
      { open, replaceDocument },
    );

    expect(replaceDocument).toHaveBeenCalledWith("<p>paid</p>");
    expect(open).not.toHaveBeenCalled();
  });
});
