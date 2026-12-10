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

export type KiteAcceptsOptions = {
  /**
   * Per request, in `currency`
   *
   * @example "0.05"
   */
  price: number | string;
  /**
   * Any currency provided Kite instance prices payment links in
   *
   * @example USD
   **/
  currency: string;
  /**
   * Limit the offers to these CAIP-2 networks. Defaults to every network Kite offers.
   */
  networks?: string[];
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
  network: KiteNetworkDisplay;
};
