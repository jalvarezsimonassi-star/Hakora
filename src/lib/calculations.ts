import type { SalesRow } from "./parser";

// ─── Types ─────────────────────────────────────────────────────────────────────

export type BCGCategory = "estrella" | "vaca" | "interrogante" | "perro";

export type AnomalyType =
  | "caida_ingresos"
  | "spike_ingresos"
  | "caida_costos"
  | "spike_costos"
  | "ticket_bajo"
  | "ticket_alto";

export interface MonthlyData {
  mes: string; // "YYYY-MM"
  revenue: number;
  costs: number;
  units: number;
  avgTicket?: number;
}

export interface Anomaly {
  mes: string;
  tipo: AnomalyType;
  descripcion: string;
  valor?: number;
  valorAnterior?: number;
  variacion?: number; // percentage change
}

export interface ChannelBreakdown {
  canal: string;
  total: number;
  percentage: number;
}

export interface PaymentNetRevenue {
  medio: string;
  bruto: number;
  comision: number;
  neto: number;
}

export type FeeConfig = Record<string, number>; // medio → decimal fee, e.g. { tarjeta: 0.03 }

// ─── 1. Net Margin ─────────────────────────────────────────────────────────────

/**
 * Returns the net margin as a percentage (0–100).
 * calculateNetMargin(21_277_550, 15_745_589) → ~26.0
 */
export function calculateNetMargin(revenue: number, totalCosts: number): number {
  if (revenue === 0) return 0;
  return ((revenue - totalCosts) / revenue) * 100;
}

// ─── 2. Breakeven ─────────────────────────────────────────────────────────────

/**
 * Returns the number of units needed to cover fixed costs.
 * Breakeven = fixedCosts / avgContributionMarginPerUnit
 * calculateBreakeven(819_000, 3_000) → 273
 */
export function calculateBreakeven(
  fixedCosts: number,
  avgContributionMargin: number
): number {
  if (avgContributionMargin <= 0) return Infinity;
  return fixedCosts / avgContributionMargin;
}

// ─── 3. Food Cost ──────────────────────────────────────────────────────────────

/**
 * Returns the food cost as a percentage of the sale price (0–100).
 * calculateFoodCost(259, 1_000) → 25.9
 */
export function calculateFoodCost(unitCost: number, salePrice: number): number {
  if (salePrice === 0) return 0;
  return (unitCost / salePrice) * 100;
}

// ─── 4. BCG Classification ────────────────────────────────────────────────────

/**
 * Classifies a menu item using a 2×2 BCG-style matrix:
 *   - estrella    : high units, high margin  (desirable, invest)
 *   - vaca        : high units, low margin   (workhorse, optimise cost)
 *   - interrogante: low units,  high margin  (potential star, promote)
 *   - perro       : low units,  low margin   (consider removing)
 *
 * "high/low" is relative to the portfolio averages passed in.
 */
export function classifyBCG(
  units: number,
  margin: number,
  avgUnits: number,
  avgMargin: number
): BCGCategory {
  const highUnits = units >= avgUnits;
  const highMargin = margin >= avgMargin;

  if (highUnits && highMargin) return "estrella";
  if (highUnits && !highMargin) return "vaca";
  if (!highUnits && highMargin) return "interrogante";
  return "perro";
}

// ─── 5. Anomaly Detection ─────────────────────────────────────────────────────

const REVENUE_DROP_THRESHOLD = 0.2; // 20% month-over-month drop
const REVENUE_SPIKE_THRESHOLD = 0.5; // 50% MoM spike
const COST_SPIKE_THRESHOLD = 0.3; // 30% MoM spike
const COST_DROP_THRESHOLD = 0.3; // 30% MoM drop (unusual, flag it)
const TICKET_LOW_SIGMA = 1.5; // standard deviations below mean
const TICKET_HIGH_SIGMA = 2.0; // standard deviations above mean

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function stddev(values: number[], avg: number): number {
  if (values.length < 2) return 0;
  const variance =
    values.reduce((sum, v) => sum + Math.pow(v - avg, 2), 0) / (values.length - 1);
  return Math.sqrt(variance);
}

/**
 * Scans an array of monthly snapshots and returns every detected anomaly.
 * Checks: MoM revenue swings, MoM cost swings, and ticket outliers.
 */
export function detectAnomalies(monthlyData: MonthlyData[]): Anomaly[] {
  if (monthlyData.length < 2) return [];

  const anomalies: Anomaly[] = [];

  // Compute avg ticket stats for outlier detection
  const tickets = monthlyData
    .map((m) => m.avgTicket ?? (m.units > 0 ? m.revenue / m.units : null))
    .filter((t): t is number => t !== null);
  const ticketMean = mean(tickets);
  const ticketSd = stddev(tickets, ticketMean);

  for (let i = 1; i < monthlyData.length; i++) {
    const prev = monthlyData[i - 1];
    const curr = monthlyData[i];

    // ── Revenue anomalies ──────────────────────────────────────────────────────
    if (prev.revenue > 0) {
      const revChange = (curr.revenue - prev.revenue) / prev.revenue;

      if (revChange <= -REVENUE_DROP_THRESHOLD) {
        anomalies.push({
          mes: curr.mes,
          tipo: "caida_ingresos",
          descripcion: `Los ingresos cayeron ${Math.abs(revChange * 100).toFixed(1)}% respecto al mes anterior.`,
          valor: curr.revenue,
          valorAnterior: prev.revenue,
          variacion: revChange * 100,
        });
      } else if (revChange >= REVENUE_SPIKE_THRESHOLD) {
        anomalies.push({
          mes: curr.mes,
          tipo: "spike_ingresos",
          descripcion: `Los ingresos subieron ${(revChange * 100).toFixed(1)}% respecto al mes anterior.`,
          valor: curr.revenue,
          valorAnterior: prev.revenue,
          variacion: revChange * 100,
        });
      }
    }

    // ── Cost anomalies ─────────────────────────────────────────────────────────
    if (prev.costs > 0) {
      const costChange = (curr.costs - prev.costs) / prev.costs;

      if (costChange >= COST_SPIKE_THRESHOLD) {
        anomalies.push({
          mes: curr.mes,
          tipo: "spike_costos",
          descripcion: `Los costos subieron ${(costChange * 100).toFixed(1)}% respecto al mes anterior.`,
          valor: curr.costs,
          valorAnterior: prev.costs,
          variacion: costChange * 100,
        });
      } else if (costChange <= -COST_DROP_THRESHOLD) {
        anomalies.push({
          mes: curr.mes,
          tipo: "caida_costos",
          descripcion: `Los costos cayeron ${Math.abs(costChange * 100).toFixed(1)}% respecto al mes anterior — verificar registro.`,
          valor: curr.costs,
          valorAnterior: prev.costs,
          variacion: costChange * 100,
        });
      }
    }

    // ── Ticket anomalies ───────────────────────────────────────────────────────
    if (ticketSd > 0) {
      const ticket =
        curr.avgTicket ?? (curr.units > 0 ? curr.revenue / curr.units : null);
      if (ticket !== null) {
        const z = (ticket - ticketMean) / ticketSd;
        if (z < -TICKET_LOW_SIGMA) {
          anomalies.push({
            mes: curr.mes,
            tipo: "ticket_bajo",
            descripcion: `Ticket promedio inusualmente bajo ($${ticket.toFixed(0)}).`,
            valor: ticket,
            variacion: z,
          });
        } else if (z > TICKET_HIGH_SIGMA) {
          anomalies.push({
            mes: curr.mes,
            tipo: "ticket_alto",
            descripcion: `Ticket promedio inusualmente alto ($${ticket.toFixed(0)}).`,
            valor: ticket,
            variacion: z,
          });
        }
      }
    }
  }

  return anomalies;
}

// ─── 6. Average Ticket ────────────────────────────────────────────────────────

/**
 * Returns the average revenue per transaction (sale row).
 * Each row represents one line item; we group by a composite key
 * of fecha+cliente to approximate "transactions" when there's no
 * explicit transaction ID. Falls back to row-level average when
 * cliente is missing or blank.
 */
export function calculateAverageTicket(salesData: SalesRow[]): number {
  if (salesData.length === 0) return 0;

  // If every row has a blank cliente, treat each row as its own transaction
  const hasCliente = salesData.some((r) => r.cliente && r.cliente.trim() !== "");

  if (!hasCliente) {
    const total = salesData.reduce(
      (sum, r) => sum + r.cantidad * r.precio_unitario,
      0
    );
    return total / salesData.length;
  }

  // Group by fecha+cliente → transaction-level totals
  const txMap = new Map<string, number>();
  for (const row of salesData) {
    const key = `${row.fecha}||${row.cliente}`;
    const lineTotal = row.cantidad * row.precio_unitario;
    txMap.set(key, (txMap.get(key) ?? 0) + lineTotal);
  }

  const txTotals = Array.from(txMap.values());
  return mean(txTotals);
}

// ─── 7. Channel Breakdown ─────────────────────────────────────────────────────

/**
 * Returns revenue totals and percentages grouped by canal.
 * Sorted descending by total revenue.
 */
export function calculateChannelBreakdown(
  salesData: SalesRow[]
): ChannelBreakdown[] {
  if (salesData.length === 0) return [];

  const channelMap = new Map<string, number>();
  let grandTotal = 0;

  for (const row of salesData) {
    const canal = row.canal?.trim() || "Sin canal";
    const lineTotal = row.cantidad * row.precio_unitario;
    channelMap.set(canal, (channelMap.get(canal) ?? 0) + lineTotal);
    grandTotal += lineTotal;
  }

  if (grandTotal === 0) return [];

  return Array.from(channelMap.entries())
    .map(([canal, total]) => ({
      canal,
      total,
      percentage: (total / grandTotal) * 100,
    }))
    .sort((a, b) => b.total - a.total);
}

// ─── 8. Payment Net Revenue ───────────────────────────────────────────────────

/**
 * Calculates gross revenue, commission charged, and net revenue per
 * payment method, using the fee rates in feeConfig.
 *
 * feeConfig example: { tarjeta: 0.03, mercadopago: 0.055, efectivo: 0 }
 * Any medio not in feeConfig is assumed 0% fee.
 */
export function calculatePaymentNetRevenue(
  salesData: SalesRow[],
  feeConfig: FeeConfig
): PaymentNetRevenue[] {
  if (salesData.length === 0) return [];

  const medioMap = new Map<string, number>();

  for (const row of salesData) {
    const medio = row.medio_de_pago?.trim() || "Sin medio";
    const lineTotal = row.cantidad * row.precio_unitario;
    medioMap.set(medio, (medioMap.get(medio) ?? 0) + lineTotal);
  }

  return Array.from(medioMap.entries())
    .map(([medio, bruto]) => {
      const feeRate = feeConfig[medio] ?? feeConfig[medio.toLowerCase()] ?? 0;
      const comision = bruto * feeRate;
      return { medio, bruto, comision, neto: bruto - comision };
    })
    .sort((a, b) => b.bruto - a.bruto);
}
