import { type HTTPRequestContext } from "@x402/core/http";
import { type KiteAuth } from "@kite-01/sdk";

export type KiteServerOptions = {
  /**
   * Your Kite server
   *
   * @example https://mainnet.usekite.tech
   */
  baseUrl: string;
  /**
   * An API key with the `x402` scope.
   */
  auth: KiteAuth;
  /**
   * How many times `settle` asks again while Kite answers `settlement_pending`,
   * one second apart. After that the payment answers
   * `settlement_pending`, and the client can retry with the same payment: Kite
   * finishes the settlement either way.
   *
   * @default 3
   */
  pendingRetries?: number;
};

export type KiteAcceptsPrice =
  | number
  | string
  | ((
      context: HTTPRequestContext,
    ) => number | string | Promise<number | string>);

export type KiteAcceptsCurrency =
  string | ((context: HTTPRequestContext) => string | Promise<string>);

export type KiteAcceptsOptions = {
  /**
   * Per request, in `currency`
   *
   * @example "0.05"
   */
  price: KiteAcceptsPrice;
  /**
   * Any currency provided Kite instance prices payment links in
   *
   * @example USD
   **/
  currency: KiteAcceptsCurrency;
  networks?: {
    /**
     * Offer only these CAIP-2 networks.
     */
    include?: string[];
    /**
     * Leave these CAIP-2 networks out. Applies to every otherwise allowed
     * network, so it also excludes chains that are turned on later.
     *
     * An id in both `include` and `exclude` is a contradiction and throws.
     */
    exclude?: string[];
  };
};

export type KiteNetworkDisplay = {
  name: string;
  icon?: string;
  symbol?: string;
  decimals?: number;
  rpcUrls?: string[];
};

export type KiteExtra = {
  price: string;
  currency: string;
  maxTimeoutSeconds: number;
  network: KiteNetworkDisplay;
};
