export const MAX_WAREHOUSE_STOCK = 1_000_000;

export type WarehouseStockMovementType = "INBOUND" | "OUTBOUND";

export type WarehouseStockCalculation =
  | { ok: true; quantity: number }
  | {
      ok: false;
      reason: "INSUFFICIENT_STOCK" | "STOCK_LIMIT" | "INVALID_STOCK";
    };

export type WarehouseReservationValidation =
  | { ok: true }
  | {
      ok: false;
      reason:
        | "INSUFFICIENT_STOCK"
        | "UNIT_MISMATCH"
        | "INVALID_STOCK";
    };

export function validateWarehouseReservation(input: {
  stock: number;
  reserved: number;
  requested: number;
  itemUnit: string;
  needUnit: string;
}): WarehouseReservationValidation {
  if (
    !Number.isSafeInteger(input.stock) ||
    !Number.isSafeInteger(input.reserved) ||
    !Number.isSafeInteger(input.requested) ||
    input.stock < 0 ||
    input.reserved < 0 ||
    input.reserved > input.stock ||
    input.requested < 1
  ) {
    return { ok: false, reason: "INVALID_STOCK" };
  }
  if (
    input.itemUnit.trim().toLocaleLowerCase("id-ID") !==
    input.needUnit.trim().toLocaleLowerCase("id-ID")
  ) {
    return { ok: false, reason: "UNIT_MISMATCH" };
  }
  if (input.requested > input.stock - input.reserved) {
    return { ok: false, reason: "INSUFFICIENT_STOCK" };
  }
  return { ok: true };
}

export function calculateWarehouseStock(
  current: number,
  movement: { type: WarehouseStockMovementType; quantity: number },
): WarehouseStockCalculation {
  if (
    !Number.isSafeInteger(current) ||
    !Number.isSafeInteger(movement.quantity) ||
    current < 0 ||
    movement.quantity < 1
  ) {
    return { ok: false, reason: "INVALID_STOCK" };
  }

  const quantity =
    current + (movement.type === "INBOUND" ? movement.quantity : -movement.quantity);
  if (quantity < 0) return { ok: false, reason: "INSUFFICIENT_STOCK" };
  if (quantity > MAX_WAREHOUSE_STOCK) {
    return { ok: false, reason: "STOCK_LIMIT" };
  }

  return { ok: true, quantity };
}
