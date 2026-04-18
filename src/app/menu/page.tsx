"use client";

import { useMemo, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Cell,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { Search, ChevronUp, ChevronDown, ChevronsUpDown } from "lucide-react";
import { useData } from "@/context/DataContext";
import EmptyState from "@/components/EmptyState";
import { MenuSkeleton } from "@/components/Skeleton";
import { classifyBCG, calculateFoodCost } from "@/lib/calculations";
import type { BCGCategory } from "@/lib/calculations";
import { cn } from "@/lib/utils";

// ─── Constants ─────────────────────────────────────────────────────────────────

const FOOD_COST_THRESHOLD = 35; // %

// ─── BCG badge config ─────────────────────────────────────────────────────────

const BCG_STYLE: Record<BCGCategory, { bg: string; text: string; label: string }> = {
  estrella:    { bg: "#FBF0E0", text: "#7A500A", label: "⭐ Estrella" },
  vaca:        { bg: "#E8F0FB", text: "#1A4A80", label: "🐄 Vaca" },
  interrogante:{ bg: "#F0EDE8", text: "#5A4A3A", label: "❓ Interrogante" },
  perro:       { bg: "#FDF0EE", text: "#7A2010", label: "🐕 Perro" },
};

// ─── Types ─────────────────────────────────────────────────────────────────────

type SortKey = "marginPct" | "units" | "avgPrecio";
type SortDir = "asc" | "desc";

interface ProductRow {
  producto: string;
  units: number;
  unitCost: number;
  avgPrecio: number;
  marginPct: number;
  foodCostPct: number;
  bcg: BCGCategory;
}

// ─── Formatters ───────────────────────────────────────────────────────────────

function currency(n: number) {
  return "$\u202F" + Math.round(n).toLocaleString("es-AR");
}

function pct(n: number, d = 1) {
  return n.toFixed(d) + "\u202F%";
}

// ─── BCG badge ─────────────────────────────────────────────────────────────────

function BcgBadge({ cat }: { cat: BCGCategory }) {
  const s = BCG_STYLE[cat];
  return (
    <span
      className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap"
      style={{ backgroundColor: s.bg, color: s.text }}
    >
      {s.label}
    </span>
  );
}

// ─── Sortable column header ───────────────────────────────────────────────────

function SortableHeader({
  label,
  col,
  current,
  dir,
  onSort,
}: {
  label: string;
  col: SortKey;
  current: SortKey;
  dir: SortDir;
  onSort: (col: SortKey) => void;
}) {
  const active = current === col;
  const Icon = active ? (dir === "desc" ? ChevronDown : ChevronUp) : ChevronsUpDown;
  return (
    <button
      onClick={() => onSort(col)}
      className={cn(
        "flex items-center gap-1 text-left text-[10px] font-semibold uppercase tracking-widest transition-colors",
        active ? "text-[#C4401C]" : "text-[#8A8178] hover:text-[#1A1A1A]"
      )}
    >
      {label}
      <Icon className="w-3 h-3" />
    </button>
  );
}

// ─── Food cost bar chart tooltip ──────────────────────────────────────────────

function FoodCostTooltip({ active, payload }: {
  active?: boolean;
  payload?: { payload?: ProductRow }[];
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  if (!row) return null;
  return (
    <div className="bg-white border border-[#DDD6CC] rounded-lg px-3.5 py-2.5 shadow-lg text-xs">
      <p className="font-semibold text-[#1A1A1A] mb-1">{row.producto}</p>
      <p className="text-[#8A8178]">
        Precio de venta:{" "}
        <span className="font-medium text-[#1A1A1A]">{currency(row.avgPrecio)}</span>
      </p>
      <p className="text-[#8A8178]">
        Costo unitario est.:{" "}
        <span className="font-medium text-[#1A1A1A]">{currency(row.unitCost)}</span>
      </p>
      <p
        className="font-semibold mt-1"
        style={{ color: row.foodCostPct >= FOOD_COST_THRESHOLD ? "#B83232" : "#4A7C3F" }}
      >
        Food cost: {pct(row.foodCostPct)}
      </p>
    </div>
  );
}

// ─── Custom bar label (used via LabelList content prop) ───────────────────────

function FoodCostLabel(props: { x?: unknown; y?: unknown; width?: unknown; height?: unknown; value?: unknown }) {
  const x = Number(props.x ?? 0);
  const y = Number(props.y ?? 0);
  const width = Number(props.width ?? 0);
  const height = Number(props.height ?? 0);
  const value: number = Number(props.value ?? 0);
  const isShort = value < 15;
  return (
    <text
      x={isShort ? x + width + 5 : x + width - 6}
      y={y + height / 2 + 4}
      fontSize={11}
      fontWeight={600}
      fill={isShort ? "#8A8178" : "white"}
      textAnchor={isShort ? "start" : "end"}
    >
      {value.toFixed(1)}%
    </text>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function MenuPage() {
  const { selectedMonth, isProcessing } = useData();

  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("marginPct");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  // ── Aggregate products from salesRows ──────────────────────────────────────
  const allProducts = useMemo<ProductRow[]>(() => {
    if (!selectedMonth) return [];

    const { salesRows, totalCosts, totalUnits } = selectedMonth;
    const avgCostPerUnit = totalUnits > 0 ? totalCosts / totalUnits : 0;

    // Aggregate by producto
    const map = new Map<
      string,
      { units: number; priceSum: number; count: number }
    >();
    for (const row of salesRows) {
      const e = map.get(row.producto) ?? { units: 0, priceSum: 0, count: 0 };
      map.set(row.producto, {
        units: e.units + row.cantidad,
        priceSum: e.priceSum + row.precio_unitario,
        count: e.count + 1,
      });
    }

    // First pass: compute raw metrics
    const rawRows = Array.from(map.entries()).map(
      ([producto, { units, priceSum, count }]) => {
        const avgPrecio = count > 0 ? priceSum / count : 0;
        const unitCost = avgCostPerUnit;
        const marginPct =
          avgPrecio > 0
            ? Math.max(0, ((avgPrecio - unitCost) / avgPrecio) * 100)
            : 0;
        const foodCostPct = calculateFoodCost(unitCost, avgPrecio);
        return { producto, units, unitCost, avgPrecio, marginPct, foodCostPct };
      }
    );

    // Second pass: compute portfolio averages for BCG
    const avgUnits =
      rawRows.length > 0
        ? rawRows.reduce((s, r) => s + r.units, 0) / rawRows.length
        : 0;
    const avgMargin =
      rawRows.length > 0
        ? rawRows.reduce((s, r) => s + r.marginPct, 0) / rawRows.length
        : 0;

    return rawRows.map((r) => ({
      ...r,
      bcg: classifyBCG(r.units, r.marginPct, avgUnits, avgMargin),
    }));
  }, [selectedMonth]);

  // ── Handle sort toggle ─────────────────────────────────────────────────────
  function handleSort(col: SortKey) {
    if (col === sortKey) {
      setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSortKey(col);
      setSortDir("desc");
    }
  }

  // ── Filtered + sorted table rows ───────────────────────────────────────────
  const tableRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = q
      ? allProducts.filter((p) => p.producto.toLowerCase().includes(q))
      : allProducts;

    return [...filtered].sort((a, b) => {
      const mult = sortDir === "desc" ? -1 : 1;
      return (a[sortKey] - b[sortKey]) * mult;
    });
  }, [allProducts, search, sortKey, sortDir]);

  // ── Food cost chart data (desc by foodCostPct) ─────────────────────────────
  const foodCostData = useMemo(
    () => [...allProducts].sort((a, b) => b.foodCostPct - a.foodCostPct),
    [allProducts]
  );

  const chartDomain = useMemo(() => {
    const max = foodCostData[0]?.foodCostPct ?? 0;
    return [0, Math.max(max * 1.18, 55)];
  }, [foodCostData]);

  // Y-axis label width — proportional to longest product name
  const yAxisWidth = useMemo(
    () =>
      Math.min(
        Math.max(...foodCostData.map((r) => r.producto.length)) * 6.5 + 8,
        200
      ),
    [foodCostData]
  );

  const chartHeight = Math.max(foodCostData.length * 40 + 40, 200);

  // BCG summary counts
  const bcgCounts = useMemo(() => {
    const counts: Record<BCGCategory, number> = {
      estrella: 0, vaca: 0, interrogante: 0, perro: 0,
    };
    for (const p of allProducts) counts[p.bcg]++;
    return counts;
  }, [allProducts]);

  if (isProcessing) return <MenuSkeleton />;
  if (!selectedMonth) return <EmptyState />;

  return (
    <div className="flex flex-col gap-6 max-w-5xl mx-auto">
      {/* Heading */}
      <div>
        <h1 className="text-2xl font-semibold text-[#1A1A1A] tracking-tight">
          Ingeniería de Menú
        </h1>
        <p className="text-xs text-[#8A8178] mt-0.5 uppercase tracking-widest">
          Análisis de productos · BCG · Food cost ·{" "}
          <span className="capitalize">{selectedMonth.mesLabel}</span>
        </p>
      </div>

      {/* BCG summary pills */}
      <div className="flex flex-wrap gap-2">
        {(Object.entries(BCG_STYLE) as [BCGCategory, typeof BCG_STYLE[BCGCategory]][]).map(
          ([cat, s]) => (
            <span
              key={cat}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold"
              style={{ backgroundColor: s.bg, color: s.text }}
            >
              {s.label}
              <span
                className="inline-flex items-center justify-center w-4 h-4 rounded-full text-[10px] font-bold"
                style={{ backgroundColor: s.text + "22" }}
              >
                {bcgCounts[cat]}
              </span>
            </span>
          )
        )}
      </div>

      {/* ── Section 1: Product table ── */}
      <div className="bg-white border border-[#DDD6CC] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#DDD6CC] flex flex-col sm:flex-row sm:items-center gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#1A1A1A] uppercase tracking-widest">
              Tabla de Productos
            </h2>
            <p className="text-xs text-[#8A8178] mt-0.5">
              {allProducts.length} productos · costo estimado por unidad promedio del período
            </p>
          </div>

          <div className="sm:ml-auto flex items-center gap-3 flex-wrap">
            {/* Search */}
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#8A8178] pointer-events-none" />
              <input
                type="text"
                placeholder="Buscar producto…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-sm border border-[#DDD6CC] rounded-lg bg-white text-[#1A1A1A] placeholder-[#8A8178] focus:outline-none focus:border-[#C4401C] w-48"
              />
            </div>

            {/* Sort dropdown */}
            <select
              value={sortKey}
              onChange={(e) => {
                setSortKey(e.target.value as SortKey);
                setSortDir("desc");
              }}
              className="text-sm border border-[#DDD6CC] rounded-lg px-3 py-1.5 bg-white text-[#1A1A1A] focus:outline-none focus:border-[#C4401C] cursor-pointer"
            >
              <option value="marginPct">Ordenar: Margen %</option>
              <option value="units">Ordenar: Unidades vendidas</option>
              <option value="avgPrecio">Ordenar: Precio de venta</option>
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-[#DDD6CC] bg-[#F5F0E8]/60">
                <th className="text-left px-5 py-2.5 text-[10px] font-semibold uppercase tracking-widest text-[#8A8178]">
                  Producto
                </th>
                <th className="px-5 py-2.5 text-right">
                  <SortableHeader
                    label="Unidades"
                    col="units"
                    current={sortKey}
                    dir={sortDir}
                    onSort={handleSort}
                  />
                </th>
                <th className="px-5 py-2.5 text-right text-[10px] font-semibold uppercase tracking-widest text-[#8A8178]">
                  Costo Unit.
                </th>
                <th className="px-5 py-2.5 text-right">
                  <SortableHeader
                    label="Precio Venta"
                    col="avgPrecio"
                    current={sortKey}
                    dir={sortDir}
                    onSort={handleSort}
                  />
                </th>
                <th className="px-5 py-2.5 text-right">
                  <SortableHeader
                    label="Margen %"
                    col="marginPct"
                    current={sortKey}
                    dir={sortDir}
                    onSort={handleSort}
                  />
                </th>
                <th className="px-5 py-2.5 text-left text-[10px] font-semibold uppercase tracking-widest text-[#8A8178]">
                  BCG
                </th>
              </tr>
            </thead>
            <tbody>
              {tableRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-8 text-center text-sm text-[#8A8178]"
                  >
                    {search ? `Sin resultados para "${search}"` : "Sin productos."}
                  </td>
                </tr>
              ) : (
                tableRows.map((row) => (
                  <tr
                    key={row.producto}
                    className="border-b border-[#DDD6CC] last:border-0 hover:bg-[#F5F0E8]/40 transition-colors"
                  >
                    <td className="px-5 py-3 text-sm font-medium text-[#1A1A1A] max-w-[220px]">
                      <span className="block truncate" title={row.producto}>
                        {row.producto}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-sm text-right tabular-nums text-[#1A1A1A]">
                      {row.units.toLocaleString("es-AR")}
                    </td>
                    <td className="px-5 py-3 text-sm text-right tabular-nums text-[#8A8178]">
                      {currency(row.unitCost)}
                    </td>
                    <td className="px-5 py-3 text-sm text-right tabular-nums text-[#1A1A1A] font-medium">
                      {currency(row.avgPrecio)}
                    </td>
                    <td className="px-5 py-3 text-sm text-right tabular-nums font-semibold">
                      <span
                        className={
                          row.marginPct >= 60
                            ? "text-[#4A7C3F]"
                            : row.marginPct >= 30
                            ? "text-[#1A1A1A]"
                            : "text-[#B83232]"
                        }
                      >
                        {pct(row.marginPct)}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <BcgBadge cat={row.bcg} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Section 2: Food cost chart ── */}
      <div className="bg-white border border-[#DDD6CC] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#DDD6CC]">
          <h2 className="text-sm font-semibold text-[#1A1A1A] uppercase tracking-widest">
            Food Cost por Producto
          </h2>
          <p className="text-xs text-[#8A8178] mt-0.5">
            Costo unitario estimado como % del precio de venta · límite recomendado 35%
          </p>
        </div>

        <div className="px-6 py-5">
          {foodCostData.length === 0 ? (
            <p className="text-sm text-[#8A8178] py-4 text-center">
              Sin datos de productos.
            </p>
          ) : (
            <>
              {/* Color legend */}
              <div className="flex gap-5 mb-4">
                <div className="flex items-center gap-1.5 text-xs text-[#8A8178]">
                  <span className="w-3 h-3 rounded-sm bg-[#4A7C3F]" />
                  Dentro del límite (&lt;35%)
                </div>
                <div className="flex items-center gap-1.5 text-xs text-[#8A8178]">
                  <span className="w-3 h-3 rounded-sm bg-[#B83232]" />
                  Por encima del límite (≥35%)
                </div>
              </div>

              <div style={{ height: chartHeight }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={foodCostData}
                    layout="vertical"
                    margin={{ top: 4, right: 56, left: 0, bottom: 4 }}
                    barCategoryGap="22%"
                  >
                    <XAxis
                      type="number"
                      domain={chartDomain}
                      tickFormatter={(v) => `${v}%`}
                      tick={{ fontSize: 11, fill: "#8A8178" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="producto"
                      width={yAxisWidth}
                      tick={{ fontSize: 11, fill: "#1A1A1A" }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: string) =>
                        v.length > 22 ? v.slice(0, 20) + "…" : v
                      }
                    />
                    <Tooltip
                      content={FoodCostTooltip}
                      cursor={{ fill: "#F5F0E8" }}
                    />
                    <ReferenceLine
                      x={FOOD_COST_THRESHOLD}
                      stroke="#C4401C"
                      strokeWidth={1.5}
                      strokeDasharray="5 3"
                      label={{
                        value: "límite recomendado",
                        position: "top",
                        fontSize: 10,
                        fill: "#C4401C",
                        fontWeight: 600,
                      }}
                    />
                    <Bar dataKey="foodCostPct" radius={[0, 3, 3, 0]} isAnimationActive>
                      {foodCostData.map((row) => (
                        <Cell
                          key={row.producto}
                          fill={
                            row.foodCostPct >= FOOD_COST_THRESHOLD
                              ? "#B83232"
                              : "#4A7C3F"
                          }
                        />
                      ))}
                      <LabelList dataKey="foodCostPct" content={FoodCostLabel} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
