import {
  FacilitatorResponseError,
  type FacilitatorClient,
} from "@x402/core/server";
import {
  type PaymentPayload,
  type PaymentRequirements,
  type SettleResponse,
  type SupportedResponse,
  type VerifyResponse,
} from "@x402/core/types";
import { type Kite } from "@kite-01/sdk";

const withoutKite = (
  requirements: PaymentRequirements | undefined,
): PaymentRequirements | undefined => {
  if (!requirements?.extra || !Object.hasOwn(requirements.extra, "kite")) {
    return requirements;
  }

  const extra = { ...requirements.extra };
  delete extra.kite;
  return { ...requirements, extra };
};

export class KiteFacilitatorClient implements FacilitatorClient {
  constructor(
    readonly kite: Kite,
    private readonly options: { pendingRetries?: number } = {},
  ) {}

  #sleep = (ms: number) => {
    return new Promise((resolve) => setTimeout(resolve, ms));
  };

  #failure = (error: unknown) => {
    if (error instanceof FacilitatorResponseError) {
      return error;
    }

    const message = error instanceof Error ? error.message : String(error);
    return new FacilitatorResponseError(`Kite: ${message}`);
  };

  #request = (
    paymentPayload: PaymentPayload,
    paymentRequirements: PaymentRequirements,
  ) => {
    const accepted = withoutKite(paymentPayload.accepted);
    const kite = paymentRequirements.extra?.kite as
      { price?: string; currency?: string } | undefined;

    return {
      x402Version: paymentPayload.x402Version,
      paymentPayload: {
        ...paymentPayload,
        ...(accepted ? { accepted } : {}),
      },
      paymentRequirements:
        withoutKite(paymentRequirements) ?? paymentRequirements,
      ...(kite?.price && kite.currency
        ? { offer: { price: kite.price, currency: kite.currency } }
        : {}),
    };
  };

  verify = async (
    paymentPayload: PaymentPayload,
    paymentRequirements: PaymentRequirements,
  ): Promise<VerifyResponse> => {
    try {
      const { data } = await this.kite.x402.verify({
        body: this.#request(paymentPayload, paymentRequirements),
      });

      return data as VerifyResponse;
    } catch (error) {
      throw this.#failure(error);
    }
  };

  settle = async (
    paymentPayload: PaymentPayload,
    paymentRequirements: PaymentRequirements,
  ): Promise<SettleResponse> => {
    const retries = this.options.pendingRetries ?? 3;
    const body = this.#request(paymentPayload, paymentRequirements);

    try {
      for (let attempt = 0; ; attempt++) {
        const { data } = await this.kite.x402.settle({
          body,
        });

        if (data.errorReason !== "settlement_pending" || attempt >= retries) {
          return data as SettleResponse;
        }

        await this.#sleep(1000);
      }
    } catch (error) {
      throw this.#failure(error);
    }
  };

  getSupported = async (): Promise<SupportedResponse> => {
    return this.kite.x402
      .supported()
      .then(({ data }) => data as SupportedResponse)
      .catch((error) => {
        throw this.#failure(error);
      });
  };
}
