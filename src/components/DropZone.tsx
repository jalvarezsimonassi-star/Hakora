"use client";

import { useRef, useState, useCallback, type DragEvent, type ChangeEvent } from "react";
import { UploadCloud, CheckCircle2, XCircle, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { parseExcelFile, readFileAsArrayBuffer } from "@/lib/parser";
import type { SalesRow, CostRow } from "@/lib/parser";

// ─── Types ─────────────────────────────────────────────────────────────────────

export type DropZoneType = "sales" | "costs";

export type FileState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; filename: string; rowCount: number; data: SalesRow[] | CostRow[] }
  | { status: "error"; filename: string; errors: string[] };

interface DropZoneProps {
  type: DropZoneType;
  label: string;
  subtitle: string;
  expectedColumns: string[];
  state: FileState;
  onStateChange: (state: FileState) => void;
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function DropZone({
  type,
  label,
  subtitle,
  expectedColumns,
  state,
  onStateChange,
}: DropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const processFile = useCallback(
    async (file: File) => {
      onStateChange({ status: "loading" });
      try {
        const buffer = await readFileAsArrayBuffer(file);
        const result = parseExcelFile(buffer, type);
        if (result.success) {
          onStateChange({
            status: "success",
            filename: file.name,
            rowCount: result.data.length,
            data: result.data as SalesRow[] | CostRow[],
          });
        } else {
          onStateChange({
            status: "error",
            filename: file.name,
            errors: result.errors,
          });
        }
      } catch {
        onStateChange({
          status: "error",
          filename: file.name,
          errors: ["Error inesperado al leer el archivo."],
        });
      }
    },
    [type, onStateChange]
  );

  const handleDrop = useCallback(
    (e: DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setDragging(false);
      const file = e.dataTransfer.files[0];
      if (file) processFile(file);
    },
    [processFile]
  );

  const handleChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) processFile(file);
      // Reset so same file can be re-uploaded
      e.target.value = "";
    },
    [processFile]
  );

  // ── Derived border/bg based on state ────────────────────────────────────────
  const zoneClass = cn(
    "relative flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-10 transition-all duration-200 cursor-pointer select-none",
    state.status === "idle" || state.status === "loading"
      ? dragging
        ? "border-accent bg-accent/5"
        : "border-accent/50 bg-white hover:border-accent hover:bg-accent/5"
      : state.status === "success"
      ? "border-[#4A7C3F] bg-[#F0F7EE] cursor-default"
      : "border-red-400 bg-[#FDF0EE] cursor-default"
  );

  return (
    <div className="flex flex-col gap-3 w-full">
      {/* Zone label */}
      <p className="text-sm font-semibold text-[#1A1A1A] tracking-wide uppercase">
        {label}
      </p>

      {/* Drop area */}
      <div
        className={zoneClass}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => {
          if (state.status !== "success" && state.status !== "loading") {
            inputRef.current?.click();
          }
        }}
        role="button"
        aria-label={`Subir ${label}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.csv,.xls"
          className="hidden"
          onChange={handleChange}
        />

        {/* ── Idle ── */}
        {(state.status === "idle" || state.status === "loading") && (
          <>
            {state.status === "loading" ? (
              <Loader2 className="w-10 h-10 text-accent animate-spin" />
            ) : (
              <UploadCloud
                className={cn(
                  "w-10 h-10 transition-colors",
                  dragging ? "text-accent" : "text-[#8A8178]"
                )}
              />
            )}
            <div className="text-center">
              <p className="text-sm font-medium text-[#1A1A1A]">
                {state.status === "loading"
                  ? "Procesando…"
                  : "Arrastrá o hacé clic para seleccionar"}
              </p>
              <p className="text-xs text-[#8A8178] mt-0.5">{subtitle}</p>
            </div>
            {state.status === "idle" && (
              <div className="mt-1 flex flex-wrap gap-1 justify-center">
                {expectedColumns.map((col) => (
                  <span
                    key={col}
                    className="text-[10px] bg-[#DDD6CC]/60 text-[#8A8178] rounded px-1.5 py-0.5 font-mono"
                  >
                    {col}
                  </span>
                ))}
              </div>
            )}
          </>
        )}

        {/* ── Success ── */}
        {state.status === "success" && (
          <div className="flex flex-col items-center gap-2 text-center">
            <CheckCircle2 className="w-10 h-10 text-[#4A7C3F]" />
            <div>
              <p className="text-sm font-semibold text-[#1A1A1A] break-all">
                {state.filename}
              </p>
              <p className="text-xs text-[#4A7C3F] mt-0.5">
                {state.rowCount.toLocaleString("es-AR")} filas detectadas
              </p>
            </div>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onStateChange({ status: "idle" });
              }}
              className="text-[11px] text-[#8A8178] underline hover:text-[#C4401C] mt-1"
            >
              Cambiar archivo
            </button>
          </div>
        )}

        {/* ── Error ── */}
        {state.status === "error" && (
          <div className="flex flex-col items-center gap-2 text-center">
            <XCircle className="w-10 h-10 text-red-500" />
            <div>
              <p className="text-sm font-semibold text-[#1A1A1A] break-all">
                {state.filename}
              </p>
              <p className="text-xs text-red-600 mt-0.5 font-medium">
                Error de validación
              </p>
            </div>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onStateChange({ status: "idle" });
              }}
              className="text-[11px] text-[#8A8178] underline hover:text-[#C4401C] mt-1"
            >
              Intentar de nuevo
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
