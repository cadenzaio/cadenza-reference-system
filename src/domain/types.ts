export type Currency = "EUR";

export interface OrderLine {
  sku: string;
  quantity: number;
  unitPriceCents: number;
}

export interface SubmitOrderInput {
  orderId: string;
  customerId: string;
  warehouseId: string;
  idempotencyKey: string;
  currency: Currency;
  lines: OrderLine[];
  riskProfile: "normal" | "blocked";
  paymentToken: string;
}

export type OrderStatus =
  | "new"
  | "rejected"
  | "accepted"
  | "cancelled"
  | "picking"
  | "packed"
  | "shipped";

export interface OrderState {
  orderId: string | null;
  customerId: string | null;
  warehouseId: string | null;
  currency: Currency;
  lines: OrderLine[];
  totalCents: number;
  status: OrderStatus;
  rejectionReasons: string[];
  processedMutationKeys: string[];
}

export interface InventoryState {
  availableBySku: Record<string, number>;
  reservationsByOrder: Record<string, Record<string, number>>;
}

export interface AuditRecord {
  orderId: string;
  status: OrderStatus;
  traceKey: string | null;
}

export interface CustomerNotification {
  orderId: string;
  status: OrderStatus;
}
