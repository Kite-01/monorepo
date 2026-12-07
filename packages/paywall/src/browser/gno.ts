import { gnoChainId, gnoWallet, ok, type Adena } from "../wallets/gno";
import { WalletError, type Family } from "./wallet";

export const createGno = (target?: Window): Family => ({
  connect: async (requirements, context) => {
    const adena = ((target ?? window) as { adena?: Adena }).adena;
    if (!adena) {
      throw new WalletError(
        "Install Adena to pay from a Gno.land wallet, then reload",
      );
    }

    const established = await adena.AddEstablish(context.site);
    if (
      established.status !== "success" &&
      established.type !== "ALREADY_CONNECTED"
    ) {
      return null;
    }

    const chainId = gnoChainId(requirements.network);
    let account = ok(await adena.GetAccount());
    if (account.chainId !== chainId) {
      const switched = await adena.SwitchNetwork(chainId);
      if (switched.status !== "success") {
        throw new WalletError(`Switch Adena to ${chainId} and try again`);
      }

      account = ok(await adena.GetAccount());
    }

    return gnoWallet({
      adena,
      address: account.address,
    });
  },
});

export const gno = createGno();
