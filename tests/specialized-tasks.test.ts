import { beforeEach, describe, expect, it } from "vitest";
import { createReferenceSystem, type ReferenceSystem } from "../src/index.js";

describe("purposeful specialized task behavior", () => {
  let system: ReferenceSystem;

  beforeEach(() => {
    system = createReferenceSystem();
  });

  it("uses an ephemeral task for one exact payment confirmation", async () => {
    const confirmation = system.waitForPaymentConfirmation("order-2001");
    system.emitPaymentConfirmation("order-2001", "payment-order-2001");
    await expect(confirmation).resolves.toMatchObject({
      orderId: "order-2001",
      paymentReference: "payment-order-2001",
    });
    expect(
      system
        .snapshot()
        .tasks.find(
          (task) => task.key === "task.payment.await-confirmation-order-2001",
        ),
    ).toBeUndefined();
  });

  it("throttles carrier work by carrier account", async () => {
    await Promise.all([
      system.runShippingLabel("order-3001", "carrier-main"),
      system.runShippingLabel("order-3002", "carrier-main"),
      system.runShippingLabel("order-3003", "carrier-main"),
    ]);
    expect(system.providers.shippingConcurrency.maximum).toBe(1);
  });

  it("debounces rapid fulfillment notifications to the latest status", async () => {
    await Promise.all([
      system.runNotification("order-4001", "picking"),
      system.runNotification("order-4001", "packed"),
      system.runNotification("order-4001", "shipped"),
    ]);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(system.notifications).toEqual([
      { orderId: "order-4001", status: "shipped" },
    ]);
  });
});
