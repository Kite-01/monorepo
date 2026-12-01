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
import { icons, kiteMark } from "./icons";
import { styles } from "./styles";
import { submit, type Submitted } from "./submit";
import { WalletError, type Wallet, type WalletOption } from "./wallet";

type State =
  | { step: "choose"; connecting?: PaymentRequirements }
  | {
      step: "wallets";
      accepted: PaymentRequirements;
      options: WalletOption[];
      pick: (option: WalletOption | null) => void;
    }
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

// Only for the fixed markup in ./icons, never for data.
const markup = (html: string, className?: string) => {
  const span = h("span", { className });
  span.innerHTML = html;
  return span;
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
  /** Where the page's fonts are, ending in a slash. */
  assets?: string;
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
  style.textContent = styles(options.assets ?? "");
  document.head.append(style);

  const host = (() => {
    try {
      return new URL(required.resource?.url ?? url).host;
    } catch {
      return "";
    }
  })();
  const merchantName = config.appName ?? host;

  const set = (next: State, nextError: string | null = null) => {
    state = next;
    error = nextError;
    render();
  };

  const connect = async (accepted: PaymentRequirements) => {
    set({ step: "choose", connecting: accepted });

    const choose = (walletOptions: WalletOption[]) => {
      return new Promise<WalletOption | null>((resolve) => {
        set({
          step: "wallets",
          accepted,
          options: walletOptions,
          pick: (option) => {
            set({ step: "choose", connecting: option ? accepted : undefined });
            resolve(option);
          },
        });
      });
    };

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
      status: "Confirm the payment in your wallet",
    });

    let payload: Record<string, unknown>;
    try {
      payload = await wallet.pay(accepted);
    } catch (caught) {
      set({ step: "connected", accepted, wallet }, messageOf(caught));
      return;
    }

    set({ step: "paying", accepted, wallet, status: "Settling the payment" });
    try {
      await finish(
        accepted,
        await submit({ url, required, accepted, payload }),
      );
    } catch (caught) {
      set({ step: "connected", accepted, wallet }, messageOf(caught));
    }
  };

  const price =
    config.price !== undefined && config.currency
      ? formatPrice(config.price, config.currency)
      : null;

  const chainIcon = (network: string, className: string) => {
    const display = networkDisplay(network, config);
    return display.icon
      ? h("img", { className, src: display.icon, alt: "" })
      : h("span", { className: "tile" }, markup(icons.wallet));
  };

  const option = (props: {
    icon: Node;
    title: string;
    description?: string | null;
    busy?: boolean;
    disabled?: boolean;
    onclick: () => void;
  }) => {
    return h(
      "button",
      {
        className: "option",
        type: "button",
        disabled: props.disabled,
        onclick: props.onclick,
      },
      props.icon,
      h(
        "span",
        { className: "text" },
        h("span", { className: "name" }, props.title),
        props.description && h("span", { className: "sub" }, props.description),
      ),
      props.busy
        ? markup(icons.loader, "end spin")
        : markup(icons.chevronRight, "end"),
    );
  };

  const sheetHeader = (title: string, onBack?: () => void) => {
    return h(
      "header",
      { className: "sheet-header" },
      onBack &&
        h(
          "button",
          {
            className: "back",
            type: "button",
            "aria-label": "Back",
            onclick: onBack,
          },
          markup(icons.chevronLeft),
        ),
      h("h2", {}, title),
    );
  };

  const errorNote = () => {
    return (
      error &&
      h(
        "div",
        { className: "error", role: "alert" },
        markup(icons.alert),
        h("div", {}, error),
      )
    );
  };

  const review = (accepted: PaymentRequirements, wallet: Wallet) => {
    const display = networkDisplay(accepted.network, config);
    const amount = chainAmount(accepted, display);

    return [
      h(
        "div",
        { className: "rows" },
        h(
          "div",
          { className: "row" },
          h("span", { className: "label" }, "Wallet"),
          h(
            "span",
            { className: "value", title: wallet.address },
            `${wallet.name} · ${shortAddress(wallet.address)}`,
          ),
        ),
        h(
          "div",
          { className: "row" },
          h("span", { className: "label" }, "Network"),
          h(
            "span",
            { className: "value" },
            display.icon && h("img", { src: display.icon, alt: "" }),
            display.name,
          ),
        ),
        (amount || price) &&
          h(
            "div",
            { className: "due" },
            h("span", { className: "label" }, `Pay ${merchantName}`),
            h(
              "span",
              { className: "amount" },
              h("strong", {}, amount ?? price),
              amount && price && h("span", {}, `≈${price}`),
            ),
          ),
      ),
    ];
  };

  const sheet = (): Child[] => {
    const payable = required.accepts.filter((accepted) =>
      canPay(accepted.network),
    );

    if (state.step === "choose") {
      const { connecting } = state;

      if (!payable.length) {
        return [
          h("h2", { className: "question" }, "How would you like to pay?"),
          h(
            "div",
            { className: "error" },
            markup(icons.alert),
            h(
              "div",
              {},
              "This can't be paid from a browser wallet. It takes x402 payments on ",
              required.accepts
                .map((a) => networkDisplay(a.network, config).name)
                .join(", "),
              ".",
            ),
          ),
        ];
      }

      return [
        h("h2", { className: "question" }, "How would you like to pay?"),
        h(
          "div",
          { className: "group" },
          ...payable.map((accepted) => {
            const display = networkDisplay(accepted.network, config);
            return option({
              icon: chainIcon(accepted.network, "icon"),
              title: display.name,
              description: chainAmount(accepted, display),
              busy: connecting === accepted,
              disabled: !!connecting,
              onclick: () => connect(accepted),
            });
          }),
        ),
        errorNote(),
      ];
    }

    if (state.step === "wallets") {
      const { pick, options: walletOptions } = state;
      return [
        sheetHeader("Choose a wallet", () => pick(null)),
        h(
          "div",
          { className: "group" },
          ...walletOptions.map((walletOption) =>
            option({
              icon: walletOption.icon
                ? h("img", {
                    className: "icon",
                    src: walletOption.icon,
                    alt: "",
                  })
                : h("span", { className: "tile" }, markup(icons.wallet)),
              title: walletOption.name,
              onclick: () => pick(walletOption),
            }),
          ),
        ),
      ];
    }

    if (state.step === "connected") {
      const { accepted, wallet } = state;
      return [
        sheetHeader("Review", () => set({ step: "choose" })),
        ...review(accepted, wallet),
        errorNote(),
        h(
          "div",
          { className: "actions" },
          h(
            "button",
            {
              className: "primary",
              type: "button",
              onclick: () => pay(accepted, wallet),
            },
            "Pay",
          ),
        ),
      ];
    }

    if (state.step === "paying") {
      return [
        sheetHeader("Review"),
        ...review(state.accepted, state.wallet),
        h(
          "div",
          { className: "actions" },
          h(
            "button",
            {
              className: "primary",
              type: "button",
              disabled: true,
              "aria-label": "Paying",
            },
            markup(icons.loader, "spin"),
          ),
          h("p", { className: "hint", role: "status" }, state.status),
        ),
      ];
    }

    const transaction = state.settlement?.transaction;
    const display = networkDisplay(state.accepted.network, config);
    return [
      h(
        "div",
        { className: "status" },
        h("span", { className: "ring" }, markup(icons.check)),
        h("h2", {}, "Payment complete"),
        h("p", {}, `${merchantName} has received your payment.`),
      ),
      h(
        "div",
        { className: "rows" },
        h(
          "div",
          { className: "row" },
          h("span", { className: "label" }, "Network"),
          h("span", { className: "value" }, display.name),
        ),
        transaction &&
          h(
            "div",
            { className: "row" },
            h("span", { className: "label" }, "Transaction"),
            h(
              "span",
              { className: "value", title: transaction },
              shortAddress(transaction),
            ),
          ),
      ),
      state.content && h("div", { className: "content" }, state.content),
    ];
  };

  const powered = () => {
    return h(
      "a",
      {
        className: "powered",
        href: "https://usekite.tech",
        target: "_blank",
        rel: "noreferrer",
      },
      h("span", {}, "Powered by"),
      h("strong", {}, markup(kiteMark), "Kite"),
    );
  };

  const summary = () => {
    const description = required.resource?.description;
    return [
      h(
        "div",
        { className: "merchant" },
        config.appLogo
          ? h("img", { src: config.appLogo, alt: "" })
          : h(
              "span",
              { className: "monogram" },
              merchantName.slice(0, 1).toUpperCase() || "K",
            ),
        merchantName,
      ),
      h(
        "div",
        { className: "order" },
        h("p", {}, description || "Payment required"),
        price && h("h1", {}, price),
      ),
      price &&
        h(
          "div",
          { className: "total" },
          h("span", {}, "Total due"),
          h("span", {}, price),
        ),
    ];
  };

  const render = () => {
    const testnet =
      config.testnet ??
      required.accepts.some((a) => networkDisplay(a.network, config).testnet);

    root.replaceChildren(
      h(
        "div",
        { className: "kp" },
        testnet &&
          h(
            "div",
            { className: "testnet" },
            h("span", { className: "dot", "aria-hidden": "true" }),
            "Testnet: every payment here uses test funds",
          ),
        h(
          "main",
          { className: "layout" },
          h(
            "aside",
            { className: "summary" },
            h(
              "div",
              { className: "column" },
              ...summary(),
              h("div", { className: "footer-wide" }, powered()),
            ),
          ),
          h(
            "section",
            { className: "sheet", "aria-live": "polite" },
            h("div", { className: "column" }, ...sheet()),
          ),
          h("div", { className: "footer-narrow" }, powered()),
        ),
      ),
    );
  };

  render();
};
