"use client";

import { useMemo, useState } from "react";
import { Search, Download, ChevronUp, ChevronDown, ChevronsUpDown } from "lucide-react";
import { useData } from "@/context/DataContext";
import EmptyState from "@/components/EmptyState";
import { ClientesSkeleton } from "@/components/Skeleton";
import { cn } from "@/lib/utils";

// ─── Types ─────────────────────────────────────────────────────────────────────

type SortKey = "totalGastado" | "pedidos" | "ticketPromedio" | "ultimaCompraTs";
type SortDir = "asc" | "desc";

interface ClientRow {
  nombre: string;
  totalGastado: number;
  pedidos: number;        // unique dates = visits
  ticketPromedio: number;
  ultimaCompraTs: number; // Unix ms for sorting
  ultimaCompraLabel: string;
}

// ─── Formatters ───────────────────────────────────────────────────────────────

function currency(n: number): string {
  return "$\u202F" + Math.round(n).toLocaleString("es-AR");
}

function pct(n: number, d = 1): string {
  return n.toFixed(d) + "\u202F%";
}

function parseDate(raw: string): Date | null {
  if (!raw) return null;
  const d = new Date(raw);
  return isNaN(d.getTime()) ? null : d;
}

function formatDate(raw: string): string {
  const d = parseDate(raw);
  if (!d) return raw;
  return d.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

// ─── Avatar helpers ───────────────────────────────────────────────────────────

const AVATAR_PALETTE = [
  { bg: "#FBF0E0", text: "#7A500A" },
  { bg: "#E8F0FB", text: "#1A4A80" },
  { bg: "#F0EDE8", text: "#5A4A3A" },
  { bg: "#F0F7EE", text: "#2D5A27" },
  { bg: "#FDF0EE", text: "#7A2010" },
  { bg: "#EDE6DA", text: "#4A3728" },
];

function avatarColor(name: string) {
  const hash = Array.from(name).reduce((acc, c) => acc + c.charCodeAt(0), 0);
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

// ─── CSV export ───────────────────────────────────────────────────────────────

function downloadCSV(rows: ClientRow[], mesLabel: string) {
  const parts = mesLabel.trim().split(/\s+/);
  const mes = parts[0] ?? "periodo";
  const año = parts[1] ?? "";
  const filename = `clientes_hakora_${mes}_${año}.csv`.toLowerCase();

  const header = ["Nombre", "Total Gastado", "Cantidad de Pedidos", "Ticket Promedio", "Última Compra"].join(",");
  const body = rows
    .map((r) =>
      [
        `"${r.nombre.replace(/"/g, '""')}"`,
        Math.round(r.totalGastado),
        r.pedidos,
        Math.round(r.ticketPromedio),
        `"${r.ultimaCompraLabel}"`,
      ].join(",")
    )
    .join("\n");

  const bom = "\uFEFF"; // UTF-8 BOM so Excel opens correctly
  const blob = new Blob([bom + header + "\n" + body], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ─── Sortable header ──────────────────────────────────────────────────────────

function SortableHeader({
  label,
  col,
  current,
  dir,
  onSort,
  align = "right",
}: {
  label: string;
  col: SortKey;
  current: SortKey;
  dir: SortDir;
  onSort: (col: SortKey) => void;
  align?: "left" | "right";
}) {
  const active = current === col;
  const Icon = active ? (dir === "desc" ? ChevronDown : ChevronUp) : ChevronsUpDown;
  return (
    <button
      onClick={() => onSort(col)}
      className={cn(
        "flex items-center gap-1 text-[10px] font-semibold uppercase tracking-widest transition-colors w-full",
        align === "right" ? "justify-end" : "justify-start",
        active ? "text-[#C4401C]" : "text-[#8A8178] hover:text-[#1A1A1A]"
      )}
    >
      {label}
      <Icon className="w-3 h-3 shrink-0" />
    </button>
  );
}

// ─── KPI card ─────────────────────────────────────────────────────────────────

function KpiCard({
  label,
  value,
  sub,
  progress,
}: {
  label: string;
  value: string;
  sub: string;
  progress?: number; // 0–100, renders a progress bar when provided
}) {
  return (
    <div className="bg-white border border-[#DDD6CC] rounded-xl px-5 py-5 flex flex-col gap-1 min-w-0">
      <span className="text-xs font-semibold text-[#8A8178] uppercase tracking-widest">
        {label}
      </span>
      <span className="text-2xl font-bold text-[#1A1A1A] leading-none mt-1">
        {value}
      </span>
      {progress !== undefined && (
        <div className="mt-2 h-1.5 w-full bg-[#DDD6CC] rounded-full overflow-hidden">
          <div
            className="h-full bg-[#4A7C3F] rounded-full transition-all duration-700"
            style={{ width: `${Math.min(Math.max(progress, 0), 100)}%` }}
          />
        </div>
      )}
      <span className="text-xs text-[#8A8178] mt-1">{sub}</span>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ClientesPage() {
  const { selectedMonth, isProcessing } = useData();
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("totalGastado");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  // ── Aggregate clients from salesRows ──────────────────────────────────────
  const allClients = useMemo<ClientRow[]>(() => {
    if (!selectedMonth) return [];

    const { salesRows } = selectedMonth;

    // Skip rows with no client
    const withClient = salesRows.filter((r) => r.cliente?.trim());

    // Group by cliente
    type Acc = {
      totalGastado: number;
      dates: Set<string>;
      ultimaFecha: string;
    };
    const map = new Map<string, Acc>();

    for (const row of withClient) {
      const key = row.cliente.trim();
      const lineTotal = row.cantidad * row.precio_unitario;
      const acc = map.get(key) ?? { totalGastado: 0, dates: new Set(), ultimaFecha: "" };
      acc.totalGastado += lineTotal;
      acc.dates.add(row.fecha);
      // Keep the lexicographically latest date (works for YYYY-MM-DD format)
      if (!acc.ultimaFecha || row.fecha > acc.ultimaFecha) {
        acc.ultimaFecha = row.fecha;
      }
      map.set(key, acc);
    }

    return Array.from(map.entries()).map(([nombre, acc]) => {
      const pedidos = acc.dates.size;
      const ticketPromedio = pedidos > 0 ? acc.totalGastado / pedidos : 0;
      const parsedDate = parseDate(acc.ultimaFecha);
      const ultimaCompraTs = parsedDate?.getTime() ?? 0;
      return {
        nombre,
        totalGastado: acc.totalGastado,
        pedidos,
        ticketPromedio,
        ultimaCompraTs,
        ultimaCompraLabel: formatDate(acc.ultimaFecha),
      };
    });
  }, [selectedMonth]);

  // ── KPI derivations ────────────────────────────────────────────────────────
  const activeCount = allClients.length;
  const recurrentCount = allClients.filter((c) => c.pedidos > 1).length;
  const recurrRate = activeCount > 0 ? (recurrentCount / activeCount) * 100 : 0;
  const avgTicket =
    selectedMonth?.averageTicket ?? 0;

  // ── Sort handler ───────────────────────────────────────────────────────────
  function handleSort(col: SortKey) {
    if (col === sortKey) {
      setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSortKey(col);
      setSortDir("desc");
    }
  }

  // ── Filtered + sorted rows ─────────────────────────────────────────────────
  const visibleRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = q
      ? allClients.filter((c) => c.nombre.toLowerCase().includes(q))
      : allClients;

    return [...filtered].sort((a, b) => {
      const mult = sortDir === "desc" ? -1 : 1;
      if (sortKey === "ultimaCompraTs") return (a.ultimaCompraTs - b.ultimaCompraTs) * mult;
      return (a[sortKey] - b[sortKey]) * mult;
    });
  }, [allClients, search, sortKey, sortDir]);

  if (isProcessing) return <ClientesSkeleton />;
  if (!selectedMonth) return <EmptyState />;

  return (
    <div className="flex flex-col gap-6 max-w-5xl mx-auto">
      {/* Heading */}
      <div>
        <h1 className="text-2xl font-semibold text-[#1A1A1A] tracking-tight">
          Clientes
        </h1>
        <p className="text-xs text-[#8A8178] mt-0.5 uppercase tracking-widest">
          Base de clientes · período{" "}
          <span className="capitalize">{selectedMonth.mesLabel}</span>
        </p>
      </div>

      {/* ── KPI row ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard
          label="Clientes Activos"
          value={activeCount.toLocaleString("es-AR")}
          sub="clientes únicos en el período"
        />
        <KpiCard
          label="Clientes Recurrentes"
          value={pct(recurrRate, 0)}
          sub={`${recurrentCount} de ${activeCount} compraron más de una vez`}
          progress={recurrRate}
        />
        <KpiCard
          label="Ticket Promedio"
          value={currency(avgTicket)}
          sub="promedio de gasto por pedido"
        />
      </div>

      {/* ── Client table ── */}
      <div className="bg-white border border-[#DDD6CC] rounded-xl overflow-hidden">
        {/* Header bar */}
        <div className="px-6 py-4 border-b border-[#DDD6CC] flex flex-col sm:flex-row sm:items-center gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#1A1A1A] uppercase tracking-widest">
              Tabla de Clientes
            </h2>
            <p className="text-xs text-[#8A8178] mt-0.5">
              {visibleRows.length}{" "}
              {visibleRows.length === 1 ? "cliente" : "clientes"}
              {search && ` · filtrado por "${search}"`}
            </p>
          </div>

          <div className="sm:ml-auto flex items-center gap-3 flex-wrap">
            {/* Search */}
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#8A8178] pointer-events-none" />
              <input
                type="text"
                placeholder="Buscar cliente…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-sm border border-[#DDD6CC] rounded-lg bg-white text-[#1A1A1A] placeholder-[#8A8178] focus:outline-none focus:border-[#C4401C] w-48"
              />
            </div>

            {/* Export */}
            <button
              onClick={() => downloadCSV(visibleRows, selectedMonth.mesLabel)}
              disabled={visibleRows.length === 0}
              className={cn(
                "flex items-center gap-2 text-sm font-semibold px-4 py-1.5 rounded-lg border transition-colors",
                visibleRows.length > 0
                  ? "border-[#C4401C] text-[#C4401C] hover:bg-[#C4401C] hover:text-white"
                  : "border-[#DDD6CC] text-[#8A8178] cursor-not-allowed"
              )}
            >
              <Download className="w-4 h-4" />
              Exportar CSV
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-[#DDD6CC] bg-[#F5F0E8]/60">
                <th className="text-left px-5 py-2.5 text-[10px] font-semibold uppercase tracking-widest text-[#8A8178]">
                  Nombre
                </th>
                <th className="px-5 py-2.5 text-right">
                  <SortableHeader
                    label="Total Gastado"
                    col="totalGastado"
                    current={sortKey}
                    dir={sortDir}
                    onSort={handleSort}
                  />
                </th>
                <th className="px-5 py-2.5 text-right">
                  <SortableHeader
                    label="Pedidos"
                    col="pedidos"
                    current={sortKey}
                    dir={sortDir}
                    onSort={handleSort}
                  />
                </th>
                <th className="px-5 py-2.5 text-right">
                  <SortableHeader
                    label="Ticket Prom."
                    col="ticketPromedio"
                    current={sortKey}
                    dir={sortDir}
                    onSort={handleSort}
                  />
                </th>
                <th className="px-5 py-2.5 text-right">
                  <SortableHeader
                    label="Última Compra"
                    col="ultimaCompraTs"
                    current={sortKey}
                    dir={sortDir}
                    onSort={handleSort}
                  />
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-10 text-center text-sm text-[#8A8178]"
                  >
                    {search
                      ? `Sin resultados para "${search}"`
                      : "No hay clientes con nombre registrado en este período."}
                  </td>
                </tr>
              ) : (
                visibleRows.map((client) => {
                  const av = avatarColor(client.nombre);
                  const isRecurrent = client.pedidos > 1;
                  return (
                    <tr
                      key={client.nombre}
                      className="border-b border-[#DDD6CC] last:border-0 hover:bg-[#F5F0E8]/40 transition-colors"
                    >
                      {/* Name + avatar */}
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 select-none"
                            style={{ backgroundColor: av.bg, color: av.text }}
                          >
                            {initials(client.nombre)}
                          </span>
                          <div className="min-w-0">
                            <p
                              className="text-sm font-medium text-[#1A1A1A] truncate"
                              title={client.nombre}
                            >
                              {client.nombre}
                            </p>
                            {isRecurrent && (
                              <span className="text-[10px] font-semibold text-[#4A7C3F] uppercase tracking-wide">
                                recurrente
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Total gastado */}
                      <td className="px-5 py-3 text-sm font-semibold text-[#1A1A1A] text-right tabular-nums">
                        {currency(client.totalGastado)}
                      </td>

                      {/* Pedidos */}
                      <td className="px-5 py-3 text-sm text-[#1A1A1A] text-right tabular-nums">
                        <span
                          className={cn(
                            "inline-flex items-center justify-center min-w-[1.5rem] h-6 px-1.5 rounded-md text-xs font-semibold",
                            client.pedidos > 1
                              ? "bg-[#F0F7EE] text-[#4A7C3F]"
                              : "bg-[#F0EDE8] text-[#8A8178]"
                          )}
                        >
                          {client.pedidos}
                        </span>
                      </td>

                      {/* Ticket promedio */}
                      <td className="px-5 py-3 text-sm text-[#1A1A1A] text-right tabular-nums">
                        {currency(client.ticketPromedio)}
                      </td>

                      {/* Última compra */}
                      <td className="px-5 py-3 text-sm text-[#8A8178] text-right tabular-nums whitespace-nowrap">
                        {client.ultimaCompraLabel}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer totals */}
        {visibleRows.length > 0 && (
          <div className="px-5 py-3 border-t border-[#DDD6CC] bg-[#F5F0E8]/40 flex items-center gap-6 text-xs text-[#8A8178]">
            <span>
              Gasto total:{" "}
              <span className="font-semibold text-[#1A1A1A]">
                {currency(visibleRows.reduce((s, r) => s + r.totalGastado, 0))}
              </span>
            </span>
            <span>
              Pedidos totales:{" "}
              <span className="font-semibold text-[#1A1A1A]">
                {visibleRows.reduce((s, r) => s + r.pedidos, 0).toLocaleString("es-AR")}
              </span>
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
