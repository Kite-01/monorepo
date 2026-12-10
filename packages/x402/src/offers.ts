import { type KiteExtra, type KiteNetworkDisplay } from "./types";
import { type PaymentRequirements, type Network } from "@x402/core/types";
import { type Kite } from "@kite-01/sdk";

type Offer = {
  requirements: PaymentRequirements;
  key: string;
  seenAt: number;
};

export class KiteOffers {
  static OfferMs = 5 * 60000; // how long an offer handed out can still be paid
  static OffersMs = 30000; // how long one answer from /x402/offers is used

  private byPayTo = new Map<string, Offer>();
  private answers = new Map<
    string,
    { at: number; offers: Promise<Map<string, PaymentRequirements>> }
  >();

  constructor(readonly kite: Kite) {}

  #keyOf = (price: string, currency: string) => {
    return `${price} ${currency}`;
  };

  #fetch = (price: string, currency: string, networks?: string[]) => {
    const key = this.#keyOf(price, currency);

    return this.kite.x402
      .offers({ body: { price, currency, ...(networks ? { networks } : {}) } })
      .then(({ data }) => {
        const offers = new Map<string, PaymentRequirements>();

        for (const accepted of data.accepts) {
          const display = data.networks[accepted.network] as
            KiteNetworkDisplay | undefined;

          const requirements: PaymentRequirements = {
            ...accepted,
            network: accepted.network as Network,
            extra: {
              ...accepted.extra,
              kite: {
                price,
                currency,
                network: display ?? {
                  name: accepted.network,
                },
              } satisfies KiteExtra,
            },
          };

          offers.set(accepted.network, requirements);

          this.byPayTo.set(accepted.payTo, {
            requirements,
            key,
            seenAt: Date.now(),
          });
        }

        this.forgetOld();
        return offers;
      });
  };

  private forgetOld = () => {
    const before = Date.now() - KiteOffers.OfferMs;
    for (const [payTo, offer] of this.byPayTo) {
      if (offer.seenAt < before) {
        this.byPayTo.delete(payTo);
      }
    }
  };

  current = (price: string, currency: string, networks?: string[]) => {
    const key = `${this.#keyOf(price, currency)} ${networks?.join(",") ?? "*"}`;
    const cached = this.answers.get(key);
    if (cached && Date.now() - cached.at < KiteOffers.OffersMs) {
      return cached.offers;
    }

    const offers = this.#fetch(price, currency, networks);
    this.answers.set(key, {
      at: Date.now(),
      offers,
    });

    offers.catch(() => {
      if (this.answers.get(key)?.offers === offers) {
        this.answers.delete(key);
      }
    });

    return offers;
  };

  paid = (payTo: string, price: string, currency: string) => {
    const offer = this.byPayTo.get(payTo);
    return offer?.key === this.#keyOf(price, currency)
      ? offer.requirements
      : undefined;
  };

  get = (payTo: string) => {
    return this.byPayTo.get(payTo)?.requirements;
  };
}
