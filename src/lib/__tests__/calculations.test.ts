import {
  calculateNetMargin,
  calculateBreakeven,
  calculateFoodCost,
  classifyBCG,
  detectAnomalies,
  calculateAverageTicket,
  calculateChannelBreakdown,
  calculatePaymentNetRevenue,
  type MonthlyData,
} from "../calculations";
import type { SalesRow } from "../parser";

// ─── Shared Hakora fixture data ────────────────────────────────────────────────
//
// Real-world anchors:
//   Annual revenue   : $21,277,550
//   Food cost        : 25.9 %
//   Breakeven        : ~273 units
//   Top product margin: 80 %

const ANNUAL_REVENUE = 21_277_550;
const FOOD_COST_PCT = 25.9;
// At 25.9 % food cost: unit_cost = 0.259 × sale_price
// For a $1 000 sale price → unit cost = $259
const UNIT_COST = 259;
const SALE_PRICE = 1_000;

// Breakeven anchor: fixedCosts / avgContributionMargin = 273
// Using avgContributionMargin = $3 000/unit → fixedCosts = 273 × 3 000 = 819 000
const FIXED_COSTS = 819_000;
const AVG_CONTRIBUTION_MARGIN = 3_000;
const EXPECTED_BREAKEVEN = 273;

// Net margin: derive total costs from revenue & a ~26 % margin target
// margin = (rev - costs) / rev → costs = rev × (1 − margin/100)
const NET_MARGIN_TARGET = 26.0; // %
const TOTAL_COSTS = ANNUAL_REVENUE * (1 - NET_MARGIN_TARGET / 100); // ≈ 15,745,387

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeSalesRow(overrides: Partial<SalesRow> = {}): SalesRow {
  return {
    fecha: "2024-01-15",
    producto: "Pasta",
    cantidad: 1,
    precio_unitario: 1_000,
    cliente: "cliente_a",
    canal: "salon",
    medio_de_pago: "tarjeta",
    ...overrides,
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// 1. calculateNetMargin
// ═══════════════════════════════════════════════════════════════════════════════

describe("calculateNetMargin", () => {
  test("returns correct margin for Hakora annual figures (~26 %)", () => {
    const result = calculateNetMargin(ANNUAL_REVENUE, TOTAL_COSTS);
    expect(result).toBeCloseTo(NET_MARGIN_TARGET, 0);
  });

  test("returns 0 when revenue is 0", () => {
    expect(calculateNetMargin(0, 5_000)).toBe(0);
  });

  test("returns 100 when costs are 0", () => {
    expect(calculateNetMargin(100_000, 0)).toBe(100);
  });

  test("returns negative margin when costs exceed revenue", () => {
    // costs $1 200 on $1 000 revenue → −20 %
    expect(calculateNetMargin(1_000, 1_200)).toBeCloseTo(-20, 5);
  });

  test("simple known case: $500 revenue, $300 costs → 40 %", () => {
    expect(calculateNetMargin(500, 300)).toBeCloseTo(40, 5);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 2. calculateBreakeven
// ═══════════════════════════════════════════════════════════════════════════════

describe("calculateBreakeven", () => {
  test("returns ~273 units for Hakora fixed costs and contribution margin", () => {
    const result = calculateBreakeven(FIXED_COSTS, AVG_CONTRIBUTION_MARGIN);
    expect(result).toBeCloseTo(EXPECTED_BREAKEVEN, 0);
  });

  test("returns exact integer when inputs divide evenly", () => {
    expect(calculateBreakeven(60_000, 300)).toBe(200);
  });

  test("returns Infinity when contribution margin is 0", () => {
    expect(calculateBreakeven(100_000, 0)).toBe(Infinity);
  });

  test("returns Infinity when contribution margin is negative", () => {
    expect(calculateBreakeven(100_000, -500)).toBe(Infinity);
  });

  test("returns 0 when fixed costs are 0", () => {
    expect(calculateBreakeven(0, 3_000)).toBe(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 3. calculateFoodCost
// ═══════════════════════════════════════════════════════════════════════════════

describe("calculateFoodCost", () => {
  test("returns 25.9 % for Hakora unit cost / sale price", () => {
    expect(calculateFoodCost(UNIT_COST, SALE_PRICE)).toBeCloseTo(FOOD_COST_PCT, 1);
  });

  test("top product with 80 % margin → 20 % food cost", () => {
    // margin 80 % means food cost 20 %
    expect(calculateFoodCost(200, 1_000)).toBeCloseTo(20, 5);
  });

  test("returns 0 when sale price is 0", () => {
    expect(calculateFoodCost(200, 0)).toBe(0);
  });

  test("returns 100 when unit cost equals sale price (zero margin)", () => {
    expect(calculateFoodCost(500, 500)).toBe(100);
  });

  test("returns > 100 when cost exceeds sale price (loss item)", () => {
    expect(calculateFoodCost(600, 500)).toBeCloseTo(120, 5);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 4. classifyBCG
// ═══════════════════════════════════════════════════════════════════════════════

describe("classifyBCG", () => {
  const avgUnits = 100;
  const avgMargin = 50; // % or absolute — the function only compares

  test("estrella: high units, high margin (top Hakora product)", () => {
    // Top product has 80 % margin — clearly above average
    expect(classifyBCG(150, 80, avgUnits, avgMargin)).toBe("estrella");
  });

  test("vaca: high units, low margin", () => {
    expect(classifyBCG(200, 30, avgUnits, avgMargin)).toBe("vaca");
  });

  test("interrogante: low units, high margin", () => {
    expect(classifyBCG(50, 75, avgUnits, avgMargin)).toBe("interrogante");
  });

  test("perro: low units, low margin", () => {
    expect(classifyBCG(20, 15, avgUnits, avgMargin)).toBe("perro");
  });

  test("exactly at average units & margin classifies as estrella", () => {
    // Boundary: >= average → high
    expect(classifyBCG(avgUnits, avgMargin, avgUnits, avgMargin)).toBe("estrella");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 5. detectAnomalies
// ═══════════════════════════════════════════════════════════════════════════════

describe("detectAnomalies", () => {
  const baseMonth = (mes: string, overrides: Partial<MonthlyData> = {}): MonthlyData => ({
    mes,
    revenue: 1_800_000,
    costs: 1_300_000,
    units: 600,
    ...overrides,
  });

  test("returns empty array for fewer than 2 months", () => {
    expect(detectAnomalies([])).toEqual([]);
    expect(detectAnomalies([baseMonth("2024-01")])).toEqual([]);
  });

  test("detects caida_ingresos when revenue drops > 20 %", () => {
    const data: MonthlyData[] = [
      baseMonth("2024-01", { revenue: 1_800_000 }),
      baseMonth("2024-02", { revenue: 1_200_000 }), // −33 %
    ];
    const anomalies = detectAnomalies(data);
    expect(anomalies.some((a) => a.tipo === "caida_ingresos")).toBe(true);
    const a = anomalies.find((a) => a.tipo === "caida_ingresos")!;
    expect(a.mes).toBe("2024-02");
    expect(a.variacion).toBeLessThan(-20);
  });

  test("detects spike_ingresos when revenue rises > 50 %", () => {
    const data: MonthlyData[] = [
      baseMonth("2024-01", { revenue: 1_000_000 }),
      baseMonth("2024-02", { revenue: 1_600_000 }), // +60 %
    ];
    const anomalies = detectAnomalies(data);
    expect(anomalies.some((a) => a.tipo === "spike_ingresos")).toBe(true);
  });

  test("detects spike_costos when costs rise > 30 %", () => {
    const data: MonthlyData[] = [
      baseMonth("2024-01", { costs: 1_000_000 }),
      baseMonth("2024-02", { costs: 1_400_000 }), // +40 %
    ];
    const anomalies = detectAnomalies(data);
    expect(anomalies.some((a) => a.tipo === "spike_costos")).toBe(true);
  });

  test("detects caida_costos when costs drop > 30 %", () => {
    const data: MonthlyData[] = [
      baseMonth("2024-01", { costs: 1_000_000 }),
      baseMonth("2024-02", { costs: 600_000 }), // −40 %
    ];
    const anomalies = detectAnomalies(data);
    expect(anomalies.some((a) => a.tipo === "caida_costos")).toBe(true);
  });

  test("no anomalies for stable month-over-month data", () => {
    const data: MonthlyData[] = [
      baseMonth("2024-01"),
      baseMonth("2024-02"),
      baseMonth("2024-03"),
    ];
    // All identical months → no MoM change anomalies; ticket variance = 0 → no ticket anomalies
    const anomalies = detectAnomalies(data);
    expect(anomalies).toHaveLength(0);
  });

  test("anomaly objects contain required fields", () => {
    const data: MonthlyData[] = [
      baseMonth("2024-01", { revenue: 2_000_000 }),
      baseMonth("2024-02", { revenue: 1_000_000 }), // −50 %
    ];
    const anomalies = detectAnomalies(data);
    const a = anomalies[0];
    expect(a).toHaveProperty("mes");
    expect(a).toHaveProperty("tipo");
    expect(a).toHaveProperty("descripcion");
    expect(typeof a.descripcion).toBe("string");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 6. calculateAverageTicket
// ═══════════════════════════════════════════════════════════════════════════════

describe("calculateAverageTicket", () => {
  test("returns 0 for empty data", () => {
    expect(calculateAverageTicket([])).toBe(0);
  });

  test("groups by fecha+cliente to compute transaction-level ticket", () => {
    // Two line items for the same client on the same day = one transaction of $3 000
    const rows: SalesRow[] = [
      makeSalesRow({ fecha: "2024-01-01", cliente: "A", cantidad: 1, precio_unitario: 2_000 }),
      makeSalesRow({ fecha: "2024-01-01", cliente: "A", cantidad: 1, precio_unitario: 1_000 }),
      // Different client → second transaction of $1 500
      makeSalesRow({ fecha: "2024-01-01", cliente: "B", cantidad: 1, precio_unitario: 1_500 }),
    ];
    // avg ticket = (3 000 + 1 500) / 2 = 2 250
    expect(calculateAverageTicket(rows)).toBeCloseTo(2_250, 5);
  });

  test("falls back to row-level average when cliente is blank", () => {
    const rows: SalesRow[] = [
      makeSalesRow({ cliente: "", cantidad: 2, precio_unitario: 500 }), // $1 000
      makeSalesRow({ cliente: "", cantidad: 1, precio_unitario: 2_000 }), // $2 000
    ];
    // avg = (1 000 + 2 000) / 2 = 1 500
    expect(calculateAverageTicket(rows)).toBeCloseTo(1_500, 5);
  });

  test("single row returns its own line total", () => {
    const rows: SalesRow[] = [makeSalesRow({ cantidad: 3, precio_unitario: 1_000 })];
    expect(calculateAverageTicket(rows)).toBe(3_000);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 7. calculateChannelBreakdown
// ═══════════════════════════════════════════════════════════════════════════════

describe("calculateChannelBreakdown", () => {
  test("returns empty array for empty data", () => {
    expect(calculateChannelBreakdown([])).toEqual([]);
  });

  test("correctly groups and computes percentages", () => {
    const rows: SalesRow[] = [
      makeSalesRow({ canal: "salon", cantidad: 10, precio_unitario: 1_000 }), // $10 000
      makeSalesRow({ canal: "salon", cantidad: 5,  precio_unitario: 1_000 }), // $5 000
      makeSalesRow({ canal: "delivery", cantidad: 5, precio_unitario: 1_000 }), // $5 000
    ];
    // Total = $20 000 | salon = $15 000 (75 %) | delivery = $5 000 (25 %)
    const result = calculateChannelBreakdown(rows);
    expect(result).toHaveLength(2);

    const salon = result.find((r) => r.canal === "salon")!;
    expect(salon.total).toBe(15_000);
    expect(salon.percentage).toBeCloseTo(75, 5);

    const delivery = result.find((r) => r.canal === "delivery")!;
    expect(delivery.total).toBe(5_000);
    expect(delivery.percentage).toBeCloseTo(25, 5);
  });

  test("results are sorted descending by total", () => {
    const rows: SalesRow[] = [
      makeSalesRow({ canal: "delivery", cantidad: 1, precio_unitario: 500 }),
      makeSalesRow({ canal: "salon",    cantidad: 1, precio_unitario: 2_000 }),
    ];
    const result = calculateChannelBreakdown(rows);
    expect(result[0].canal).toBe("salon");
  });

  test("percentages sum to 100", () => {
    const rows: SalesRow[] = [
      makeSalesRow({ canal: "salon",    cantidad: 3, precio_unitario: 1_000 }),
      makeSalesRow({ canal: "delivery", cantidad: 2, precio_unitario: 1_000 }),
      makeSalesRow({ canal: "takeaway", cantidad: 5, precio_unitario: 1_000 }),
    ];
    const result = calculateChannelBreakdown(rows);
    const total = result.reduce((sum, r) => sum + r.percentage, 0);
    expect(total).toBeCloseTo(100, 5);
  });

  test("blank canal is grouped as 'Sin canal'", () => {
    const rows: SalesRow[] = [
      makeSalesRow({ canal: "", cantidad: 1, precio_unitario: 1_000 }),
    ];
    const result = calculateChannelBreakdown(rows);
    expect(result[0].canal).toBe("Sin canal");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 8. calculatePaymentNetRevenue
// ═══════════════════════════════════════════════════════════════════════════════

describe("calculatePaymentNetRevenue", () => {
  const feeConfig = {
    tarjeta: 0.03,         // 3 %
    mercadopago: 0.055,    // 5.5 %
    efectivo: 0,           // 0 %
  };

  test("returns empty array for empty data", () => {
    expect(calculatePaymentNetRevenue([], feeConfig)).toEqual([]);
  });

  test("computes bruto, comision, and neto correctly", () => {
    const rows: SalesRow[] = [
      makeSalesRow({ medio_de_pago: "tarjeta", cantidad: 10, precio_unitario: 1_000 }),
    ];
    // bruto = $10 000, comision = $300 (3 %), neto = $9 700
    const result = calculatePaymentNetRevenue(rows, feeConfig);
    const tarjeta = result.find((r) => r.medio === "tarjeta")!;
    expect(tarjeta.bruto).toBe(10_000);
    expect(tarjeta.comision).toBeCloseTo(300, 5);
    expect(tarjeta.neto).toBeCloseTo(9_700, 5);
  });

  test("efectivo has 0 commission and neto equals bruto", () => {
    const rows: SalesRow[] = [
      makeSalesRow({ medio_de_pago: "efectivo", cantidad: 5, precio_unitario: 1_000 }),
    ];
    const result = calculatePaymentNetRevenue(rows, feeConfig);
    const ef = result.find((r) => r.medio === "efectivo")!;
    expect(ef.comision).toBe(0);
    expect(ef.neto).toBe(ef.bruto);
  });

  test("unknown medio defaults to 0 % fee", () => {
    const rows: SalesRow[] = [
      makeSalesRow({ medio_de_pago: "cheque", cantidad: 1, precio_unitario: 5_000 }),
    ];
    const result = calculatePaymentNetRevenue(rows, feeConfig);
    const ch = result.find((r) => r.medio === "cheque")!;
    expect(ch.comision).toBe(0);
    expect(ch.neto).toBe(5_000);
  });

  test("handles multiple medios and sorts by bruto descending", () => {
    const rows: SalesRow[] = [
      makeSalesRow({ medio_de_pago: "efectivo",   cantidad: 2, precio_unitario: 500 }),   // $1 000
      makeSalesRow({ medio_de_pago: "tarjeta",    cantidad: 5, precio_unitario: 1_000 }), // $5 000
      makeSalesRow({ medio_de_pago: "mercadopago",cantidad: 3, precio_unitario: 2_000 }), // $6 000
    ];
    const result = calculatePaymentNetRevenue(rows, feeConfig);
    expect(result[0].medio).toBe("mercadopago"); // highest bruto
    expect(result[1].medio).toBe("tarjeta");
    expect(result[2].medio).toBe("efectivo");
  });

  test("mercadopago 5.5 % fee on $6 000 → comision $330, neto $5 670", () => {
    const rows: SalesRow[] = [
      makeSalesRow({ medio_de_pago: "mercadopago", cantidad: 3, precio_unitario: 2_000 }),
    ];
    const result = calculatePaymentNetRevenue(rows, feeConfig);
    const mp = result[0];
    expect(mp.bruto).toBe(6_000);
    expect(mp.comision).toBeCloseTo(330, 5);
    expect(mp.neto).toBeCloseTo(5_670, 5);
  });
});
