import Cadenza, { type Task } from "@cadenza.io/core";
import type {
  AuditRecord,
  CustomerNotification,
  InventoryState,
  OrderState,
  OrderStatus,
  SubmitOrderInput,
} from "./domain/types.js";
import {
  createDeterministicProviders,
  type ReferenceProviders,
} from "./providers/deterministic-providers.js";

const initialOrderState: OrderState = {
  orderId: null,
  customerId: null,
  warehouseId: null,
  currency: "EUR",
  lines: [],
  totalCents: 0,
  status: "new",
  rejectionReasons: [],
  processedMutationKeys: [],
};

const initialInventoryState: InventoryState = {
  availableBySku: { "sku-lamp": 8, "sku-desk": 3, "sku-chair": 12 },
  reservationsByOrder: {},
};

export interface ReferenceSystem {
  providers: ReferenceProviders;
  auditRecords: AuditRecord[];
  notifications: CustomerNotification[];
  inquire(intent: string, context: Record<string, unknown>): Promise<Record<string, unknown>>;
  waitForPaymentConfirmation(orderId: string): Promise<Record<string, unknown>>;
  emitPaymentConfirmation(orderId: string, paymentReference: string): void;
  runShippingLabel(orderId: string, carrierAccount: string): Promise<unknown>;
  runNotification(orderId: string, status: OrderStatus): Promise<unknown>;
  snapshot(): ReturnType<typeof Cadenza.snapshotRuntime>;
  tasks: {
    createShippingLabel: Task;
    notifyCustomer: Task;
  };
}

function assertSubmitOrderInput(context: Record<string, unknown>): SubmitOrderInput {
  const input = context as unknown as SubmitOrderInput;
  if (
    !input.orderId ||
    !input.customerId ||
    !input.warehouseId ||
    !input.idempotencyKey ||
    input.currency !== "EUR" ||
    !Array.isArray(input.lines) ||
    input.lines.length === 0 ||
    input.lines.some(
      (line) =>
        !line.sku ||
        !Number.isInteger(line.quantity) ||
        line.quantity <= 0 ||
        !Number.isInteger(line.unitPriceCents) ||
        line.unitPriceCents < 0,
    )
  ) {
    throw new Error("submit-order input is invalid");
  }
  return input;
}

function findJoinedValue<T>(contexts: Record<string, unknown>[], key: string): T {
  const match = contexts.find((context) => key in context);
  if (!match) throw new Error(`joined context omitted ${key}`);
  return match[key] as T;
}

export function createReferenceSystem(
  providers: ReferenceProviders = createDeterministicProviders(),
): ReferenceSystem {
  Cadenza.reset();
  Cadenza.setMode("production");

  const auditRecords: AuditRecord[] = [];
  const notifications: CustomerNotification[] = [];

  const commercialPolicy = Cadenza.createGlobal(
    "Commercial policy",
    { minimumOrderCents: 100, currency: "EUR" },
    "Immutable order acceptance policy.",
    { key: "global.orders.commercial-policy" },
  );
  const calculateTotal = Cadenza.createHelper(
    "Calculate order total",
    (context) => ({
      totalCents: (context.lines as SubmitOrderInput["lines"]).reduce(
        (total, line) => total + line.quantity * line.unitPriceCents,
        0,
      ),
    }),
    "Calculates a deterministic integer-money total.",
    { key: "helper.orders.calculate-total" },
  );

  const orderActor = Cadenza.createActor<OrderState>({
    actorKey: "actor.orders.order",
    name: "Order",
    description: "Durable state for one business order.",
    defaultKey: "order.unassigned",
    key: { source: "field", field: "orderId" },
    initState: initialOrderState,
  });
  const inventoryActor = Cadenza.createActor<InventoryState>({
    actorKey: "actor.orders.inventory",
    name: "Warehouse inventory",
    description: "Available and reserved stock for one warehouse.",
    defaultKey: "warehouse.unassigned",
    key: { source: "field", field: "warehouseId" },
    initState: initialInventoryState,
  });

  Cadenza.defineIntent({
    name: "submit-order",
    description: "Validate and decide one order submission.",
    input: { type: "object" },
    output: { type: "object" },
  });
  Cadenza.defineIntent({
    name: "get-order-status",
    description: "Read the current durable state of an order.",
  });
  Cadenza.defineIntent({
    name: "cancel-order",
    description: "Cancel an accepted order and release its inventory.",
  });
  Cadenza.defineIntent({
    name: "advance-fulfillment",
    description: "Advance an accepted order through fulfillment.",
  });
  Cadenza.defineIntent({
    name: "prove-composition-conflict",
    description: "Expose deterministic conflicting terminal contributions.",
  });

  const validateSubmission = Cadenza.createTask(
    "Validate order submission",
    (context) => ({ ...assertSubmitOrderInput(context), validated: true }),
    "Rejects malformed order submissions before boundary decisions.",
    { key: "task.orders.validate-submission" },
  ).respondsTo("submit-order");

  const priceOrder = Cadenza.createTask(
    "Price order",
    async (context, _emit, _inquire, tools) => {
      const pricing = (await tools.helpers.calculateTotal!(context)) as {
        totalCents: number;
      };
      const policy = tools.globals.policy as {
        minimumOrderCents: number;
        currency: string;
      };
      return {
        ...context,
        pricing: {
          ...pricing,
          meetsMinimum: pricing.totalCents >= policy.minimumOrderCents,
        },
      };
    },
    "Applies immutable commercial policy to the submitted lines.",
    { key: "task.orders.price" },
  )
    .usesHelpers({ calculateTotal })
    .usesGlobals({ policy: commercialPolicy });

  const checkInventory = Cadenza.createTask(
    "Check inventory",
    inventoryActor.task(({ state, input }) => {
      const request = input as SubmitOrderInput;
      const missing = request.lines
        .filter(
          (line) => (state.availableBySku[line.sku] ?? 0) < line.quantity,
        )
        .map((line) => line.sku);
      return {
        ...input,
        inventory: { available: missing.length === 0, missing },
      };
    }),
    "Reads warehouse stock without mutating it.",
    { key: "task.orders.check-inventory" },
  );

  const assessRisk = Cadenza.createTask(
    "Assess order risk",
    async (context) => ({
      ...context,
      risk: await providers.assessRisk(context as SubmitOrderInput),
    }),
    "Uses a capability provider without exposing provider mechanics.",
    { key: "task.orders.assess-risk" },
  );

  const decideOrder = Cadenza.createUniqueTask(
    "Compose order decision",
    (context) => {
      const joined = context.joinedContexts as Record<string, unknown>[];
      const pricing = findJoinedValue<{
        totalCents: number;
        meetsMinimum: boolean;
      }>(joined, "pricing");
      const inventory = findJoinedValue<{
        available: boolean;
        missing: string[];
      }>(joined, "inventory");
      const risk = findJoinedValue<{ approved: boolean; reasons: string[] }>(
        joined,
        "risk",
      );
      const rejectionReasons = [
        ...(pricing.meetsMinimum ? [] : ["below-minimum-order"]),
        ...(inventory.available ? [] : inventory.missing.map((sku) => `out-of-stock:${sku}`)),
        ...risk.reasons,
      ];
      const source = joined[0] ?? {};
      return {
        ...source,
        pricing,
        inventory,
        risk,
        rejectionReasons,
        preliminarilyAccepted: rejectionReasons.length === 0,
      };
    },
    "Deterministically joins pricing, inventory, and risk decisions.",
    { key: "task.orders.compose-decision" },
  );

  const authorizePayment = Cadenza.createTask(
    "Authorize payment",
    async (context) => {
      if (context.preliminarilyAccepted !== true) {
        return { ...context, payment: { authorized: false, reference: null } };
      }
      const payment = await providers.authorizePayment(
        context as SubmitOrderInput,
        (context.pricing as { totalCents: number }).totalCents,
      );
      return {
        ...context,
        payment,
        rejectionReasons: payment.authorized
          ? context.rejectionReasons
          : [...(context.rejectionReasons as string[]), "payment-denied"],
      };
    },
    "Requests only a payment decision from the controlled provider.",
    { key: "task.orders.authorize-payment", retryCount: 1, retryDelay: 5 },
  );

  const reserveInventory = Cadenza.createTask(
    "Reserve inventory",
    inventoryActor.task(({ state, setState, input }) => {
      const request = input as SubmitOrderInput & {
        payment: { authorized: boolean };
        rejectionReasons: string[];
      };
      if (!request.payment.authorized || request.rejectionReasons.length > 0) {
        return { ...input, inventoryReserved: false };
      }
      const existing = state.reservationsByOrder[request.orderId];
      if (existing) return { ...input, inventoryReserved: true };

      const reservation = Object.fromEntries(
        request.lines.map((line) => [line.sku, line.quantity]),
      );
      const availableBySku = { ...state.availableBySku };
      for (const line of request.lines) {
        availableBySku[line.sku] = (availableBySku[line.sku] ?? 0) - line.quantity;
      }
      setState({
        availableBySku,
        reservationsByOrder: {
          ...state.reservationsByOrder,
          [request.orderId]: reservation,
        },
      });
      return { ...input, inventoryReserved: true };
    }, { access: "write" }),
    "Atomically reserves stock and ignores duplicate reservations.",
    { key: "task.orders.reserve-inventory" },
  );

  const recordOrder = Cadenza.createTask(
    "Record order decision",
    orderActor.task(({ state, setState, input }) => {
      const request = input as SubmitOrderInput & {
        pricing: { totalCents: number };
        inventoryReserved: boolean;
        rejectionReasons: string[];
      };
      if (state.processedMutationKeys.includes(request.idempotencyKey)) {
        return { ...input, order: state, idempotentReplay: true };
      }
      const status: OrderStatus =
        request.inventoryReserved && request.rejectionReasons.length === 0
          ? "accepted"
          : "rejected";
      const next: OrderState = {
        orderId: request.orderId,
        customerId: request.customerId,
        warehouseId: request.warehouseId,
        currency: request.currency,
        lines: request.lines,
        totalCents: request.pricing.totalCents,
        status,
        rejectionReasons: request.rejectionReasons,
        processedMutationKeys: [
          ...state.processedMutationKeys,
          request.idempotencyKey,
        ],
      };
      setState(next);
      return { ...input, order: next, idempotentReplay: false };
    }, { access: "write" }),
    "Persists the business decision behind an idempotency key.",
    { key: "task.orders.record-decision" },
  ).emits("orders.decision.recorded");

  validateSubmission.then(priceOrder, checkInventory, assessRisk);
  priceOrder.then(decideOrder);
  checkInventory.then(decideOrder);
  assessRisk.then(decideOrder);
  decideOrder.then(authorizePayment);
  authorizePayment.then(reserveInventory);
  reserveInventory.then(recordOrder);

  Cadenza.createTask(
    "Record order audit consequence",
    (context, _emit, _inquire, _tools, _progress, execution) => {
      const order = context.order as OrderState;
      auditRecords.push({
        orderId: order.orderId ?? "unknown",
        status: order.status,
        traceKey: execution?.scope.traceKey ?? null,
      });
      return true;
    },
    "Records the detached consequence without changing the inquiry result.",
    { key: "task.orders.audit-decision" },
  ).doOn("orders.decision.recorded");

  Cadenza.createTask(
    "Read order status",
    orderActor.task(({ state, input }) => ({ ...input, order: state })),
    "Reads one keyed order state.",
    { key: "task.orders.read-status" },
  ).respondsTo("get-order-status");

  const readOrderForCancellation = Cadenza.createTask(
    "Read order for cancellation",
    orderActor.task(({ state, input }) => ({ ...input, order: state })),
    "Loads the durable order before compensating inventory.",
    { key: "task.orders.read-for-cancellation" },
  ).respondsTo("cancel-order");
  const releaseInventory = Cadenza.createTask(
    "Release cancelled inventory",
    inventoryActor.task(({ state, setState, input }) => {
      const order = input.order as OrderState;
      const orderId = order.orderId ?? String(input.orderId);
      const reservation = state.reservationsByOrder[orderId];
      if (!reservation) return { ...input, inventoryReleased: false };
      const availableBySku = { ...state.availableBySku };
      for (const [sku, quantity] of Object.entries(reservation)) {
        availableBySku[sku] = (availableBySku[sku] ?? 0) + quantity;
      }
      const reservationsByOrder = { ...state.reservationsByOrder };
      delete reservationsByOrder[orderId];
      setState({ availableBySku, reservationsByOrder });
      return { ...input, inventoryReleased: true };
    }, { access: "write" }),
    "Compensates an existing stock reservation exactly once.",
    { key: "task.orders.release-inventory" },
  );
  const markCancelled = Cadenza.createTask(
    "Mark order cancelled",
    orderActor.task(({ state, setState, input }) => {
      if (state.status === "cancelled") {
        return { ...input, order: state, idempotentReplay: true };
      }
      if (state.status !== "accepted") {
        return { ...input, order: state, cancellationRejected: true };
      }
      const next = { ...state, status: "cancelled" as const };
      setState(next);
      return { ...input, order: next, idempotentReplay: false };
    }, { access: "write" }),
    "Transitions only accepted orders to cancelled.",
    { key: "task.orders.mark-cancelled" },
  ).emits("orders.cancelled");
  readOrderForCancellation.then(releaseInventory);
  releaseInventory.then(markCancelled);

  const advanceFulfillment = Cadenza.createTask(
    "Advance order fulfillment",
    orderActor.task(({ state, setState, input }) => {
      const nextStatus: Partial<Record<OrderStatus, OrderStatus>> = {
        accepted: "picking",
        picking: "packed",
        packed: "shipped",
      };
      const status = nextStatus[state.status];
      if (!status) return { ...input, order: state, advanced: false };
      const next = { ...state, status };
      setState(next);
      return { ...input, order: next, advanced: true };
    }, { access: "write" }),
    "Applies the bounded fulfillment state machine.",
    { key: "task.orders.advance-fulfillment" },
  ).respondsTo("advance-fulfillment");

  const createShippingLabel = Cadenza.createThrottledTask(
    "Create shipping label",
    async (context) => ({
      ...context,
      shippingLabel: await providers.createShippingLabel(String(context.orderId)),
    }),
    (context) => String(context?.carrierAccount ?? "default-carrier"),
    "Serializes carrier work per account while allowing independent accounts.",
    { key: "task.fulfillment.create-shipping-label" },
  );

  const notifyCustomer = Cadenza.createDebounceTask(
    "Notify customer of fulfillment status",
    (context) => {
      notifications.push({
        orderId: String(context.orderId),
        status: context.status as OrderStatus,
      });
      return context;
    },
    "Collapses rapid status changes into the latest customer notification.",
    15,
    { key: "task.fulfillment.notify-customer", leading: false, trailing: true },
  );
  const returnFulfillment = Cadenza.createTask(
    "Return fulfillment state",
    (context) => context,
    "Keeps the actor transition as the inquiry result.",
    { key: "task.fulfillment.return-state" },
  );
  advanceFulfillment.then(returnFulfillment, {
    task: notifyCustomer,
    contributesToResult: false,
  });

  const conflictRoot = Cadenza.createTask(
    "Start composition conflict proof",
    (context) => context,
    "Starts a deliberate conflicting terminal composition.",
    { key: "task.proof.start-composition-conflict" },
  ).respondsTo("prove-composition-conflict");
  const conflictLeft = Cadenza.createTask(
    "Contribute left shipping decision",
    (context) => ({ ...context, selectedCarrier: "carrier-a" }),
    "Produces one valid but incompatible terminal decision.",
    { key: "task.proof.conflict-left" },
  );
  const conflictRight = Cadenza.createTask(
    "Contribute right shipping decision",
    (context) => ({ ...context, selectedCarrier: "carrier-b" }),
    "Produces the conflicting terminal decision.",
    { key: "task.proof.conflict-right" },
  );
  conflictRoot.then(conflictLeft, conflictRight);

  return {
    providers,
    auditRecords,
    notifications,
    inquire: (intent, context) => Cadenza.inquire(intent, context),
    waitForPaymentConfirmation(orderId) {
      return new Promise((resolve) => {
        Cadenza.createEphemeralTask(
          `Await payment confirmation ${orderId}`,
          (context) => {
            resolve(context);
            return context;
          },
          "Bridges one exact external confirmation into an awaiting workflow.",
          { key: `task.payment.await-confirmation-${orderId}` },
        ).doOn(`payments.confirmed:${orderId}`);
      });
    },
    emitPaymentConfirmation(orderId, paymentReference) {
      Cadenza.emit(`payments.confirmed:${orderId}`, {
        orderId,
        paymentReference,
      });
    },
    runShippingLabel(orderId, carrierAccount) {
      return Promise.resolve(
        Cadenza.run(createShippingLabel, { orderId, carrierAccount }),
      );
    },
    runNotification(orderId, status) {
      return Promise.resolve(Cadenza.run(notifyCustomer, { orderId, status }));
    },
    snapshot: () => Cadenza.snapshotRuntime(),
    tasks: { createShippingLabel, notifyCustomer },
  };
}
