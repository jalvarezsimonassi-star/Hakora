import { cn } from "@/lib/utils";

// ─── Primitive ────────────────────────────────────────────────────────────────

export function Sk({ className }: { className?: string }) {
  return (
    <div
      className={cn("animate-pulse bg-[#EDE6DA] rounded-lg", className)}
    />
  );
}

// ─── KPI row ─────────────────────────────────────────────────────────────────

export function KpiRowSkeleton() {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {[...Array(4)].map((_, i) => (
        <div key={i} className="bg-white border border-[#DDD6CC] rounded-xl px-5 py-5 flex flex-col gap-3">
          <Sk className="h-3 w-24" />
          <Sk className="h-8 w-36" />
          <Sk className="h-2.5 w-20" />
        </div>
      ))}
    </div>
  );
}

// ─── Wide card ────────────────────────────────────────────────────────────────

export function CardSkeleton({ height = "h-48" }: { height?: string }) {
  return (
    <div className={cn("bg-white border border-[#DDD6CC] rounded-xl p-6 flex flex-col gap-4", height)}>
      <Sk className="h-3 w-40" />
      <Sk className="flex-1" />
    </div>
  );
}

// ─── Table rows ───────────────────────────────────────────────────────────────

export function TableSkeleton({ rows = 5, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="bg-white border border-[#DDD6CC] rounded-xl overflow-hidden">
      {/* header */}
      <div className="px-5 py-3 border-b border-[#DDD6CC] bg-[#F5F0E8]/60 flex gap-4">
        {[...Array(cols)].map((_, i) => (
          <Sk key={i} className="h-2.5 flex-1" />
        ))}
      </div>
      {/* rows */}
      {[...Array(rows)].map((_, ri) => (
        <div key={ri} className="px-5 py-3.5 border-b border-[#DDD6CC] last:border-0 flex gap-4 items-center">
          {[...Array(cols)].map((_, ci) => (
            <Sk
              key={ci}
              className={cn("h-3 flex-1", ci === 0 ? "max-w-[160px]" : "")}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

// ─── Page-specific skeletons ──────────────────────────────────────────────────

export function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Sk className="h-8 w-48" />
      <KpiRowSkeleton />
      <CardSkeleton height="h-40" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <CardSkeleton height="h-56" />
        <CardSkeleton height="h-56" />
      </div>
    </div>
  );
}

export function RentabilidadSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Sk className="h-8 w-48" />
      <CardSkeleton height="h-72" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <CardSkeleton height="h-64" />
        <CardSkeleton height="h-64" />
      </div>
      <CardSkeleton height="h-64" />
    </div>
  );
}

export function MenuSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Sk className="h-8 w-48" />
      <TableSkeleton rows={6} cols={6} />
      <CardSkeleton height="h-64" />
    </div>
  );
}

export function ClientesSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Sk className="h-8 w-48" />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="bg-white border border-[#DDD6CC] rounded-xl px-5 py-5 flex flex-col gap-3">
            <Sk className="h-3 w-24" />
            <Sk className="h-8 w-36" />
            <Sk className="h-2.5 w-full" />
            <Sk className="h-2.5 w-20" />
          </div>
        ))}
      </div>
      <TableSkeleton rows={7} cols={5} />
    </div>
  );
}
