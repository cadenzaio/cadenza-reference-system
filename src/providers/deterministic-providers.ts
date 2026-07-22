import type { SubmitOrderInput } from "../domain/types.js";

export interface PaymentDecision {
  authorized: boolean;
  reference: string | null;
}

export interface RiskDecision {
  approved: boolean;
  reasons: string[];
}

export interface ShippingLabel {
  labelId: string;
  orderId: string;
}

export interface ReferenceProviders {
  assessRisk(input: SubmitOrderInput): Promise<RiskDecision>;
  authorizePayment(
    input: SubmitOrderInput,
    totalCents: number,
  ): Promise<PaymentDecision>;
  createShippingLabel(orderId: string): Promise<ShippingLabel>;
  readonly shippingConcurrency: { active: number; maximum: number };
}

export function createDeterministicProviders(): ReferenceProviders {
  const shippingConcurrency = { active: 0, maximum: 0 };

  return {
    async assessRisk(input) {
      return input.riskProfile === "blocked"
        ? { approved: false, reasons: ["customer-risk-blocked"] }
        : { approved: true, reasons: [] };
    },

    async authorizePayment(input, totalCents) {
      const authorized =
        input.paymentToken.startsWith("payment-ok-") && totalCents > 0;
      return {
        authorized,
        reference: authorized ? `payment-${input.orderId}` : null,
      };
    },

    async createShippingLabel(orderId) {
      shippingConcurrency.active += 1;
      shippingConcurrency.maximum = Math.max(
        shippingConcurrency.maximum,
        shippingConcurrency.active,
      );
      await new Promise((resolve) => setTimeout(resolve, 10));
      shippingConcurrency.active -= 1;
      return { labelId: `label-${orderId}`, orderId };
    },

    shippingConcurrency,
  };
}
