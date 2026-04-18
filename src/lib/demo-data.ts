/**
 * Demo data generated from real Hakora Cocina 2025 files.
 *
 * Sources:
 *  - Ventas Hakora Cocina precios verano - 2025.xlsx  (BD Negocio + Ventas sheets)
 *  - Gastos Hakora Cocina 2025.xlsx  (monthly sheets Enero–Diciembre, 2024 actuals)
 *
 * Revenue targets for Jan–May 2025 are real totals from the Ventas file.
 * Jun–Dec are projected using real 2024 cost structure with a ~30 % margin.
 * Cost targets mirror real 2024 monthly gastos totals.
 */

import type { ProcessedMonth } from "@/context/DataContext";
import type { SalesRow, CostRow } from "@/lib/parser";
import {
  calculateNetMargin,
  calculateAverageTicket,
  calculateChannelBreakdown,
  calculatePaymentNetRevenue,
  calculateBreakeven,
  detectAnomalies,
  type MonthlyData,
  type FeeConfig,
} from "@/lib/calculations";

// ─── Product catalogue (real prices & costs from BD Negocio) ─────────────────
// Weights are calibrated to top-seller share from the real Ventas file.

const PRODUCTS = [
  { name: "Pata muslo a la portuguesa con papas y arvejas", price: 9000, cost: 2600, weight: 0.148 },
  { name: "Pollo desmechado",                               price: 5500, cost: 1773, weight: 0.139 },
  { name: "Curry de garbanzos, pollo y vegetales",          price: 9000, cost: 2647, weight: 0.103 },
  { name: "Carne braseada",                                 price: 6400, cost: 2547, weight: 0.095 },
  { name: "Solomillo agridulce con batatas asadas",         price: 9000, cost: 3893, weight: 0.086 },
  { name: "Pastel de papa & carne",                         price: 8500, cost: 2118, weight: 0.077 },
  { name: "Wok de arroz, porotos y vegetales",              price: 6500, cost: 721,  weight: 0.074 },
  { name: "Vegetales grillados",                            price: 3000, cost: 981,  weight: 0.068 },
  { name: "Arroz especiado con verduras",                   price: 3000, cost: 412,  weight: 0.062 },
  { name: "Albondigas con arroz",                           price: 8500, cost: 1734, weight: 0.148 },
];

// ─── Client portfolio (real clients from Ventas file) ────────────────────────
// Weights calibrated to share of total revenue in the real file.

const CLIENTS = [
  { name: "MMS",                weight: 0.191 },
  { name: "Regina Dal Pont",    weight: 0.066 },
  { name: "Andrea Gouk",        weight: 0.048 },
  { name: "Ayelen Macias",      weight: 0.044 },
  { name: "Romina Riedel",      weight: 0.035 },
  { name: "Silvia Rettarolli",  weight: 0.024 },
  { name: "Milagros Campaña",   weight: 0.022 },
  { name: "Patricia Servante",  weight: 0.022 },
  { name: "Pedidos Varios",     weight: 0.548 },
];

// ─── Channels (real: all sales via WhatsApp) ──────────────────────────────────

const CHANNELS = [
  "Watsapp",
  "Watsapp",
  "Watsapp",
  "Watsapp",
  "Watsapp",
  "Online",
  "Salón",
];

// ─── Payment methods (real: 82.6 % Mercado Pago, 17.4 % Efectivo) ────────────

const PAYMENTS = [
  "Mercado Pago",
  "Mercado Pago",
  "Mercado Pago",
  "Mercado Pago",
  "Mercado Pago",
  "Efectivo",
  "Efectivo",
];

// ─── Cost categories (real breakdown from 2024 gastos) ───────────────────────
// Annual proportions: Alimentos 63 %, MKT 20 %, Packaging 8 %,
//                     Transporte 5 %, Cocina/CAPEX 3 %, Otros 1 %

const COST_CATS = [
  { name: "Alimentos",  pct: 0.63 },
  { name: "MKT",        pct: 0.20 },
  { name: "Packaging",  pct: 0.08 },
  { name: "Transporte", pct: 0.05 },
  { name: "Cocina",     pct: 0.03 },
  { name: "Otros",      pct: 0.01 },
];

// ─── Monthly revenue/cost targets ────────────────────────────────────────────
// Revenue Jan–May 2025: real totals from Ventas file.
// Revenue Jun–Dec 2025: projected (real 2024 costs × 1.43 ≈ 30 % margin).
// Cost targets: real 2024 monthly gastos (Enero–Diciembre).
//
// Note: Jan 2025 and May 2025 are negative-margin months in the real data —
// Jan was the business ramp-up; May had heavy CAPEX (commercial freezers).
// These are kept as-is so anomaly detection surfaces them correctly.

const MONTHLY_TARGETS = [
  { month: 0,  label: "enero 2025",      rev:   362_250, costs:   434_907 },
  { month: 1,  label: "febrero 2025",    rev:   801_050, costs:   512_385 },
  { month: 2,  label: "marzo 2025",      rev: 1_950_000, costs:   589_020 },
  { month: 3,  label: "abril 2025",      rev: 2_685_200, costs: 1_739_680 },
  { month: 4,  label: "mayo 2025",       rev: 1_400_000, costs: 1_100_000 },
  { month: 5,  label: "junio 2025",      rev: 1_651_000, costs: 1_155_114 },
  { month: 6,  label: "julio 2025",      rev:   999_000, costs:   699_166 },
  { month: 7,  label: "agosto 2025",     rev: 1_329_000, costs:   930_099 },
  { month: 8,  label: "septiembre 2025", rev: 1_037_000, costs:   725_824 },
  { month: 9,  label: "octubre 2025",    rev: 1_042_000, costs:   729_489 },
  { month: 10, label: "noviembre 2025",  rev: 1_899_000, costs: 1_329_187 },
  { month: 11, label: "diciembre 2025",  rev: 1_759_000, costs: 1_231_335 },
];

const YEAR = 2025;

// ─── Fee config (real: MP 6.8 %, Efectivo 0 %) ───────────────────────────────

const FEE_CONFIG: FeeConfig = {
  "mercado pago": 0.068,
  mercadopago:    0.068,
  efectivo:       0,
  transferencia:  0,
};

// ─── Row generators ───────────────────────────────────────────────────────────

function generateSalesRows(targetRev: number, month: number): SalesRow[] {
  const mm   = String(month + 1).padStart(2, "0");
  const rows: SalesRow[] = [];

  CLIENTS.forEach((client, ci) => {
    PRODUCTS.forEach((product, pi) => {
      const amount   = targetRev * client.weight * product.weight;
      const cantidad = Math.max(1, Math.round(amount / product.price));
      const canal         = CHANNELS[(ci * 3 + pi * 2) % CHANNELS.length];
      const medio_de_pago = PAYMENTS[(ci * 5 + pi * 3) % PAYMENTS.length];
      rows.push({
        fecha:           `${YEAR}-${mm}-15`,
        producto:        product.name,
        cantidad,
        precio_unitario: product.price,
        cliente:         client.name,
        canal,
        medio_de_pago,
      });
    });
  });

  return rows;
}

function generateCostRows(targetCosts: number, month: number, label: string): CostRow[] {
  const mm = String(month + 1).padStart(2, "0");
  return COST_CATS.map((cat) => ({
    fecha:       `${YEAR}-${mm}-01`,
    categoria:   cat.name,
    descripcion: `${cat.name} — ${label}`,
    monto:       Math.round(targetCosts * cat.pct),
  }));
}

// ─── Main generator ───────────────────────────────────────────────────────────

export function generateDemoData(): ProcessedMonth[] {
  const months: ProcessedMonth[] = [];

  for (const target of MONTHLY_TARGETS) {
    const { month, label, rev, costs: costTarget } = target;
    const mm = String(month + 1).padStart(2, "0");

    const salesRows = generateSalesRows(rev, month);
    const costRows  = generateCostRows(costTarget, month, label);

    const totalRevenue = salesRows.reduce((s, r) => s + r.cantidad * r.precio_unitario, 0);
    const totalCosts   = costRows.reduce((s, r) => s + r.monto, 0);
    const totalUnits   = salesRows.reduce((s, r) => s + r.cantidad, 0);

    const netMargin         = calculateNetMargin(totalRevenue, totalCosts);
    const averageTicket     = calculateAverageTicket(salesRows);
    const channelBreakdown  = calculateChannelBreakdown(salesRows);
    const paymentNetRevenue = calculatePaymentNetRevenue(salesRows, FEE_CONFIG);

    const avgSalePrice = totalUnits > 0 ? totalRevenue / totalUnits : 0;
    const breakeven    = calculateBreakeven(totalCosts, avgSalePrice);

    const currentMes = `${YEAR}-${mm}`;
    const history: MonthlyData[] = [
      ...months.map((m) => ({
        mes:       m.processedAt.slice(0, 7),
        revenue:   m.totalRevenue,
        costs:     m.totalCosts,
        units:     m.totalUnits,
        avgTicket: m.averageTicket,
      })),
      { mes: currentMes, revenue: totalRevenue, costs: totalCosts, units: totalUnits, avgTicket: averageTicket },
    ];
    const anomalies = detectAnomalies(history).filter((a) => a.mes === currentMes);

    const processedAt = new Date(YEAR, month + 1, 0, 23, 59, 0).toISOString();

    months.push({
      id:           `demo-${YEAR}-${mm}`,
      mesLabel:     label,
      processedAt,
      salesRows,
      costRows,
      totalRevenue,
      totalCosts,
      totalUnits,
      netMargin,
      averageTicket,
      breakeven,
      channelBreakdown,
      paymentNetRevenue,
      anomalies,
    });
  }

  return months;
}
