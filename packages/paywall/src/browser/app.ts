import {
  chainAmount,
  formatAmount,
  formatPrice,
  networkDisplay,
  shortAddress,
} from "./format";
import {
  type PaymentRequired,
  type PaymentRequirements,
} from "@x402/core/types";
import { canPay, familyNames, familyOf, loadFamily } from "./families";
import { submit, submitSignature, type Submitted } from "../wallets/submit";
import { decodePaymentSignatureHeader } from "@x402/core/http";
import { WalletError, type Wallet } from "./wallet";
import { type PaywallConfig } from "../types";
import { icons, kiteMark } from "./icons";
import { styles } from "./styles";

type Balance = bigint | null | "loading";

type WalletSummary = {
  name: string;
  address: string;
  icon?: string;
  balance?: Balance;
};

type State =
  | { step: "choose"; connecting?: PaymentRequirements }
  | {
      step: "settling";
      accepted: PaymentRequirements;
      waiting: boolean;
      wallet?: WalletSummary;
    }
  | { step: "review"; accepted: PaymentRequirements; wallet: Wallet }
  | {
      step: "paying";
      accepted: PaymentRequirements;
      wallet: Wallet;
      status: string;
    };

type Child = Node | string | null | undefined | false;

const h = (
  tag: string,
  props: Record<string, unknown> = {},
  ...children: Child[]
) => {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) {
      continue;
    }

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

const markup = (html: string, className?: string) => {
  const span = h("span", { className });
  span.innerHTML = html;
  return span;
};

const messageOf = (error: unknown) => {
  if (error instanceof WalletError) {
    return error.message;
  }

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
  /** Where the page's script, fonts and stylesheets are, ending in a slash. */
  assets?: string;
  /** Replaces this page with the paid resource's HTML. */
  replaceDocument?: (html: string) => void;
  /** Opens a non-HTML response or receipt return URL. */
  open?: (url: string) => void;
};

/**
 * Shows the paid response in place of the paywall: HTML replaces it, a receipt
 * return URL is followed, and other responses are opened as blobs.
 */
export const showPaid = async (
  response: Response,
  options: Required<Pick<AppOptions, "replaceDocument" | "open">>,
) => {
  const type = (response.headers.get("content-type") ?? "").toLowerCase();
  const mimeType = type.split(";", 1)[0]?.trim() ?? "";
  const isJson = mimeType === "application/json" || mimeType.endsWith("+json");

  if (isJson) {
    const receipt: unknown = await response
      .clone()
      .json()
      .catch(() => undefined);

    if (
      receipt &&
      typeof receipt === "object" &&
      "returnUrl" in receipt &&
      typeof receipt.returnUrl === "string" &&
      receipt.returnUrl
    ) {
      options.open(receipt.returnUrl);
      return;
    }
  }

  if (type.includes("text/html") || type.includes("application/xhtml+xml")) {
    options.replaceDocument(await response.text());
    return;
  }

  options.open(URL.createObjectURL(await response.blob()));
};

export const mount = (options: AppOptions) => {
  const { root, config, url } = options;

  const assets = options.assets ?? "";
  let required = options.paymentRequired;

  let error: string | null = required.error ?? null;
  let state: State = {
    step: "choose",
  };

  const pendingKey = `kite-paywall-pending:${url}`;
  let pendingSignature: string | null = null;

  const storedPending = () => {
    let raw: string | null = null;

    try {
      raw = globalThis.sessionStorage?.getItem(pendingKey) ?? null;
    } catch {
      return null;
    }

    if (!raw) {
      return null;
    }

    try {
      const parsed = JSON.parse(raw) as {
        signature?: unknown;
        wallet?: WalletSummary;
      };

      if (typeof parsed?.signature === "string") {
        return {
          signature: parsed.signature,
          wallet: parsed.wallet,
        };
      }
    } catch {
      // a bare signature from an older page
    }

    return { signature: raw };
  };

  const rememberSignature = (signature: string, wallet?: WalletSummary) => {
    pendingSignature = signature;
    try {
      globalThis.sessionStorage?.setItem(
        pendingKey,
        JSON.stringify(
          wallet
            ? {
                signature,
                wallet: {
                  name: wallet.name,
                  address: wallet.address,
                  icon: wallet.icon,
                },
              }
            : { signature },
        ),
      );
    } catch {
      return;
    }
  };

  const forgetSignature = () => {
    pendingSignature = null;
    try {
      globalThis.sessionStorage?.removeItem(pendingKey);
    } catch {
      return;
    }
  };

  const pendingAccepted = (signature: string) => {
    try {
      const payment = decodePaymentSignatureHeader(signature);
      if (payment.x402Version !== 2 || !payment.accepted) {
        return null;
      }

      if (
        payment.resource?.url &&
        required.resource?.url &&
        payment.resource.url !== required.resource.url
      ) {
        return null;
      }

      return payment.accepted;
    } catch {
      return null;
    }
  };

  const open = options.open ?? ((href: string) => location.replace(href));
  const replaceDocument =
    options.replaceDocument ??
    ((html: string) => {
      document.open();
      document.write(html);
      document.close();
    });

  const style = document.createElement("style");
  style.textContent = styles(assets);
  document.head.append(style);

  const site = (() => {
    try {
      return new URL(url).host;
    } catch {
      return location.host;
    }
  })();

  const price =
    config.price !== undefined && config.currency
      ? formatPrice(config.price, config.currency)
      : null;

  let query = "";

  // the families the chains are narrowed to; none means every family
  const picked = new Set<string>();
  let menuOpen = false;
  const balances = new Map<Wallet, Balance>();

  const closeMenu = () => {
    if (!menuOpen) return;
    menuOpen = false;
    render();
  };

  document.addEventListener("click", closeMenu);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeMenu();
    }
  });

  const set = (next: State, nextError: string | null = null) => {
    state = next;
    error = nextError;
    render();
  };

  const loadBalance = (accepted: PaymentRequirements, wallet: Wallet) => {
    balances.set(wallet, "loading");
    wallet
      .balance(accepted)
      .then(
        (balance) => balances.set(wallet, balance),
        () => balances.set(wallet, null),
      )
      .finally(() => {
        if (
          (state.step === "review" || state.step === "paying") &&
          state.wallet === wallet
        ) {
          render();
        }
      });
  };

  const connect = async (accepted: PaymentRequirements) => {
    menuOpen = false;
    set({ step: "choose", connecting: accepted });

    try {
      const family = await loadFamily(accepted.network);
      const wallet = await family.connect(accepted, { config, assets, site });
      if (wallet) {
        loadBalance(accepted, wallet);
      }

      set(wallet ? { step: "review", accepted, wallet } : { step: "choose" });
    } catch (caught) {
      set({ step: "choose" }, messageOf(caught));
    }
  };

  const wait = (ms: number) => {
    return new Promise((resolve) => setTimeout(resolve, ms));
  };

  const signatureDeadline = (signature: string) => {
    const cap = Date.now() + 10 * 60_000;

    try {
      const payment = decodePaymentSignatureHeader(signature) as {
        payload?: {
          authorization?: {
            validBefore?: string;
          };
        };
      };

      const validBefore = Number(payment.payload?.authorization?.validBefore);
      return Number.isFinite(validBefore) && validBefore > 0
        ? Math.min(validBefore * 1000, cap)
        : cap;
    } catch {
      return cap;
    }
  };

  const settleSignature = async (
    signature: string,
    accepted: PaymentRequirements,
    wallet?: WalletSummary,
  ) => {
    const deadline = signatureDeadline(signature);
    set({ step: "settling", accepted, waiting: true, wallet });

    for (;;) {
      let result: Submitted | null = null;

      try {
        result = await submitSignature({ url, signature, attempts: 1 });
      } catch {
        result = null;
      }

      if (result?.kind === "paid") {
        forgetSignature();
        await showPaid(result.response, { replaceDocument, open });
        return;
      }

      if (result?.kind === "refused") {
        forgetSignature();
        required = result.required;
        set(
          { step: "choose" },
          required.error ?? "The payment was refused. Try again.",
        );
        return;
      }

      if (Date.now() >= deadline) {
        set({ step: "settling", accepted, waiting: false, wallet });
        return;
      }

      await wait(5_000);
    }
  };

  const pay = async (accepted: PaymentRequirements, wallet: Wallet) => {
    set({
      step: "paying",
      accepted,
      wallet,
      status: "Confirming in your wallet",
    });

    let payload: Record<string, unknown>;

    try {
      payload = await wallet.pay(accepted);
    } catch (caught) {
      set({ step: "review", accepted, wallet }, messageOf(caught));
      return;
    }

    set({
      step: "paying",
      accepted,
      wallet,
      status: "Sending your payment",
    });

    const summary: WalletSummary = {
      name: wallet.name,
      address: wallet.address,
      icon: wallet.icon,
      balance: balances.get(wallet),
    };

    try {
      const result = await submit({
        url,
        required,
        accepted,
        payload,
        attempts: 1,
        onSignature: (encoded) => rememberSignature(encoded, summary),
      });

      if (result.kind === "paid") {
        forgetSignature();
        await showPaid(result.response, { replaceDocument, open });
        return;
      }

      if (result.kind === "refused") {
        forgetSignature();
        required = result.required;
        set(
          { step: "choose" },
          required.error ?? "The payment was refused. Try again.",
        );
        return;
      }

      if (pendingSignature) {
        await settleSignature(pendingSignature, accepted, summary);
      } else {
        set(
          { step: "review", accepted, wallet },
          "The payment couldn't be sent. Try again.",
        );
      }
    } catch (caught) {
      if (pendingSignature) {
        await settleSignature(pendingSignature, accepted, summary);
      } else {
        set({ step: "review", accepted, wallet }, messageOf(caught));
      }
    }
  };

  const resumePending = async (signature: string, wallet?: WalletSummary) => {
    const accepted = pendingAccepted(signature);
    if (!accepted) {
      forgetSignature();
      return;
    }

    pendingSignature = signature;
    await settleSignature(signature, accepted, wallet);
  };

  const chainIcon = (network: string, className: string) => {
    const display = networkDisplay(network, config);
    const tile = () => h("span", { className: "tile" }, markup(icons.wallet));
    if (!display.icon) {
      return tile();
    }

    const img = h("img", {
      className,
      src: display.icon,
      alt: "",
    });

    img.addEventListener("error", () => img.replaceWith(tile()), {
      once: true,
    });

    return img;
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

  const sheetHeader = (title: string, onBack: () => void, disabled = false) => {
    return h(
      "header",
      { className: "sheet-header" },
      h(
        "button",
        {
          className: "back",
          type: "button",
          "aria-label": "Back",
          disabled,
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

  const tokenAmount = (accepted: PaymentRequirements, units: bigint) => {
    return chainAmount(
      { ...accepted, amount: units.toString() },
      networkDisplay(accepted.network, config),
    );
  };

  const balanceText = (
    accepted: PaymentRequirements,
    balance: Balance | undefined,
  ) => {
    if (balance === "loading") return markup(icons.loader, "spin");
    if (balance === null || balance === undefined) return "N/A";

    const { decimals, symbol } = networkDisplay(accepted.network, config);
    if (decimals === undefined) return balance.toString();

    const amount = formatAmount(balance, decimals, 4);
    return symbol ? `${amount} ${symbol}` : amount;
  };

  const shortfall = (accepted: PaymentRequirements, wallet: Wallet) => {
    const balance = balances.get(wallet);
    if (typeof balance !== "bigint" || !/^\d+$/.test(accepted.amount)) {
      return null;
    }

    return balance < BigInt(accepted.amount)
      ? `Not enough to pay: this wallet holds ${tokenAmount(accepted, balance) ?? balance}, and the payment is ${tokenAmount(accepted, BigInt(accepted.amount)) ?? accepted.amount}.`
      : null;
  };

  const walletIcon = (wallet: { icon?: string }) => {
    if (!wallet.icon) {
      return null;
    }

    const img = h("img", {
      className: "wallet-icon",
      src: wallet.icon,
      alt: "",
    });

    img.addEventListener("error", () => img.remove(), {
      once: true,
    });

    return img;
  };

  const summaryOf = (wallet: Wallet): WalletSummary => ({
    name: wallet.name,
    address: wallet.address,
    icon: wallet.icon,
    balance: balances.get(wallet),
  });

  const review = (accepted: PaymentRequirements, wallet?: WalletSummary) => {
    const display = networkDisplay(accepted.network, config);
    const amount = chainAmount(accepted, display);

    return h(
      "div",
      { className: "rows" },
      wallet &&
        h(
          "div",
          { className: "row" },
          h("span", { className: "label" }, "Wallet"),
          h(
            "span",
            { className: "value", title: wallet.address },
            walletIcon(wallet),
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
          display.icon &&
            h("img", {
              src: display.icon,
              alt: "",
              onerror: (event: Event) => (event.target as HTMLElement).remove(),
            }),
          display.name,
        ),
      ),
      wallet?.balance !== undefined &&
        h(
          "div",
          { className: "row" },
          h("span", { className: "label" }, "Balance"),
          h(
            "span",
            { className: "value" },
            balanceText(accepted, wallet.balance),
          ),
        ),
      (amount || price) &&
        h(
          "div",
          { className: "due" },
          h("span", { className: "label" }, "Pay"),
          h(
            "span",
            { className: "amount" },
            h("strong", {}, amount ?? price),
            amount && price && h("span", {}, `≈${price}`),
          ),
        ),
    );
  };

  const summary = (): Child[] => {
    const what =
      required.resource?.description?.trim().replace(/\.$/, "") ||
      "Access to protected content";

    return [
      h("h1", { className: "title" }, "Payment Required"),
      h(
        "p",
        { className: "description" },
        price
          ? `${what}. To access this content, please pay ${price}.`
          : `${what}.`,
      ),
      h("hr", { className: "divider" }),
    ];
  };

  const sheet = (): Child[] => {
    if (state.step === "choose") {
      const { connecting } = state;
      const payable = required.accepts
        .filter((accepted) => canPay(accepted.network))
        .sort((a, b) =>
          networkDisplay(a.network, config).name.localeCompare(
            networkDisplay(b.network, config).name,
          ),
        );

      if (!payable.length) {
        return [
          ...summary(),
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

      const kinds = [
        ...new Set(payable.map((accepted) => familyOf(accepted.network)!)),
      ];

      for (const kind of picked) {
        if (!kinds.includes(kind)) {
          picked.delete(kind);
        }
      }

      const inPicked = (accepted: PaymentRequirements) => {
        return !picked.size || picked.has(familyOf(accepted.network)!);
      };

      const matches = (accepted: PaymentRequirements) => {
        if (!inPicked(accepted)) return false;

        const kind = familyOf(accepted.network)!;
        const needle = query.trim().toLowerCase();
        return (
          !needle ||
          networkDisplay(accepted.network, config)
            .name.toLowerCase()
            .includes(needle) ||
          accepted.network.toLowerCase().includes(needle) ||
          (familyNames[kind] ?? kind).toLowerCase().includes(needle)
        );
      };

      const nameOf = (kind: string) => familyNames[kind] ?? kind;
      const pickedNames = () => {
        const names = kinds.filter((kind) => picked.has(kind)).map(nameOf);
        return names.length > 1
          ? `${names.slice(0, -1).join(", ")} or ${names.at(-1)}`
          : (names[0] ?? "");
      };

      const reset = () => {
        query = "";
        picked.clear();
        menuOpen = false;
        search.value = "";
        refresh();
        search.focus();
      };

      const list = h("div", { className: "group" });
      const empty = h("div", { className: "empty", role: "status" });

      const fill = () => {
        const shown = payable.filter(matches);
        list.replaceChildren(
          ...shown.map((accepted) =>
            option({
              icon: chainIcon(accepted.network, "icon"),
              title: networkDisplay(accepted.network, config).name,
              busy: connecting === accepted,
              disabled: !!connecting || !!pendingSignature,
              onclick: () => connect(accepted),
            }),
          ),
        );

        list.hidden = !shown.length;
        empty.hidden = !!shown.length;
        if (shown.length) {
          return;
        }

        const needle = query.trim();
        const scope = picked.size ? `${pickedNames()} ` : "";
        const fallback = payable.filter(inPicked).length
          ? payable.filter(inPicked)
          : payable;
        const others = needle
          ? fallback
          : payable.filter((accepted) => !inPicked(accepted));

        empty.replaceChildren(
          h("span", { className: "empty-art" }, markup(icons.searchQuestion)),
          h(
            "p",
            { className: "empty-title" },
            needle
              ? `No ${scope}chain called “${needle}”`
              : `No ${scope}chains here`,
          ),
          h(
            "p",
            { className: "empty-text" },
            `This site takes payments on ${payable.length === 1 ? "one chain" : `${payable.length} chains`}. Pay on one of these instead:`,
          ),
          h(
            "div",
            { className: "suggestions" },
            ...others.slice(0, 3).map((accepted) =>
              h(
                "button",
                {
                  className: "suggestion",
                  type: "button",
                  disabled: !!connecting || !!pendingSignature,
                  onclick: () => connect(accepted),
                },
                chainIcon(accepted.network, "icon"),
                networkDisplay(accepted.network, config).name,
              ),
            ),
          ),
          h(
            "button",
            { className: "link", type: "button", onclick: reset },
            picked.size ? "Clear the search and filters" : "Clear the search",
          ),
        );
      };

      const filterButton = h(
        "button",
        {
          className: "filter-button",
          type: "button",
          "aria-haspopup": "true",
          "aria-label": "Filter by network",
          onclick: (event: Event) => {
            event.stopPropagation();
            menuOpen = !menuOpen;
            refresh();
          },
        },
        markup(icons.filter),
      );

      const menu = h("div", {
        className: "menu",
        role: "group",
        "aria-label": "Networks",
        onclick: (event: Event) => event.stopPropagation(),
      });

      const checkbox = (props: {
        label: string;
        checked: boolean;
        onchange: () => void;
      }) => {
        const input = h("input", {
          type: "checkbox",
          onchange: props.onchange,
        }) as HTMLInputElement;

        input.checked = props.checked;

        return h(
          "label",
          { className: "menu-item" },
          input,
          h("span", { className: "box" }, markup(icons.check)),
          h("span", { className: "menu-label" }, props.label),
        );
      };

      const refresh = () => {
        filterButton.setAttribute("aria-expanded", String(menuOpen));
        filterButton.classList.toggle("active", picked.size > 0);
        filterButton.replaceChildren(
          markup(icons.filter),
          picked.size
            ? h("span", { className: "count" }, String(picked.size))
            : "",
        );
        menu.hidden = !menuOpen;
        menu.replaceChildren(
          checkbox({
            label: "All networks",
            checked: !picked.size,
            onchange: () => {
              picked.clear();
              refresh();
            },
          }),
          h("hr", { className: "menu-divider" }),
          ...kinds.map((kind) =>
            checkbox({
              label: nameOf(kind),
              checked: picked.has(kind),
              onchange: () => {
                if (picked.has(kind)) picked.delete(kind);
                else picked.add(kind);
                // every family ticked is the same as all of them
                if (picked.size === kinds.length) picked.clear();
                refresh();
              },
            }),
          ),
        );
        fill();
      };

      const search = h("input", {
        className: "search-input",
        type: "search",
        placeholder: "Search chains",
        "aria-label": "Search chains",
        autocomplete: "off",
        spellcheck: "false",
        value: query,
        oninput: (event: Event) => {
          query = (event.target as HTMLInputElement).value;
          fill();
        },
      }) as HTMLInputElement;

      search.value = query;
      refresh();

      return [
        ...summary(),
        h("h2", { className: "question" }, "How would you like to pay?"),
        h(
          "div",
          { className: "search-row" },
          h("label", { className: "search" }, markup(icons.search), search),
          kinds.length > 1 &&
            h("div", { className: "filter" }, filterButton, menu),
        ),
        list,
        empty,
        errorNote(),
      ];
    }

    if (state.step === "review") {
      const { accepted, wallet } = state;
      const lacking = shortfall(accepted, wallet);
      const loading = balances.get(wallet) === "loading";

      return [
        sheetHeader("Review", () => set({ step: "choose" })),
        review(accepted, summaryOf(wallet)),
        errorNote(),
        lacking &&
          h(
            "div",
            { className: "error" },
            markup(icons.alert),
            h("div", {}, lacking),
          ),
        h(
          "div",
          { className: "actions" },
          h(
            "button",
            {
              className: "primary",
              type: "button",
              disabled: !!lacking || loading,
              onclick: () => pay(accepted, wallet),
            },
            "Pay",
          ),
        ),
      ];
    }

    if (state.step === "settling") {
      const label = state.waiting
        ? "Waiting for confirmation"
        : "Still settling";

      return [
        sheetHeader("Review", () => {}, true),
        review(state.accepted, state.wallet),
        h(
          "div",
          { className: "actions" },
          h(
            "button",
            {
              className: "primary",
              type: "button",
              disabled: true,
              "aria-label": label,
            },
            markup(icons.loader, state.waiting ? "spin" : ""),
          ),
        ),
      ];
    }

    return [
      sheetHeader("Review", () => {}, true),
      review(state.accepted, summaryOf(state.wallet)),
      h(
        "div",
        { className: "actions" },
        h(
          "button",
          {
            className: "primary",
            type: "button",
            disabled: true,
            "aria-label": state.status,
          },
          markup(icons.loader, "spin"),
        ),
      ),
    ];
  };

  const render = () => {
    const toast =
      state.step === "settling"
        ? h(
            "div",
            { className: "toast", role: "status" },
            markup(icons.loader, state.waiting ? "spin" : ""),
            h(
              "span",
              {},
              state.waiting
                ? "Settling...hang tight!"
                : "Still settling, reload to check",
            ),
          )
        : null;

    root.replaceChildren(
      h(
        "div",
        { className: "kp" },
        h(
          "main",
          { className: "center" },
          h(
            "section",
            { className: "sheet", "aria-live": "polite" },
            ...sheet(),
          ),
          h(
            "a",
            {
              className: "powered",
              href: "https://usekite.tech",
              target: "_blank",
              rel: "noreferrer",
            },
            h("span", {}, "Powered by"),
            h("strong", {}, markup(kiteMark), "Kite"),
          ),
        ),
        toast,
      ),
    );
  };

  render();

  const pending = storedPending();
  if (pending) {
    void resumePending(pending.signature, pending.wallet);
  }
};
