import assert from "node:assert/strict";
import { test } from "node:test";
import {
  calculateWarehouseStock,
  MAX_WAREHOUSE_STOCK,
  validateWarehouseReservation,
} from "../lib/warehouse";

test("warehouse stock movements update quantities without going negative", () => {
  assert.deepEqual(
    calculateWarehouseStock(12, { type: "OUTBOUND", quantity: 5 }),
    { ok: true, quantity: 7 },
  );
  assert.deepEqual(
    calculateWarehouseStock(12, { type: "INBOUND", quantity: 5 }),
    { ok: true, quantity: 17 },
  );
  assert.deepEqual(
    calculateWarehouseStock(2, { type: "OUTBOUND", quantity: 3 }),
    { ok: false, reason: "INSUFFICIENT_STOCK" },
  );
});

test("warehouse reservations enforce available stock and matching units", () => {
  assert.deepEqual(
    validateWarehouseReservation({
      stock: 10,
      reserved: 3,
      requested: 7,
      itemUnit: "Paket",
      needUnit: " paket ",
    }),
    { ok: true },
  );
  assert.deepEqual(
    validateWarehouseReservation({
      stock: 10,
      reserved: 3,
      requested: 8,
      itemUnit: "paket",
      needUnit: "paket",
    }),
    { ok: false, reason: "INSUFFICIENT_STOCK" },
  );
  assert.deepEqual(
    validateWarehouseReservation({
      stock: 10,
      reserved: 0,
      requested: 1,
      itemUnit: "dus",
      needUnit: "paket",
    }),
    { ok: false, reason: "UNIT_MISMATCH" },
  );
});

test("warehouse stock rejects invalid quantities and over-limit totals", () => {
  assert.deepEqual(
    calculateWarehouseStock(-1, { type: "INBOUND", quantity: 1 }),
    { ok: false, reason: "INVALID_STOCK" },
  );
  assert.deepEqual(
    calculateWarehouseStock(1, { type: "INBOUND", quantity: 0 }),
    { ok: false, reason: "INVALID_STOCK" },
  );
  assert.deepEqual(
    calculateWarehouseStock(MAX_WAREHOUSE_STOCK, {
      type: "INBOUND",
      quantity: 1,
    }),
    { ok: false, reason: "STOCK_LIMIT" },
  );
});
