"use client";

import { useEffect, useMemo, useState } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { BadgeDollarSign } from "lucide-react";
import { useData } from "@/context/DataContext";
import EmptyState from "@/components/EmptyState";
import { RentabilidadSkeleton } from "@/components/Skeleton";
import type { ProcessedMonth } from "@/context/DataContext";
import { cn } from "@/lib/utils";

// ─── Constants ─────────────────────────────────────────────────────────────────

const FEE_STORAGE_KEY = "hakora:fee-config";

const DEFAULT_FEE_RATES: Record<string, number> = {
  mercadopago: 6.8,
  "mercado pago": 6.8,
  tarjeta: 3.2,
  "tarjeta crédito": 3.2,
  "tarjeta de crédito": 3.2,
  crédito: 3.2,
  débito: 0.8,
  "tarjeta débito": 0.8,
  "tarjeta de débito": 0.8,
  transferencia: 0,
  efectivo: 0,
};

const CAPEX_KEYWORDS = [
  "capex",
  "inversión",
  "inversion",
  "equipamiento",
  "remodelación",
  "remodelacion",
  "mejora",
  "activo",
  "maquinaria",
];

// Canal normalisation → 4 buckets
const CHANNEL_BUCKETS: { key: string; patterns: string[] }[] = [
  { key: "WhatsApp", patterns: ["whatsapp", "wsp", "ws", "whats"] },
  { key: "Instagram", patterns: ["instagram", "insta", "ig"] },
  { key: "Web", patterns: ["web", "online", "delivery", "mercadolibre", "mercado libre", "pedidosya", "rappi"] },
];

const CHANNEL_COLORS: Record<string, string> = {
  WhatsApp: "#C4401C",
  Instagram: "#9B6B1A",
  Web: "#4A7C3F",
  Otros: "#DDD6CC",
};

// ─── Formatters ───────────────────────────────────────────────────────────────

function fullCurrency(n: number): string {
  return "$\u202F" + Math.round(n).toLocaleString("es-AR");
}

function shortCurrency(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `$${Math.round(n / 1_000)}K`;
  return `$${Math.round(n)}`;
}

function pct(n: number, d = 1): string {
  return n.toFixed(d) + "\u202F%";
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function normalizeChannel(canal: string): string {
  const lower = canal.toLowerCase();
  for (const { key, patterns } of CHANNEL_BUCKETS) {
    if (patterns.some((p) => lower.includes(p))) return key;
  }
  return "Otros";
}

function isCapex(categoria: string): boolean {
  const lower = categoria.toLowerCase();
  return CAPEX_KEYWORDS.some((k) => lower.includes(k));
}

function readFeeConfig(): Record<string, number> {
  try {
    const raw = localStorage.getItem(FEE_STORAGE_KEY);
    if (raw) return { ...DEFAULT_FEE_RATES, ...JSON.parse(raw) };
  } catch {}
  return DEFAULT_FEE_RATES;
}

// ─── Section wrapper ──────────────────────────────────────────────────────────

function Section({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white border border-[#DDD6CC] rounded-xl overflow-hidden">
      <div className="px-6 py-4 border-b border-[#DDD6CC]">
        <h2 className="text-sm font-semibold text-[#1A1A1A] uppercase tracking-widest">
          {title}
        </h2>
        {subtitle && (
          <p className="text-xs text-[#8A8178] mt-0.5">{subtitle}</p>
        )}
      </div>
      <div className="px-6 py-5">{children}</div>
    </div>
  );
}

// ─── 1. Trend chart ───────────────────────────────────────────────────────────

function TrendTooltip({ active, payload, label }: {
  active?: boolean;
  payload?: { name: string; value: number; color: string }[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-[#DDD6CC] rounded-lg px-3.5 py-2.5 shadow-lg text-xs">
      <p className="font-semibold text-[#1A1A1A] mb-1.5">{label}</p>
      {payload.map((entry) => (
        <p key={entry.name} className="flex items-center gap-2 py-0.5">
          <span
            className="inline-block w-2.5 h-2.5 rounded-full"
            style={{ backgroundColor: entry.color }}
          />
          <span className="text-[#8A8178]">{entry.name}:</span>
          <span className="font-semibold" style={{ color: entry.color }}>
            {fullCurrency(entry.value)}
          </span>
        </p>
      ))}
    </div>
  );
}

function TrendChart({ months }: { months: ProcessedMonth[] }) {
  const data = useMemo(() => {
    return months.slice(-6).map((m) => ({
      mes: m.mesLabel
        .split(" ")[0]
        .slice(0, 3)
        .replace(/^./, (c) => c.toUpperCase()),
      Ingresos: m.totalRevenue,
      Egresos: m.totalCosts,
    }));
  }, [months]);

  if (data.length === 0) {
    return (
      <p className="text-sm text-[#8A8178] py-4 text-center">
        No hay suficientes meses para graficar.
      </p>
    );
  }

  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 16, left: 8, bottom: 0 }}>
          <CartesianGrid stroke="#EDE6DA" strokeDasharray="4 2" vertical={false} />
          <XAxis
            dataKey="mes"
            tick={{ fontSize: 11, fill: "#8A8178" }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tickFormatter={shortCurrency}
            tick={{ fontSize: 11, fill: "#8A8178" }}
            axisLine={false}
            tickLine={false}
            width={64}
          />
          <Tooltip content={<TrendTooltip />} />
          <Line
            type="monotone"
            dataKey="Ingresos"
            stroke="#C4401C"
            strokeWidth={2.5}
            dot={{ fill: "#C4401C", r: 4, strokeWidth: 0 }}
            activeDot={{ r: 5 }}
          />
          <Line
            type="monotone"
            dataKey="Egresos"
            stroke="#8A8178"
            strokeWidth={2}
            strokeDasharray="6 3"
            dot={{ fill: "#8A8178", r: 3.5, strokeWidth: 0 }}
            activeDot={{ r: 5 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

// ─── 2. Channel pie ───────────────────────────────────────────────────────────

interface PieSlice {
  canal: string;
  total: number;
  percentage: number;
}

function PieTooltip({ active, payload }: {
  active?: boolean;
  payload?: { name: string; value: number; payload: PieSlice }[];
}) {
  if (!active || !payload?.length) return null;
  const entry = payload[0];
  return (
    <div className="bg-white border border-[#DDD6CC] rounded-lg px-3.5 py-2.5 shadow-lg text-xs">
      <p className="font-semibold text-[#1A1A1A] mb-1">{entry.name}</p>
      <p className="text-[#8A8178]">{fullCurrency(entry.value)}</p>
      <p className="text-[#8A8178]">{pct(entry.payload.percentage)}</p>
    </div>
  );
}

function ChannelPie({ month }: { month: ProcessedMonth }) {
  const pieData: PieSlice[] = useMemo(() => {
    const buckets = new Map<string, number>();
    for (const row of month.channelBreakdown) {
      const key = normalizeChannel(row.canal);
      buckets.set(key, (buckets.get(key) ?? 0) + row.total);
    }
    const grandTotal = Array.from(buckets.values()).reduce((a, b) => a + b, 0);
    return Array.from(buckets.entries())
      .map(([canal, total]) => ({
        canal,
        total,
        percentage: grandTotal > 0 ? (total / grandTotal) * 100 : 0,
      }))
      .sort((a, b) => b.total - a.total);
  }, [month]);

  if (pieData.length === 0) {
    return (
      <p className="text-sm text-[#8A8178] py-4 text-center">
        Sin datos de canal.
      </p>
    );
  }

  return (
    <div className="flex flex-col items-center gap-5">
      <div className="h-56 w-full max-w-xs mx-auto">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={pieData}
              cx="50%"
              cy="50%"
              outerRadius={90}
              innerRadius={44}
              dataKey="total"
              nameKey="canal"
              paddingAngle={2}
              strokeWidth={0}
            >
              {pieData.map((slice) => (
                <Cell
                  key={slice.canal}
                  fill={CHANNEL_COLORS[slice.canal] ?? "#DDD6CC"}
                />
              ))}
            </Pie>
            <Tooltip content={<PieTooltip />} />
          </PieChart>
        </ResponsiveContainer>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap justify-center gap-x-5 gap-y-2">
        {pieData.map((slice) => (
          <div key={slice.canal} className="flex items-center gap-1.5 text-xs">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: CHANNEL_COLORS[slice.canal] ?? "#DDD6CC" }}
            />
            <span className="text-[#1A1A1A] font-medium">{slice.canal}</span>
            <span className="text-[#8A8178]">
              {pct(slice.percentage, 0)} · {fullCurrency(slice.total)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── 3. Payments table ────────────────────────────────────────────────────────

function PaymentsTable({
  month,
  feeConfig,
}: {
  month: ProcessedMonth;
  feeConfig: Record<string, number>;
}) {
  const rows = useMemo(() => {
    return month.paymentNetRevenue.map((row) => {
      const medioLower = row.medio.toLowerCase();
      const rate =
        feeConfig[medioLower] ??
        feeConfig[row.medio] ??
        Object.entries(feeConfig).find(([k]) =>
          medioLower.includes(k)
        )?.[1] ??
        0;
      const comisionAmt = row.bruto * (rate / 100);
      return {
        medio: row.medio,
        bruto: row.bruto,
        ratePct: rate,
        comisionAmt,
        neto: row.bruto - comisionAmt,
      };
    });
  }, [month, feeConfig]);

  const totals = useMemo(
    () =>
      rows.reduce(
        (acc, r) => ({
          bruto: acc.bruto + r.bruto,
          comision: acc.comision + r.comisionAmt,
          neto: acc.neto + r.neto,
        }),
        { bruto: 0, comision: 0, neto: 0 }
      ),
    [rows]
  );

  if (rows.length === 0) {
    return (
      <p className="text-sm text-[#8A8178] py-4 text-center">
        Sin datos de medios de pago.
      </p>
    );
  }

  const thClass =
    "text-left text-[10px] font-semibold uppercase tracking-widest text-[#8A8178] px-4 py-2.5";
  const tdClass = "px-4 py-3 text-sm text-[#1A1A1A] tabular-nums";

  return (
    <div className="-mx-6 overflow-x-auto">
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-[#DDD6CC] bg-[#F5F0E8]/60">
            <th className={thClass}>Medio de Pago</th>
            <th className={cn(thClass, "text-right")}>Monto Bruto</th>
            <th className={cn(thClass, "text-right")}>Comisión %</th>
            <th className={cn(thClass, "text-right")}>Comisión $</th>
            <th className={cn(thClass, "text-right")}>Neto Real</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.medio}
              className="border-b border-[#DDD6CC] hover:bg-[#F5F0E8]/40 transition-colors"
            >
              <td className={cn(tdClass, "font-medium capitalize")}>
                {row.medio}
              </td>
              <td className={cn(tdClass, "text-right")}>{fullCurrency(row.bruto)}</td>
              <td className={cn(tdClass, "text-right")}>
                {row.ratePct === 0 ? (
                  <span className="text-[#8A8178]">—</span>
                ) : (
                  pct(row.ratePct)
                )}
              </td>
              <td className={cn(tdClass, "text-right text-[#B83232]")}>
                {row.comisionAmt === 0 ? (
                  <span className="text-[#8A8178]">—</span>
                ) : (
                  <span>− {fullCurrency(row.comisionAmt)}</span>
                )}
              </td>
              <td className={cn(tdClass, "text-right font-semibold text-[#4A7C3F]")}>
                {fullCurrency(row.neto)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="bg-[#1A1A1A]">
            <td className="px-4 py-3 text-sm font-bold text-white">Total</td>
            <td className="px-4 py-3 text-sm font-bold text-white text-right tabular-nums">
              {fullCurrency(totals.bruto)}
            </td>
            <td className="px-4 py-3" />
            <td className="px-4 py-3 text-sm font-bold text-[#C4401C] text-right tabular-nums">
              {totals.comision > 0 ? `− ${fullCurrency(totals.comision)}` : "—"}
            </td>
            <td className="px-4 py-3 text-sm font-bold text-[#4A7C3F] text-right tabular-nums">
              {fullCurrency(totals.neto)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

// ─── 4. Costs by category ─────────────────────────────────────────────────────

interface CostBar {
  categoria: string;
  monto: number;
  pctOfTotal: number;
  capex: boolean;
}

function CostsByCategory({ month }: { month: ProcessedMonth }) {
  const bars: CostBar[] = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of month.costRows) {
      const cat = row.categoria?.trim() || "Sin categoría";
      map.set(cat, (map.get(cat) ?? 0) + row.monto);
    }
    const total = Array.from(map.values()).reduce((a, b) => a + b, 0);
    return Array.from(map.entries())
      .map(([categoria, monto]) => ({
        categoria,
        monto,
        pctOfTotal: total > 0 ? (monto / total) * 100 : 0,
        capex: isCapex(categoria),
      }))
      .sort((a, b) => b.monto - a.monto);
  }, [month]);

  if (bars.length === 0) {
    return (
      <p className="text-sm text-[#8A8178] py-4 text-center">
        Sin datos de gastos.
      </p>
    );
  }

  const maxMonto = bars[0].monto;

  return (
    <div className="flex flex-col gap-3.5">
      {bars.map((bar) => (
        <div key={bar.categoria} className="flex items-center gap-4 group">
          {/* Label */}
          <div className="w-44 shrink-0 flex items-center gap-2 min-w-0">
            <span
              className="text-sm text-[#1A1A1A] truncate font-medium capitalize"
              title={bar.categoria}
            >
              {bar.categoria}
            </span>
            {bar.capex && (
              <span className="shrink-0 inline-flex items-center gap-0.5 bg-[#9B6B1A]/15 text-[#9B6B1A] text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full">
                <BadgeDollarSign className="w-2.5 h-2.5" />
                inversión
              </span>
            )}
          </div>

          {/* Bar track */}
          <div className="flex-1 h-6 bg-[#EDE6DA] rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${maxMonto > 0 ? (bar.monto / maxMonto) * 100 : 0}%`,
                backgroundColor: bar.capex ? "#9B6B1A" : "#C4401C",
              }}
            />
          </div>

          {/* Value */}
          <div className="w-40 shrink-0 text-right">
            <span className="text-sm font-semibold text-[#1A1A1A] tabular-nums">
              {fullCurrency(bar.monto)}
            </span>
            <span className="text-xs text-[#8A8178] ml-2 tabular-nums">
              {pct(bar.pctOfTotal)}
            </span>
          </div>
        </div>
      ))}

      {/* Legend */}
      <div className="flex gap-5 pt-2 border-t border-[#DDD6CC] mt-1">
        <div className="flex items-center gap-1.5 text-xs text-[#8A8178]">
          <span className="w-3 h-3 rounded-sm bg-[#C4401C]" />
          Costo operativo
        </div>
        <div className="flex items-center gap-1.5 text-xs text-[#8A8178]">
          <span className="w-3 h-3 rounded-sm bg-[#9B6B1A]" />
          Inversión / CAPEX
        </div>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function RentabilidadPage() {
  const { months, selectedMonth, isProcessing } = useData();
  const [feeConfig, setFeeConfig] = useState<Record<string, number>>(DEFAULT_FEE_RATES);

  useEffect(() => {
    setFeeConfig(readFeeConfig());
  }, []);

  if (isProcessing) return <RentabilidadSkeleton />;
  if (!selectedMonth) return <EmptyState />;

  return (
    <div className="flex flex-col gap-6 max-w-5xl mx-auto">
      {/* Heading */}
      <div>
        <h1 className="text-2xl font-semibold text-[#1A1A1A] tracking-tight capitalize">
          Rentabilidad
        </h1>
        <p className="text-xs text-[#8A8178] mt-0.5 uppercase tracking-widest">
          Análisis financiero del período ·{" "}
          <span className="capitalize">{selectedMonth.mesLabel}</span>
        </p>
      </div>

      {/* 1. Trend */}
      <Section
        title="Tendencia de ingresos y egresos"
        subtitle="Últimos 6 meses · Ingresos vs Egresos"
      >
        <TrendChart months={months} />
        {/* Inline legend */}
        <div className="flex gap-6 mt-4">
          <div className="flex items-center gap-2 text-xs text-[#8A8178]">
            <span className="w-5 h-0.5 bg-[#C4401C] rounded" />
            Ingresos
          </div>
          <div className="flex items-center gap-2 text-xs text-[#8A8178]">
            <svg width="20" height="4">
              <line
                x1="0" y1="2" x2="20" y2="2"
                stroke="#8A8178"
                strokeWidth="2"
                strokeDasharray="5 2"
              />
            </svg>
            Egresos
          </div>
        </div>
      </Section>

      {/* 2 + 3 side by side on large screens */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Section
          title="Ventas por canal"
          subtitle="Distribución del período seleccionado"
        >
          <ChannelPie month={selectedMonth} />
        </Section>

        <Section
          title="Medios de pago"
          subtitle="Bruto · Comisión · Neto Real"
        >
          <PaymentsTable month={selectedMonth} feeConfig={feeConfig} />
        </Section>
      </div>

      {/* 4. Costs */}
      <Section
        title="Gastos por categoría"
        subtitle="Proporcional al total de costos del período"
      >
        <CostsByCategory month={selectedMonth} />
      </Section>
    </div>
  );
}
