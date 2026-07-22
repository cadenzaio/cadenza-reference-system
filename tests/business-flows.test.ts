import { beforeEach, describe, expect, it } from "vitest";
import { createReferenceSystem, type ReferenceSystem } from "../src/index.js";

function order(overrides: Record<string, unknown> = {}) {
  return {
    orderId: "order-1001",
    customerId: "customer-101",
    warehouseId: "warehouse-canary",
    idempotencyKey: "submit-order-1001-v1",
    currency: "EUR",
    lines: [
      { sku: "sku-lamp", quantity: 2, unitPriceCents: 2500 },
      { sku: "sku-desk", quantity: 1, unitPriceCents: 9000 },
    ],
    riskProfile: "normal",
    paymentToken: "payment-ok-order-1001",
    ...overrides,
  };
}

describe("reference order system business truth", () => {
  let system: ReferenceSystem;

  beforeEach(() => {
    system = createReferenceSystem();
  });

  it("accepts, prices, reserves, persists, and audits an eligible order", async () => {
    const result = await system.inquire("submit-order", order());

    expect(result.errored).not.toBe(true);
    expect(result.pricing).toMatchObject({ totalCents: 14_000, meetsMinimum: true });
    expect(result.order).toMatchObject({
      orderId: "order-1001",
      status: "accepted",
      totalCents: 14_000,
    });

    const status = await system.inquire("get-order-status", {
      orderId: "order-1001",
    });
    expect(status.order).toMatchObject({ status: "accepted", totalCents: 14_000 });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(system.auditRecords).toEqual([
      expect.objectContaining({ orderId: "order-1001", status: "accepted" }),
    ]);
  });

  it("rejects a blocked order without reserving stock", async () => {
    const rejected = await system.inquire(
      "submit-order",
      order({
        orderId: "order-1002",
        idempotencyKey: "submit-order-1002-v1",
        riskProfile: "blocked",
      }),
    );
    expect(rejected.order).toMatchObject({
      status: "rejected",
      rejectionReasons: ["customer-risk-blocked"],
    });
    expect(rejected.inventoryReserved).toBe(false);
  });

  it("makes submission and cancellation mutations idempotent", async () => {
    const input = order();
    const first = await system.inquire("submit-order", input);
    const replay = await system.inquire("submit-order", input);
    expect(first.order).toEqual(replay.order);
    expect(replay.idempotentReplay).toBe(true);

    const cancelled = await system.inquire("cancel-order", {
      orderId: "order-1001",
      warehouseId: "warehouse-canary",
    });
    expect(cancelled.order).toMatchObject({ status: "cancelled" });
    expect(cancelled.inventoryReleased).toBe(true);

    const cancelReplay = await system.inquire("cancel-order", {
      orderId: "order-1001",
      warehouseId: "warehouse-canary",
    });
    expect(cancelReplay.order).toMatchObject({ status: "cancelled" });
    expect(cancelReplay.inventoryReleased).toBe(false);
  });

  it("advances an accepted order through the fulfillment state machine", async () => {
    await system.inquire("submit-order", order());

    for (const expected of ["picking", "packed", "shipped"] as const) {
      const result = await system.inquire("advance-fulfillment", {
        orderId: "order-1001",
      });
      expect(result.order).toMatchObject({ status: expected });
      expect(result.advanced).toBe(true);
    }

    const terminal = await system.inquire("advance-fulfillment", {
      orderId: "order-1001",
    });
    expect(terminal.order).toMatchObject({ status: "shipped" });
    expect(terminal.advanced).toBe(false);
  });

  it("reports deterministic composition conflicts instead of choosing a branch", async () => {
    const result = await system.inquire("prove-composition-conflict", {
      shipmentId: "shipment-1001",
    });
    expect(result).toMatchObject({
      errored: true,
      __graphConclusion: { status: "composition_failed" },
    });
    const conclusion = result.__graphConclusion as { conflicts: unknown[] };
    expect(conclusion.conflicts).toHaveLength(1);
  });
});
