"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";
import { useData } from "@/context/DataContext";

const navItems = [
  { label: "Dashboard",    href: "/" },
  { label: "Carga",        href: "/carga" },
  { label: "Rentabilidad", href: "/rentabilidad" },
  { label: "Menú",         href: "/menu" },
  { label: "Clientes",     href: "/clientes" },
  { label: "Configuración",href: "/configuracion" },
];

export default function Topbar() {
  const pathname = usePathname();
  const { months, selectedMonthId, setSelectedMonthId } = useData();

  return (
    <header className="w-full bg-[#1A1A1A] sticky top-0 z-50">
      <div className="mx-auto px-4 md:px-6 flex items-center h-14 md:h-16 gap-6 md:gap-10">
        {/* Logo */}
        <Link href="/" className="flex flex-col items-start leading-tight select-none shrink-0">
          <span
            className="text-[#F5F0E8] font-serif text-lg md:text-xl font-bold uppercase tracking-widest"
            style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
          >
            HAKORA
          </span>
          <span
            className="text-[#8A8178] text-[9px] md:text-[10px] uppercase"
            style={{ fontVariant: "small-caps", letterSpacing: "0.25em" }}
          >
            cocina
          </span>
        </Link>

        {/* Desktop nav — hidden on mobile */}
        <nav className="hidden md:flex items-center gap-1 flex-1 overflow-x-auto">
          {navItems.map((item) => {
            const isActive =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "px-4 py-1.5 text-sm rounded-sm whitespace-nowrap transition-colors duration-150",
                  isActive
                    ? "bg-[#C4401C] text-[#F5F0E8] font-semibold"
                    : "text-[#8A8178] hover:text-[#F5F0E8] hover:bg-white/5"
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Month selector — right-aligned; visible when data exists */}
        {months.length > 0 && (
          <div className="flex items-center gap-2 ml-auto md:ml-0 shrink-0">
            <CalendarDays className="w-4 h-4 text-[#8A8178] hidden sm:block" />
            <select
              value={selectedMonthId ?? ""}
              onChange={(e) => setSelectedMonthId(e.target.value || null)}
              className={cn(
                "bg-[#2A2A2A] border border-[#3A3A3A] rounded text-[#F5F0E8] text-xs",
                "px-2.5 py-1.5 pr-6 appearance-none cursor-pointer",
                "focus:outline-none focus:border-[#C4401C] hover:border-[#5A5A5A] transition-colors"
              )}
              style={{
                backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M0 0l5 6 5-6z' fill='%238A8178'/%3E%3C/svg%3E")`,
                backgroundRepeat: "no-repeat",
                backgroundPosition: "right 8px center",
              }}
            >
              <option value="">Último período</option>
              {months.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.mesLabel}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
    </header>
  );
}
