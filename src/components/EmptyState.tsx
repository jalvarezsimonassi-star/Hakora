import Link from "next/link";
import { Upload } from "lucide-react";

export default function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] gap-6 text-center px-4">
      {/* Hakora logo mark */}
      <div className="flex flex-col items-center gap-0.5 select-none">
        <span
          className="text-[#1A1A1A] text-4xl font-bold uppercase tracking-[0.2em]"
          style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
        >
          HAKORA
        </span>
        <span
          className="text-[#8A8178] text-[11px] uppercase tracking-[0.3em]"
          style={{ fontVariant: "small-caps", letterSpacing: "0.3em" }}
        >
          cocina
        </span>
      </div>

      {/* Divider */}
      <div className="w-12 h-px bg-[#DDD6CC]" />

      {/* Message */}
      <div>
        <p className="text-lg font-semibold text-[#1A1A1A]">
          Todavía no cargaste datos
        </p>
        <p className="text-sm text-[#8A8178] mt-1.5 max-w-xs">
          Subí el reporte de ventas y gastos del período para ver el análisis.
        </p>
      </div>

      {/* CTA */}
      <Link
        href="/carga"
        className="inline-flex items-center gap-2 bg-[#C4401C] hover:bg-[#a83518] active:bg-[#922f14] text-white text-sm font-semibold px-6 py-2.5 rounded-lg transition-colors"
      >
        <Upload className="w-4 h-4" />
        Ir a Carga
      </Link>
    </div>
  );
}
