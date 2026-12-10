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

export class KiteFacilitatorClient implements FacilitatorClient {
  private supported?: Promise<SupportedResponse>;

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

  verify = async (
    paymentPayload: PaymentPayload,
    paymentRequirements: PaymentRequirements,
  ): Promise<VerifyResponse> => {
    try {
      const { data } = await this.kite.x402.verify({
        body: {
          x402Version: paymentPayload.x402Version,
          paymentPayload,
          paymentRequirements,
        },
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

    try {
      for (let attempt = 0; ; attempt++) {
        const { data } = await this.kite.x402.settle({
          body: {
            x402Version: paymentPayload.x402Version,
            paymentPayload,
            paymentRequirements,
          },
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

  getSupported = (): Promise<SupportedResponse> => {
    this.supported ??= this.kite.x402
      .supported()
      .then(({ data }) => data as SupportedResponse)
      .catch((error) => {
        this.supported = undefined;
        throw this.#failure(error);
      });

    return this.supported;
  };
}
