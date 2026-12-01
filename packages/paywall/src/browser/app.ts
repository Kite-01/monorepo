import type {
  PaymentRequired,
  PaymentRequirements,
  SettleResponse,
} from "@x402/core/types";
import type { PaywallConfig } from "../types";
import { canPay, loadFamily } from "./families";
import {
  chainAmount,
  formatPrice,
  networkDisplay,
  shortAddress,
} from "./format";
import { styles } from "./styles";
import { submit, type Submitted } from "./submit";
import { WalletError, type Wallet, type WalletOption } from "./wallet";

type State =
  | { step: "choose" }
  | { step: "connecting"; accepted: PaymentRequirements }
  | { step: "connected"; accepted: PaymentRequirements; wallet: Wallet }
  | {
      step: "paying";
      accepted: PaymentRequirements;
      wallet: Wallet;
      status: string;
    }
  | {
      step: "done";
      accepted: PaymentRequirements;
      settlement: SettleResponse | null;
      content: Node | null;
    };

type Child = Node | string | null | undefined | false;

const h = (
  tag: string,
  props: Record<string, unknown> = {},
  ...children: Child[]
) => {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith("on") && typeof value === "function") {
      element.addEventListener(key.slice(2), value as EventListener);
    } else if (key === "className") {
      element.className = String(value);
    } else {
      element.setAttribute(key, String(value));
    }
  }

  for (const child of children) {
    if (child) element.append(child);
  }

  return element;
};

const messageOf = (error: unknown) => {
  if (error instanceof WalletError) return error.message;
  const message = (error as { message?: unknown })?.message;
  return typeof message === "string" && message
    ? message
    : "Something went wrong. Try again.";
};

export type AppOptions = {
  root: HTMLElement;
  paymentRequired: PaymentRequired;
  config: PaywallConfig;
  /** The URL that's paid for: the page's own. */
  url: string;
  /** Replaces the page with a paid HTML response. */
  replaceDocument?: (html: string) => void;
};

export const mount = (options: AppOptions) => {
  const { root, config, url } = options;
  let required = options.paymentRequired;
  let state: State = { step: "choose" };
  let error: string | null = required.error ?? null;

  const replaceDocument =
    options.replaceDocument ??
    ((html: string) => {
      document.open();
      document.write(html);
      document.close();
    });

  const style = document.createElement("style");
  style.textContent = styles;
  document.head.append(style);

  const set = (next: State, nextError: string | null = null) => {
    state = next;
    error = nextError;
    render();
  };

  const choose = (walletOptions: WalletOption[]) => {
    return new Promise<WalletOption | null>((resolve) => {
      const close = (option: WalletOption | null) => {
        dialog.remove();
        resolve(option);
      };

      const dialog = h(
        "div",
        { className: "dialog", role: "dialog", "aria-modal": "true" },
        h(
          "div",
          { className: "card" },
          h("p", { className: "label" }, "Choose a wallet"),
          h(
            "div",
            { className: "chains" },
            ...walletOptions.map((option) =>
              h(
                "button",
                {
                  className: "chain",
                  type: "button",
                  onclick: () => close(option),
                },
                option.icon
                  ? h("img", { src: option.icon, alt: "" })
                  : h("span", { className: "dot" }),
                h("span", { className: "name" }, option.name),
              ),
            ),
          ),
          h(
            "button",
            {
              className: "secondary",
              type: "button",
              onclick: () => close(null),
            },
            "Cancel",
          ),
        ),
      );

      document.body.append(dialog);
    });
  };

  const connect = async (accepted: PaymentRequirements) => {
    set({ step: "connecting", accepted });
    try {
      const family = await loadFamily(accepted.network);
      const wallet = await family.connect(accepted, { config, choose });
      set(
        wallet ? { step: "connected", accepted, wallet } : { step: "choose" },
      );
    } catch (caught) {
      set({ step: "choose" }, messageOf(caught));
    }
  };

  const finish = async (accepted: PaymentRequirements, result: Submitted) => {
    if (result.kind === "refused") {
      required = result.required;
      set(
        { step: "choose" },
        required.error ?? "The payment was refused. Try again.",
      );
      return;
    }

    if (result.kind === "pending") {
      set(
        { step: "choose" },
        "The payment is still settling. Reload this page in a minute; don't pay again.",
      );
      return;
    }

    if (result.kind === "failed") {
      set(
        { step: "choose" },
        `The server answered ${result.response.status}. Try again.`,
      );
      return;
    }

    const { response, settlement } = result;
    const type = response.headers.get("content-type") ?? "";
    if (type.includes("text/html")) {
      replaceDocument(await response.text());
      return;
    }

    let content: Node | null = null;
    if (type.startsWith("image/")) {
      const src = URL.createObjectURL(await response.blob());
      content = h("img", { src, alt: "" });
    } else if (
      type.startsWith("text/") ||
      type.includes("json") ||
      type.includes("xml")
    ) {
      content = document.createTextNode(await response.text());
    } else {
      const href = URL.createObjectURL(await response.blob());
      content = h("a", { href, download: "" }, "Download what you paid for");
    }

    set({ step: "done", accepted, settlement, content });
  };

  const pay = async (accepted: PaymentRequirements, wallet: Wallet) => {
    set({
      step: "paying",
      accepted,
      wallet,
      status: "Confirm the payment in your wallet…",
    });
    let payload: Record<string, unknown>;
    try {
      payload = await wallet.pay(accepted);
    } catch (caught) {
      set({ step: "connected", accepted, wallet }, messageOf(caught));
      return;
    }

    set({ step: "paying", accepted, wallet, status: "Settling the payment…" });
    try {
      await finish(
        accepted,
        await submit({ url, required, accepted, payload }),
      );
    } catch (caught) {
      set({ step: "connected", accepted, wallet }, messageOf(caught));
    }
  };

  const chainButton = (accepted: PaymentRequirements, disabled: boolean) => {
    const display = networkDisplay(accepted.network, config);
    const amount = chainAmount(accepted, display);

    return h(
      "button",
      {
        className: "chain",
        type: "button",
        disabled,
        onclick: () => connect(accepted),
      },
      display.icon
        ? h("img", { src: display.icon, alt: "" })
        : h("span", { className: "dot" }),
      h("span", { className: "name" }, display.name),
      amount && h("span", { className: "amount" }, amount),
    );
  };

  const selected = (accepted: PaymentRequirements, changeable: boolean) => {
    const display = networkDisplay(accepted.network, config);
    return h(
      "div",
      { className: "selected" },
      display.icon
        ? h("img", { src: display.icon, alt: "" })
        : h("span", { className: "dot" }),
      h("span", { className: "name" }, display.name),
      changeable &&
        h(
          "button",
          {
            className: "change",
            type: "button",
            onclick: () => set({ step: "choose" }),
          },
          "Change",
        ),
    );
  };

  const details = (accepted: PaymentRequirements, wallet?: Wallet) => {
    const display = networkDisplay(accepted.network, config);
    const amount = chainAmount(accepted, display);
    return h(
      "div",
      { className: "rows" },
      wallet &&
        h(
          "div",
          { className: "row" },
          h("span", {}, "Wallet"),
          h(
            "span",
            { title: wallet.address },
            `${wallet.name} · ${shortAddress(wallet.address)}`,
          ),
        ),
      amount &&
        h(
          "div",
          { className: "row" },
          h("span", {}, "Amount"),
          h("span", {}, amount),
        ),
      h(
        "div",
        { className: "row" },
        h("span", {}, "Network"),
        h("span", {}, display.name),
      ),
    );
  };

  const body = () => {
    const payable = required.accepts.filter((accepted) =>
      canPay(accepted.network),
    );

    if (state.step === "choose" || state.step === "connecting") {
      const busy = state.step === "connecting";
      if (!payable.length) {
        return [
          h(
            "p",
            { className: "error" },
            "This can't be paid from a browser wallet. It takes x402 payments on: ",
            required.accepts
              .map((a) => networkDisplay(a.network, config).name)
              .join(", "),
            ".",
          ),
        ];
      }

      return [
        h("p", { className: "label" }, "Pay with"),
        h(
          "div",
          { className: "chains" },
          ...payable.map((a) => chainButton(a, busy)),
        ),
        busy && h("p", { className: "status" }, "Connecting your wallet…"),
      ];
    }

    if (state.step === "connected") {
      const { accepted, wallet } = state;
      return [
        selected(accepted, true),
        details(accepted, wallet),
        h(
          "button",
          {
            className: "primary",
            type: "button",
            onclick: () => pay(accepted, wallet),
          },
          "Pay",
        ),
      ];
    }

    if (state.step === "paying") {
      return [
        selected(state.accepted, false),
        details(state.accepted, state.wallet),
        h(
          "button",
          { className: "primary", type: "button", disabled: true },
          "Paying…",
        ),
        h("p", { className: "status", role: "status" }, state.status),
      ];
    }

    const transaction = state.settlement?.transaction;
    return [
      h("p", { className: "done" }, "Paid"),
      details(state.accepted),
      transaction &&
        h(
          "div",
          { className: "rows" },
          h(
            "div",
            { className: "row" },
            h("span", {}, "Transaction"),
            h("span", { title: transaction }, shortAddress(transaction)),
          ),
        ),
      state.content && h("div", { className: "content" }, state.content),
    ];
  };

  const render = () => {
    const price =
      config.price !== undefined && config.currency
        ? formatPrice(config.price, config.currency)
        : null;
    const testnet =
      config.testnet ??
      required.accepts.some((a) => networkDisplay(a.network, config).testnet);

    root.replaceChildren(
      h(
        "main",
        { className: "card" },
        (config.appName || config.appLogo || testnet) &&
          h(
            "div",
            { className: "app" },
            config.appLogo && h("img", { src: config.appLogo, alt: "" }),
            config.appName,
            testnet && h("span", { className: "badge" }, "Testnet"),
          ),
        h(
          "h1",
          {},
          state.step === "done" ? "Payment complete" : "Payment required",
        ),
        required.resource?.description &&
          h("p", { className: "description" }, required.resource.description),
        state.step !== "done" && price && h("p", { className: "price" }, price),
        ...body(),
        error && h("p", { className: "error", role: "alert" }, error),
        h(
          "p",
          { className: "footer" },
          "Paid with ",
          h(
            "a",
            { href: "https://x402.org", target: "_blank", rel: "noopener" },
            "x402",
          ),
        ),
      ),
    );
  };

  render();
};
