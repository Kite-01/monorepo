import type { PaymentRequired, PaymentRequirements } from "@x402/core/types";

export const base: PaymentRequirements = {
  scheme: "exact",
  network: "eip155:84532",
  asset: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
  amount: "10000",
  payTo: "0x1111111111111111111111111111111111111111",
  maxTimeoutSeconds: 300,
  extra: {
    name: "USDC",
    version: "2",
  },
};

export const stellar: PaymentRequirements = {
  scheme: "exact",
  network: "stellar:testnet",
  asset: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
  amount: "100000",
  payTo: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
  maxTimeoutSeconds: 300,
  extra: {
    areFeesSponsored: true,
  },
};

export const gno: PaymentRequirements = {
  scheme: "exact",
  network: "gno:test11",
  asset: "ugnot",
  amount: "250000",
  payTo: "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5",
  maxTimeoutSeconds: 300,
  extra: {
    areFeesSponsored: false,
  },
};

export const near: PaymentRequirements = {
  scheme: "exact",
  network: "near:testnet",
  asset: "usdc.fakes.testnet",
  amount: "10000",
  payTo: "kite.testnet",
  maxTimeoutSeconds: 300,
  extra: {},
};

export const required = (
  accepts: PaymentRequirements[] = [base, stellar, gno, near],
): PaymentRequired => {
  return {
    x402Version: 2,
    resource: {
      url: "https://blog.test/article",
      description: "A short article",
      mimeType: "text/html",
    },
    accepts,
  };
};
