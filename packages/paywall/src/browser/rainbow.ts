import {
  RainbowKitProvider,
  connectorsForWallets,
  lightTheme,
  useConnectModal,
} from "@rainbow-me/rainbowkit";
import { coinbaseWallet, injectedWallet } from "@rainbow-me/rainbowkit/wallets";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement, useEffect, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Chain, EIP1193Provider } from "viem";
import {
  WagmiProvider,
  createConfig,
  http,
  type Config,
  type Connector,
} from "wagmi";
import { getAccount, watchAccount } from "wagmi/actions";

/** An EVM wallet RainbowKit connected. */
export type Connected = {
  name: string;
  icon?: string;
  address: `0x${string}`;
  provider: EIP1193Provider;
};

type RainbowDetails = { iconUrl?: string | (() => Promise<string>) };

// an EIP-6963 wallet announces its icon; RainbowKit's own wallets carry theirs
const iconOf = async (connector: Connector) => {
  if (connector.icon) {
    return connector.icon;
  }

  const iconUrl = (connector as { rkDetails?: RainbowDetails }).rkDetails
    ?.iconUrl;
  return typeof iconUrl === "function"
    ? iconUrl().catch(() => undefined)
    : iconUrl;
};

// As Kite's checkout sets RainbowKit up: wallets that need no API key, since
// WalletConnect would need a Reown project id.
const theme = (() => {
  const base = lightTheme({ accentColor: "#111111", borderRadius: "large" });
  return { ...base, fonts: { body: "var(--sans)" } };
})();

const toConnected = async (
  connector: Connector,
  address: `0x${string}`,
): Promise<Connected> => ({
  name: connector.name,
  icon: await iconOf(connector),
  address,
  provider: (await connector.getProvider()) as EIP1193Provider,
});

const Modal = ({ onClosed }: { onClosed: () => void }) => {
  const { openConnectModal, connectModalOpen } = useConnectModal();
  const opened = useRef(false);
  const shown = useRef(false);

  useEffect(() => {
    if (openConnectModal && !opened.current) {
      opened.current = true;
      openConnectModal();
    }
  }, [openConnectModal]);

  useEffect(() => {
    if (connectModalOpen) {
      shown.current = true;
    } else if (shown.current) {
      shown.current = false;
      onClosed();
    }
  }, [connectModalOpen, onClosed]);

  return null;
};

let root: Root | null = null;
let opens = 0;
let config: Config | null = null;
let configured = "";

const stylesheet = (href: string) => {
  if (document.querySelector(`link[data-kite-paywall="rainbowkit"]`)) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  link.dataset.kitePaywall = "rainbowkit";
  document.head.append(link);
};

const configFor = (chain: Chain, appName: string) => {
  const key = `${chain.id}:${appName}`;
  if (config && configured === key) return config;

  configured = key;
  config = createConfig({
    chains: [chain],
    connectors: connectorsForWallets(
      [{ groupName: "Wallets", wallets: [injectedWallet, coinbaseWallet] }],
      { appName, projectId: "" },
    ),
    transports: { [chain.id]: http() },
  });

  return config;
};

/** Opens RainbowKit's connect modal; null if the payer closes it without connecting. */
export const connectWithRainbowKit = (options: {
  chain: Chain;
  appName: string;
  stylesheet: string;
}): Promise<Connected | null> => {
  stylesheet(options.stylesheet);

  const wagmi = configFor(options.chain, options.appName);
  const current = getAccount(wagmi);
  if (current.status === "connected" && current.connector) {
    return toConnected(current.connector, current.address);
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: Connected | null) => {
      if (settled) return;
      settled = true;
      stop();
      // RainbowKit closes its modal itself; unmount once it has
      setTimeout(() => root?.render(null), 400);
      resolve(value);
    };

    const stop = watchAccount(wagmi, {
      onChange: (account) => {
        if (account.status === "connected" && account.connector) {
          toConnected(account.connector, account.address).then(finish, () =>
            finish(null),
          );
        }
      },
    });

    // a wallet that connected resolves first, through watchAccount
    const closed = () => setTimeout(() => finish(null), 300);

    if (!root) {
      const container = document.createElement("div");
      container.dataset.kitePaywall = "rainbowkit";
      document.body.append(container);
      root = createRoot(container);
    }

    root.render(
      createElement(WagmiProvider, {
        config: wagmi,
        key: configured,
        children: createElement(QueryClientProvider, {
          client: new QueryClient(),
          children: createElement(RainbowKitProvider, {
            modalSize: "compact",
            theme,
            children: createElement(Modal, { onClosed: closed, key: ++opens }),
          }),
        }),
      }),
    );
  });
};
