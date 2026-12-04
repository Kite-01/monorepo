import type { Family } from "./wallet";

type Loader = () => Promise<Family>;

// Each family is its own chunk, loaded when a payer picks one of its chains.
const families: Record<string, Loader> = {
  eip155: () => import("./evm").then((module) => module.evm),
  stellar: () => import("./stellar").then((module) => module.stellar),
  gno: () => import("./gno").then((module) => module.gno),
  near: () => import("./near").then((module) => module.near),
};

/** The family that pays on a CAIP-2 network, by namespace: `eip155` for `eip155:8453`. */
export const familyOf = (network: string) => {
  const namespace = network.slice(0, network.indexOf(":"));
  return Object.hasOwn(families, namespace) ? namespace : null;
};

/** What each family is called where a payer picks one. */
export const familyNames: Record<string, string> = {
  eip155: "EVM",
  stellar: "Stellar",
  gno: "Gno.land",
  near: "NEAR",
};

export const canPay = (network: string) => familyOf(network) !== null;

export const loadFamily = (network: string) => {
  const family = familyOf(network);
  if (!family) {
    throw new Error(`No wallet in this page pays on ${network}`);
  }

  return families[family]!();
};
