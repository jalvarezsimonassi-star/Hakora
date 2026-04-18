"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Upload,
  TrendingUp,
  ChefHat,
  Users,
  Settings,
} from "lucide-react";
import { cn } from "@/lib/utils";

const tabs = [
  { href: "/",               icon: LayoutDashboard, label: "Dashboard"     },
  { href: "/carga",          icon: Upload,           label: "Carga"         },
  { href: "/rentabilidad",   icon: TrendingUp,       label: "Rentabilidad"  },
  { href: "/menu",           icon: ChefHat,          label: "Menú"          },
  { href: "/clientes",       icon: Users,            label: "Clientes"      },
  { href: "/configuracion",  icon: Settings,         label: "Config"        },
];

export default function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 bg-[#1A1A1A] border-t border-white/10 flex md:hidden">
      {tabs.map(({ href, icon: Icon, label }) => {
        const isActive = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "flex-1 flex flex-col items-center justify-center gap-0.5 py-2.5 transition-colors",
              isActive ? "text-[#C4401C]" : "text-[#8A8178] hover:text-[#F5F0E8]"
            )}
            aria-label={label}
          >
            <Icon className="w-5 h-5" strokeWidth={isActive ? 2.5 : 1.8} />
            <span className="text-[9px] font-semibold uppercase tracking-wide leading-none">
              {label.slice(0, 6)}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
