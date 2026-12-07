import { evmWallet } from "../wallets/evm";
import { chainFor } from "./chains";
import type { Family } from "./wallet";

// RainbowKit, set up as on Kite's checkout, picks and connects the wallet
export const evm: Family = {
  connect: async (requirements, context) => {
    const network = context.config.networks?.[requirements.network];
    const [{ connectWithRainbowKit }, chain] = await Promise.all([
      import("./rainbow"),
      chainFor(requirements.network, network?.name, network?.rpcUrls),
    ]);

    const connected = await connectWithRainbowKit({
      chain,
      appName: context.site,
      stylesheet: `${context.assets}rainbowkit.css`,
    });

    return connected ? evmWallet({ ...connected, chains: [chain] }) : null;
  },
};
