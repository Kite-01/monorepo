import { type Family } from "./wallet";

type Loader = () => Promise<Family>;

const families: Record<string, Loader> = {
  eip155: () => import("./evm").then((module) => module.evm),
  stellar: () => import("./stellar").then((module) => module.stellar),
  gno: () => import("./gno").then((module) => module.gno),
  near: () => import("./near").then((module) => module.near),
};

export const familyOf = (network: string) => {
  const namespace = network.slice(0, network.indexOf(":"));
  return Object.hasOwn(families, namespace) ? namespace : null;
};

export const familyNames: Record<string, string> = {
  eip155: "EVM",
  stellar: "Stellar",
  gno: "Gno.land",
  near: "NEAR",
};

export const canPay = (network: string) => {
  return familyOf(network) !== null;
};

export const loadFamily = (network: string) => {
  const family = familyOf(network);
  if (!family) throw new Error(`No wallet in this page pays on ${network}`);
  return families[family]!();
};
