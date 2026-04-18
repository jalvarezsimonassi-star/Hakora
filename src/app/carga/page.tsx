"use client";

import { useState, useCallback } from "react";
import { FileText, AlertTriangle, CheckCircle2, ChevronRight, Sparkles } from "lucide-react";
import { generateDemoData } from "@/lib/demo-data";
import { cn } from "@/lib/utils";
import DropZone, { type FileState } from "@/components/DropZone";
import { useData, type ProcessedMonth } from "@/context/DataContext";
import type { SalesRow, CostRow } from "@/lib/parser";
import {
  calculateNetMargin,
  calculateBreakeven,
  calculateAverageTicket,
  calculateChannelBreakdown,
  calculatePaymentNetRevenue,
  detectAnomalies,
  type MonthlyData,
  type FeeConfig,
} from "@/lib/calculations";

// ─── Constants ────────────────────────────────────────────────────────────────

// Column hints shown in the dropzone (cosmetic only — parser auto-detects format)
const SALES_COLUMNS = ["hoja: Ventas", "FECHA · PRODUCTO · PRECIO · CANTIDAD", "CANAL DE VENTA · MEDIO DE PAGO · CLIENTE"];
const COSTS_COLUMNS = ["hojas: Enero–Diciembre", "CATEGORÍA · SUBCATEGORÍA · FECHA", "DETALLE · IMPORTE"];

const DEFAULT_FEE_CONFIG: FeeConfig = {
  tarjeta: 0.03,
  "tarjeta de crédito": 0.03,
  "tarjeta de débito": 0.015,
  mercadopago: 0.055,
  "mercado pago": 0.055,
  efectivo: 0,
  transferencia: 0,
};

// ─── Log entry ────────────────────────────────────────────────────────────────

interface LogEntry {
  id: string;
  filename: string;
  rowCount: number;
  type: "sales" | "costs";
  timestamp: Date;
  status: "success" | "error";
  errors?: string[];
}

function formatTimestamp(date: Date): string {
  return date.toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }) + " " + date.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
}

// ─── Calculation helpers ──────────────────────────────────────────────────────

function buildProcessedMonth(
  salesRows: SalesRow[],
  costRows: CostRow[],
  existingMonths: ProcessedMonth[]
): ProcessedMonth {
  const totalRevenue = salesRows.reduce((s, r) => s + r.cantidad * r.precio_unitario, 0);
  const totalCosts = costRows.reduce((s, r) => s + r.monto, 0);
  const totalUnits = salesRows.reduce((s, r) => s + r.cantidad, 0);

  const netMargin = calculateNetMargin(totalRevenue, totalCosts);
  const averageTicket = calculateAverageTicket(salesRows);
  const channelBreakdown = calculateChannelBreakdown(salesRows);
  const paymentNetRevenue = calculatePaymentNetRevenue(salesRows, DEFAULT_FEE_CONFIG);

  // Breakeven: use configured fixed costs when available; fall back to totalCosts proxy
  const avgSalePrice = totalUnits > 0 ? totalRevenue / totalUnits : 0;
  const configuredFixed = (() => {
    try {
      const raw = localStorage.getItem("hakora_fixed_costs");
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, string>;
        const sum = Object.values(parsed).reduce((s, v) => s + (parseInt(v, 10) || 0), 0);
        if (sum > 0) return sum;
      }
    } catch {}
    return null;
  })();
  const fixedCostsForBep = configuredFixed ?? totalCosts;
  const breakeven = calculateBreakeven(fixedCostsForBep, avgSalePrice);

  // Anomaly detection across historical months + this one
  const now = new Date();
  const currentMesKey = now.toISOString().slice(0, 7);

  const history: MonthlyData[] = [
    ...existingMonths.map((m) => ({
      mes: m.processedAt.slice(0, 7),
      revenue: m.totalRevenue,
      costs: m.totalCosts,
      units: m.totalUnits,
      avgTicket: m.averageTicket,
    })),
    { mes: currentMesKey, revenue: totalRevenue, costs: totalCosts, units: totalUnits, avgTicket: averageTicket },
  ];
  const allAnomalies = detectAnomalies(history);
  // Keep only anomalies attributed to this month
  const anomalies = allAnomalies.filter((a) => a.mes === currentMesKey);

  const mesLabel = now.toLocaleDateString("es-AR", { month: "long", year: "numeric" });

  return {
    id: Date.now().toString(),
    mesLabel,
    processedAt: now.toISOString(),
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
  };
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function CargaPage() {
  const { months, addMonth, loadDemoData, setIsProcessing } = useData();

  const [salesState, setSalesState] = useState<FileState>({ status: "idle" });
  const [costsState, setCostsState] = useState<FileState>({ status: "idle" });
  const [log, setLog] = useState<LogEntry[]>([]);
  const [processing, setProcessing] = useState(false);
  const [processed, setProcessed] = useState(false);
  const [loadingDemo, setLoadingDemo] = useState(false);

  // Track state changes and append to log
  const handleSalesChange = useCallback((next: FileState) => {
    setSalesState(next);
    setProcessed(false);
    if (next.status === "success" || next.status === "error") {
      setLog((prev) => [
        {
          id: Date.now().toString(),
          filename: next.status === "success" || next.status === "error" ? next.filename : "",
          rowCount: next.status === "success" ? next.rowCount : 0,
          type: "sales",
          timestamp: new Date(),
          status: next.status,
          errors: next.status === "error" ? next.errors : undefined,
        },
        ...prev,
      ]);
    }
  }, []);

  const handleCostsChange = useCallback((next: FileState) => {
    setCostsState(next);
    setProcessed(false);
    if (next.status === "success" || next.status === "error") {
      setLog((prev) => [
        {
          id: Date.now().toString(),
          filename: next.status === "success" || next.status === "error" ? next.filename : "",
          rowCount: next.status === "success" ? next.rowCount : 0,
          type: "costs",
          timestamp: new Date(),
          status: next.status,
          errors: next.status === "error" ? next.errors : undefined,
        },
        ...prev,
      ]);
    }
  }, []);

  const bothReady =
    salesState.status === "success" && costsState.status === "success";

  // Gather all errors to display in the error box
  const allErrors: string[] = [];
  if (salesState.status === "error") allErrors.push(...salesState.errors);
  if (costsState.status === "error") allErrors.push(...costsState.errors);

  const handleLoadDemo = useCallback(async () => {
    setLoadingDemo(true);
    setIsProcessing(true);
    try {
      await new Promise((r) => setTimeout(r, 900));
      const demoMonths = generateDemoData();
      loadDemoData(demoMonths);
    } finally {
      setLoadingDemo(false);
      setIsProcessing(false);
    }
  }, [loadDemoData, setIsProcessing]);

  const handleProcess = useCallback(async () => {
    if (!bothReady) return;
    setProcessing(true);
    try {
      const salesRows = (salesState as Extract<FileState, { status: "success" }>).data as SalesRow[];
      const costRows = (costsState as Extract<FileState, { status: "success" }>).data as CostRow[];
      const month = buildProcessedMonth(salesRows, costRows, months);
      addMonth(month);
      setProcessed(true);
    } finally {
      setProcessing(false);
    }
  }, [bothReady, salesState, costsState, months, addMonth]);

  return (
    <div className="flex flex-col gap-6 max-w-5xl mx-auto">
      {/* ── Page heading ── */}
      <div>
        <h1 className="text-2xl font-semibold text-[#1A1A1A] tracking-tight">
          Carga de Archivos
        </h1>
        <p className="text-sm text-[#8A8178] mt-1">
          Subí el reporte de ventas y el de gastos del período a cerrar.
        </p>
      </div>

      {/* ── Drop zones ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <DropZone
          type="sales"
          label="Reporte de Ventas"
          subtitle="Esperado: .xlsx o .csv"
          expectedColumns={SALES_COLUMNS}
          state={salesState}
          onStateChange={handleSalesChange}
        />
        <DropZone
          type="costs"
          label="Reporte de Gastos"
          subtitle="Esperado: .xlsx o .csv"
          expectedColumns={COSTS_COLUMNS}
          state={costsState}
          onStateChange={handleCostsChange}
        />
      </div>

      {/* ── Demo data ── */}
      <div className="flex items-center justify-center">
        <button
          onClick={handleLoadDemo}
          disabled={loadingDemo}
          className="flex items-center gap-1.5 text-sm text-[#8A8178] hover:text-[#C4401C] transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Sparkles className="w-3.5 h-3.5" />
          {loadingDemo ? "Cargando datos…" : "o probá con datos de ejemplo →"}
        </button>
      </div>

      {/* ── Error box ── */}
      {allErrors.length > 0 && (
        <div className="rounded-xl border border-red-300 bg-[#FDF0EE] px-5 py-4">
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
            <p className="text-sm font-semibold text-red-700">
              Columnas faltantes — corregí el archivo y volvé a subirlo.
            </p>
          </div>
          <ul className="list-disc list-inside space-y-0.5">
            {allErrors.map((err, i) => (
              <li key={i} className="text-xs text-red-600 font-mono">
                {err}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ── Processing log ── */}
      {log.length > 0 && (
        <div className="rounded-xl border border-[#DDD6CC] bg-white overflow-hidden">
          <div className="px-5 py-3 border-b border-[#DDD6CC] flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#8A8178]" />
            <span className="text-sm font-semibold text-[#1A1A1A]">
              Log de Procesamiento
            </span>
            <span className="ml-auto text-xs text-[#8A8178]">
              {log.length} {log.length === 1 ? "entrada" : "entradas"}
            </span>
          </div>
          <ul className="divide-y divide-[#DDD6CC]">
            {log.map((entry) => (
              <li
                key={entry.id}
                className="flex items-center gap-3 px-5 py-3 text-sm"
              >
                {entry.status === "success" ? (
                  <CheckCircle2 className="w-4 h-4 text-[#4A7C3F] shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                )}

                <span className="flex-1 min-w-0">
                  <span className="font-medium text-[#1A1A1A] truncate block">
                    {entry.filename}
                    {entry.status === "success" && (
                      <> &mdash; {entry.rowCount.toLocaleString("es-AR")} filas</>
                    )}
                  </span>
                  {entry.status === "error" && entry.errors && (
                    <span className="text-xs text-red-500">
                      {entry.errors.join(" · ")}
                    </span>
                  )}
                </span>

                <span className="text-xs text-[#8A8178] shrink-0 tabular-nums">
                  {formatTimestamp(entry.timestamp)}
                </span>

                <span
                  className={cn(
                    "text-[10px] font-medium px-1.5 py-0.5 rounded uppercase tracking-wide shrink-0",
                    entry.type === "sales"
                      ? "bg-blue-50 text-blue-600"
                      : "bg-orange-50 text-orange-600"
                  )}
                >
                  {entry.type === "sales" ? "ventas" : "gastos"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ── Success banner ── */}
      {processed && (
        <div className="rounded-xl border border-[#4A7C3F] bg-[#F0F7EE] px-5 py-4 flex items-center gap-3">
          <CheckCircle2 className="w-5 h-5 text-[#4A7C3F] shrink-0" />
          <div>
            <p className="text-sm font-semibold text-[#2D5A27]">
              Mes procesado correctamente
            </p>
            <p className="text-xs text-[#4A7C3F] mt-0.5">
              Los datos están disponibles en Dashboard y Rentabilidad.
            </p>
          </div>
        </div>
      )}

      {/* ── Process button ── */}
      <div className="flex items-center justify-between">
        <p className="text-xs text-[#8A8178]">
          {bothReady
            ? "Ambos archivos listos. Podés procesar el mes."
            : "Cargá ambos archivos para habilitar el procesamiento."}
        </p>
        <button
          onClick={handleProcess}
          disabled={!bothReady || processing}
          className={cn(
            "flex items-center gap-2 px-6 py-2.5 rounded-lg text-sm font-semibold transition-colors duration-150",
            bothReady && !processing
              ? "bg-[#C4401C] text-white hover:bg-[#a83518] active:bg-[#922f14]"
              : "bg-[#DDD6CC] text-[#8A8178] cursor-not-allowed"
          )}
        >
          {processing ? "Procesando…" : "Procesar y Cerrar Mes"}
          {!processing && <ChevronRight className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
}
