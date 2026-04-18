"use client";

import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import { useData, type ProcessedMonth } from "@/context/DataContext";
import EmptyState from "@/components/EmptyState";
import { DashboardSkeleton } from "@/components/Skeleton";
import type { SalesRow, CostRow } from "@/lib/parser";
import { cn } from "@/lib/utils";

// ─── Formatters ───────────────────────────────────────────────────────────────

function currency(n: number): string {
  return "$\u202F" + Math.round(n).toLocaleString("es-AR");
}

function pct(n: number, decimals = 1): string {
  return n.toFixed(decimals) + "\u202F%";
}

// ─── Aggregation helpers ──────────────────────────────────────────────────────

interface ProductSummary {
  producto: string;
  units: number;
  revenue: number;
  marginPct: number; // estimated: (avgPrice - avgCostPerUnit) / avgPrice
}

interface CostSummary {
  categoria: string;
  monto: number;
  pctOfRevenue: number;
}

function getTopProducts(
  salesRows: SalesRow[],
  avgCostPerUnit: number
): ProductSummary[] {
  const map = new Map<
    string,
    { units: number; revenue: number; priceSum: number; count: number }
  >();

  for (const row of salesRows) {
    const e = map.get(row.producto) ?? { units: 0, revenue: 0, priceSum: 0, count: 0 };
    map.set(row.producto, {
      units: e.units + row.cantidad,
      revenue: e.revenue + row.cantidad * row.precio_unitario,
      priceSum: e.priceSum + row.precio_unitario,
      count: e.count + 1,
    });
  }

  return Array.from(map.entries())
    .map(([producto, { units, revenue, priceSum, count }]) => {
      const avgPrice = count > 0 ? priceSum / count : 0;
      const marginPct =
        avgPrice > 0
          ? Math.max(0, ((avgPrice - avgCostPerUnit) / avgPrice) * 100)
          : 0;
      return { producto, units, revenue, marginPct };
    })
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 3);
}

function getTopCosts(costRows: CostRow[], totalRevenue: number): CostSummary[] {
  const map = new Map<string, number>();
  for (const row of costRows) {
    const cat = row.categoria?.trim() || "Sin categoría";
    map.set(cat, (map.get(cat) ?? 0) + row.monto);
  }
  return Array.from(map.entries())
    .map(([categoria, monto]) => ({
      categoria,
      monto,
      pctOfRevenue: totalRevenue > 0 ? (monto / totalRevenue) * 100 : 0,
    }))
    .sort((a, b) => b.monto - a.monto)
    .slice(0, 3);
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function KpiCard({
  label,
  value,
  sub,
  color = "neutral",
}: {
  label: string;
  value: string;
  sub?: string;
  color?: "neutral" | "green" | "red";
}) {
  const valueColor =
    color === "green"
      ? "text-[#4A7C3F]"
      : color === "red"
      ? "text-[#B83232]"
      : "text-[#1A1A1A]";

  const Icon =
    color === "green"
      ? TrendingUp
      : color === "red"
      ? TrendingDown
      : Minus;

  return (
    <div className="bg-white border border-[#DDD6CC] rounded-xl px-5 py-5 flex flex-col gap-1 min-w-0">
      <span className="text-xs font-semibold text-[#8A8178] uppercase tracking-widest truncate">
        {label}
      </span>
      <div className="flex items-end gap-2 mt-1">
        <span className={cn("text-2xl font-bold leading-none truncate", valueColor)}>
          {value}
        </span>
        {color !== "neutral" && (
          <Icon className={cn("w-4 h-4 mb-0.5 shrink-0", valueColor)} />
        )}
      </div>
      {sub && (
        <span className="text-xs text-[#8A8178] mt-0.5 truncate">{sub}</span>
      )}
    </div>
  );
}

function BepThermometer({ month }: { month: ProcessedMonth }) {
  const { totalRevenue, totalCosts, totalUnits, breakeven } = month;

  // BEP expressed in revenue terms: breakeven_units × avgSalePrice
  const avgSalePrice = totalUnits > 0 ? totalRevenue / totalUnits : 0;
  const bepRevenue = breakeven * avgSalePrice;

  const scale = Math.max(totalRevenue, bepRevenue) * 1.18; // 18 % headroom
  const fillPct = scale > 0 ? Math.min((totalRevenue / scale) * 100, 100) : 0;
  const bepPct = scale > 0 ? Math.min((bepRevenue / scale) * 100, 100) : 0;

  const isAboveBep = totalRevenue >= bepRevenue;
  const gap = Math.abs(totalRevenue - bepRevenue);

  return (
    <div className="bg-white border border-[#DDD6CC] rounded-xl px-6 py-5 flex flex-col gap-4">
      <div>
        <h2 className="text-sm font-semibold text-[#1A1A1A] uppercase tracking-widest">
          ¿Cuánto necesitás vender este mes?
        </h2>
        <p className="text-xs text-[#8A8178] mt-0.5">
          Termómetro de Supervivencia — punto de equilibrio operativo
        </p>
      </div>

      {/* Track */}
      <div className="relative">
        <div className="w-full h-5 rounded-full bg-[#EDE6DA] overflow-hidden">
          {/* Filled portion */}
          <div
            className="h-full rounded-full transition-all duration-700"
            style={{
              width: `${fillPct}%`,
              backgroundColor: isAboveBep ? "#4A7C3F" : "#B83232",
            }}
          />
        </div>

        {/* BEP marker line */}
        <div
          className="absolute top-0 h-5 flex flex-col items-center"
          style={{ left: `${bepPct}%`, transform: "translateX(-50%)" }}
        >
          <div className="w-0.5 h-5 bg-[#C4401C]" />
        </div>

        {/* BEP label — floats above the marker */}
        <div
          className="absolute -top-6 flex flex-col items-center"
          style={{ left: `${bepPct}%`, transform: "translateX(-50%)" }}
        >
          <span className="text-[10px] font-semibold text-[#C4401C] whitespace-nowrap bg-white px-1 rounded">
            BEP {currency(bepRevenue)}
          </span>
        </div>
      </div>

      {/* Scale labels */}
      <div className="flex justify-between text-xs text-[#8A8178] -mt-1">
        <span>$0</span>
        <span className="font-medium text-[#1A1A1A]">{currency(totalRevenue)}</span>
      </div>

      {/* Status pill */}
      <div
        className={cn(
          "inline-flex items-center self-start gap-2 px-3 py-1.5 rounded-full text-xs font-semibold",
          isAboveBep
            ? "bg-[#F0F7EE] text-[#4A7C3F]"
            : "bg-[#FDF0EE] text-[#B83232]"
        )}
      >
        <span
          className={cn(
            "w-2 h-2 rounded-full shrink-0",
            isAboveBep ? "bg-[#4A7C3F]" : "bg-[#B83232]"
          )}
        />
        {isAboveBep
          ? `Superaste el BEP — llevás ${currency(gap)} por encima del mínimo`
          : `Faltan ${currency(gap)} para cubrir los costos fijos`}
      </div>
    </div>
  );
}

function TopProductsCard({ month }: { month: ProcessedMonth }) {
  const { salesRows, totalCosts, totalUnits } = month;
  const avgCostPerUnit = totalUnits > 0 ? totalCosts / totalUnits : 0;
  const products = getTopProducts(salesRows, avgCostPerUnit);

  return (
    <div className="bg-white border border-[#DDD6CC] rounded-xl overflow-hidden flex flex-col">
      <div className="px-5 py-4 border-b border-[#DDD6CC]">
        <h2 className="text-sm font-semibold text-[#1A1A1A] uppercase tracking-widest">
          Top 3 productos del mes
        </h2>
        <p className="text-xs text-[#8A8178] mt-0.5">Por ingresos · margen estimado</p>
      </div>

      {products.length === 0 ? (
        <p className="px-5 py-6 text-sm text-[#8A8178]">Sin datos de ventas.</p>
      ) : (
        <ul className="divide-y divide-[#DDD6CC]">
          {products.map((p, i) => (
            <li key={p.producto} className="px-5 py-3.5 flex items-center gap-3">
              <span className="text-lg font-bold text-[#DDD6CC] w-5 shrink-0 tabular-nums">
                {i + 1}
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-[#1A1A1A] truncate">
                  {p.producto}
                </p>
                <p className="text-xs text-[#8A8178] mt-0.5">
                  {p.units.toLocaleString("es-AR")} unid. vendidas
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-sm font-semibold text-[#1A1A1A]">
                  {currency(p.revenue)}
                </p>
                <p
                  className={cn(
                    "text-xs mt-0.5 font-medium",
                    p.marginPct >= 60
                      ? "text-[#4A7C3F]"
                      : p.marginPct >= 30
                      ? "text-[#8A8178]"
                      : "text-[#B83232]"
                  )}
                >
                  {pct(p.marginPct)} margen
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function TopCostsCard({ month }: { month: ProcessedMonth }) {
  const { costRows, totalRevenue } = month;
  const costs = getTopCosts(costRows, totalRevenue);

  return (
    <div className="bg-white border border-[#DDD6CC] rounded-xl overflow-hidden flex flex-col">
      <div className="px-5 py-4 border-b border-[#DDD6CC]">
        <h2 className="text-sm font-semibold text-[#1A1A1A] uppercase tracking-widest">
          Top 3 gastos del mes
        </h2>
        <p className="text-xs text-[#8A8178] mt-0.5">Por categoría · % sobre ventas</p>
      </div>

      {costs.length === 0 ? (
        <p className="px-5 py-6 text-sm text-[#8A8178]">Sin datos de gastos.</p>
      ) : (
        <ul className="divide-y divide-[#DDD6CC]">
          {costs.map((c, i) => (
            <li key={c.categoria} className="px-5 py-3.5 flex items-center gap-3">
              <span className="text-lg font-bold text-[#DDD6CC] w-5 shrink-0 tabular-nums">
                {i + 1}
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-[#1A1A1A] truncate capitalize">
                  {c.categoria}
                </p>
                {/* Inline bar showing proportion */}
                <div className="mt-1 h-1 w-full bg-[#EDE6DA] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#C4401C] rounded-full"
                    style={{ width: `${Math.min(c.pctOfRevenue, 100)}%` }}
                  />
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className="text-sm font-semibold text-[#1A1A1A]">
                  {currency(c.monto)}
                </p>
                <p className="text-xs text-[#8A8178] mt-0.5">
                  {pct(c.pctOfRevenue)} de ventas
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ─── Dashboard ────────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const { selectedMonth, isProcessing } = useData();

  if (isProcessing) return <DashboardSkeleton />;
  if (!selectedMonth) return <EmptyState />;

  const {
    totalRevenue,
    totalCosts,
    netMargin,
    averageTicket,
    mesLabel,
  } = selectedMonth;

  const utilidadNeta = totalRevenue - totalCosts;
  const isProfit = utilidadNeta >= 0;
  const isMarginPos = netMargin >= 0;

  return (
    <div className="flex flex-col gap-6">
      {/* Period label */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-[#1A1A1A] tracking-tight capitalize">
            {mesLabel}
          </h1>
          <p className="text-xs text-[#8A8178] mt-0.5 uppercase tracking-widest">
            Resumen del período
          </p>
        </div>
      </div>

      {/* ── KPI row ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Venta Total"
          value={currency(totalRevenue)}
          sub={`${selectedMonth.totalUnits.toLocaleString("es-AR")} unidades`}
          color="neutral"
        />
        <KpiCard
          label="Utilidad Neta"
          value={currency(utilidadNeta)}
          sub={`Costos totales: ${currency(totalCosts)}`}
          color={isProfit ? "green" : "red"}
        />
        <KpiCard
          label="Margen Neto"
          value={pct(netMargin)}
          sub={isMarginPos ? "Operación rentable" : "Operación en pérdida"}
          color={isMarginPos ? "green" : "red"}
        />
        <KpiCard
          label="Ticket Promedio"
          value={currency(averageTicket)}
          sub="por transacción"
          color="neutral"
        />
      </div>

      {/* ── BEP thermometer ── */}
      <BepThermometer month={selectedMonth} />

      {/* ── Bottom row ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <TopProductsCard month={selectedMonth} />
        <TopCostsCard month={selectedMonth} />
      </div>
    </div>
  );
}
