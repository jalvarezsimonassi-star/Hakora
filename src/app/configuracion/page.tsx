"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Shield } from "lucide-react";
import { cn } from "@/lib/utils";

// ─── localStorage keys ────────────────────────────────────────────────────────

const KEY_FIXED_COSTS = "hakora_fixed_costs";
const KEY_PAYMENT_FEES = "hakora_payment_fees";

// ─── Default values ───────────────────────────────────────────────────────────

const DEFAULT_FIXED_COSTS = {
  alquiler: "",
  sueldos: "",
  servicios: "", // Luz / Gas / Agua
  internet: "",
  otros: "",
};

const DEFAULT_PAYMENT_FEES = {
  mercadopago: "6.8",
  tarjetaCredito: "3.2",
  tarjetaDebito: "0.8",
  transferencia: "0",
  efectivo: "0",
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function readLocalStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return { ...fallback, ...JSON.parse(raw) } as T;
  } catch {}
  return fallback;
}

/** Strip non-digit characters, keep raw number string for internal state */
function numericOnly(value: string): string {
  return value.replace(/[^\d]/g, "");
}

/** Format a raw digit string as Argentine locale number (dots as thousands) */
function formatARS(raw: string): string {
  const n = parseInt(raw, 10);
  if (!raw || isNaN(n)) return "";
  return n.toLocaleString("es-AR");
}

// ─── Sub-components ───────────────────────────────────────────────────────────

/** Currency input: $ prefix, formats on blur, raw digits on focus */
function CurrencyField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const [focused, setFocused] = useState(false);
  const displayValue = focused ? value : formatARS(value);

  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-semibold text-[#8A8178] uppercase tracking-widest">
        {label}
      </label>
      <div
        className={cn(
          "flex items-center border rounded-lg overflow-hidden transition-colors",
          focused ? "border-[#C4401C]" : "border-[#DDD6CC]"
        )}
      >
        <span className="px-3 py-2 text-sm text-[#8A8178] bg-[#F5F0E8] border-r border-[#DDD6CC] select-none">
          $
        </span>
        <input
          type="text"
          inputMode="numeric"
          value={displayValue}
          onChange={(e) => onChange(numericOnly(e.target.value))}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder="0"
          className="flex-1 px-3 py-2 text-sm text-[#1A1A1A] bg-white focus:outline-none tabular-nums"
        />
      </div>
    </div>
  );
}

/** Percentage input: % suffix, accepts decimals */
function PercentField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const [focused, setFocused] = useState(false);

  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-semibold text-[#8A8178] uppercase tracking-widest">
        {label}
      </label>
      <div
        className={cn(
          "flex items-center border rounded-lg overflow-hidden transition-colors",
          focused ? "border-[#C4401C]" : "border-[#DDD6CC]"
        )}
      >
        <input
          type="number"
          min="0"
          max="100"
          step="0.1"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          className="flex-1 px-3 py-2 text-sm text-[#1A1A1A] bg-white focus:outline-none tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
        />
        <span className="px-3 py-2 text-sm text-[#8A8178] bg-[#F5F0E8] border-l border-[#DDD6CC] select-none">
          %
        </span>
      </div>
    </div>
  );
}

/** "Guardar cambios" button with timed success state */
function SaveButton({
  onSave,
  saved,
}: {
  onSave: () => void;
  saved: boolean;
}) {
  return (
    <div className="flex items-center gap-3">
      <button
        onClick={onSave}
        className="px-5 py-2 text-sm font-semibold bg-[#C4401C] hover:bg-[#a83518] active:bg-[#922f14] text-white rounded-lg transition-colors"
      >
        Guardar cambios
      </button>
      <span
        className={cn(
          "flex items-center gap-1.5 text-sm font-medium text-[#4A7C3F] transition-all duration-300",
          saved ? "opacity-100 translate-y-0" : "opacity-0 translate-y-1 pointer-events-none"
        )}
      >
        <CheckCircle2 className="w-4 h-4" />
        Cambios guardados
      </span>
    </div>
  );
}

/** Card wrapper with title, optional badge, and footer slot */
function SettingsCard({
  title,
  badge,
  subtitle,
  footer,
  children,
}: {
  title: string;
  badge?: React.ReactNode;
  subtitle?: string;
  footer: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white border border-[#DDD6CC] rounded-xl overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 border-b border-[#DDD6CC] flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-sm font-semibold text-[#1A1A1A] uppercase tracking-widest">
              {title}
            </h2>
            {badge}
          </div>
          {subtitle && (
            <p className="text-xs text-[#8A8178] mt-0.5">{subtitle}</p>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="px-6 py-5">{children}</div>

      {/* Footer */}
      <div className="px-6 py-4 border-t border-[#DDD6CC] bg-[#F5F0E8]/40">
        {footer}
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ConfiguracionPage() {
  // ── Fixed costs state ──────────────────────────────────────────────────────
  const [fixedCosts, setFixedCosts] = useState(DEFAULT_FIXED_COSTS);
  const [fixedSaved, setFixedSaved] = useState(false);

  // ── Payment fees state ─────────────────────────────────────────────────────
  const [fees, setFees] = useState(DEFAULT_PAYMENT_FEES);
  const [feesSaved, setFeesSaved] = useState(false);

  // ── Load from localStorage on mount ───────────────────────────────────────
  useEffect(() => {
    setFixedCosts(readLocalStorage(KEY_FIXED_COSTS, DEFAULT_FIXED_COSTS));
    setFees(readLocalStorage(KEY_PAYMENT_FEES, DEFAULT_PAYMENT_FEES));
  }, []);

  // ── Save handlers ──────────────────────────────────────────────────────────
  function saveFixedCosts() {
    try {
      localStorage.setItem(KEY_FIXED_COSTS, JSON.stringify(fixedCosts));
    } catch {}
    setFixedSaved(true);
    setTimeout(() => setFixedSaved(false), 2000);
  }

  function savePaymentFees() {
    try {
      localStorage.setItem(KEY_PAYMENT_FEES, JSON.stringify(fees));
    } catch {}
    setFeesSaved(true);
    setTimeout(() => setFeesSaved(false), 2000);
  }

  // ── Derived: total fixed costs for display ─────────────────────────────────
  const totalFixed = Object.values(fixedCosts).reduce(
    (sum, v) => sum + (parseInt(v, 10) || 0),
    0
  );

  return (
    <div className="flex flex-col gap-6 max-w-2xl mx-auto">
      {/* Heading */}
      <div>
        <h1 className="text-2xl font-semibold text-[#1A1A1A] tracking-tight">
          Configuración
        </h1>
        <p className="text-xs text-[#8A8178] mt-0.5 uppercase tracking-widest">
          Parámetros del negocio · valores guardados localmente
        </p>
      </div>

      {/* ── 1. Costos fijos ── */}
      <SettingsCard
        title="Costos Fijos Mensuales"
        subtitle={
          totalFixed > 0
            ? `Total configurado: $\u202F${totalFixed.toLocaleString("es-AR")} / mes`
            : "Estos valores alimentan el cálculo de punto de equilibrio"
        }
        footer={<SaveButton onSave={saveFixedCosts} saved={fixedSaved} />}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <CurrencyField
            label="Alquiler"
            value={fixedCosts.alquiler}
            onChange={(v) => setFixedCosts((p) => ({ ...p, alquiler: v }))}
          />
          <CurrencyField
            label="Sueldos / Personal"
            value={fixedCosts.sueldos}
            onChange={(v) => setFixedCosts((p) => ({ ...p, sueldos: v }))}
          />
          <CurrencyField
            label="Luz / Gas / Agua"
            value={fixedCosts.servicios}
            onChange={(v) => setFixedCosts((p) => ({ ...p, servicios: v }))}
          />
          <CurrencyField
            label="Internet / Celular"
            value={fixedCosts.internet}
            onChange={(v) => setFixedCosts((p) => ({ ...p, internet: v }))}
          />
          <CurrencyField
            label="Otros"
            value={fixedCosts.otros}
            onChange={(v) => setFixedCosts((p) => ({ ...p, otros: v }))}
          />

          {/* Live total */}
          {totalFixed > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#8A8178] uppercase tracking-widest">
                Total mensual
              </span>
              <div className="flex items-center border border-dashed border-[#DDD6CC] rounded-lg px-3 py-2 bg-[#F5F0E8]/60">
                <span className="text-sm font-bold text-[#1A1A1A] tabular-nums">
                  $\u202F{totalFixed.toLocaleString("es-AR")}
                </span>
              </div>
            </div>
          )}
        </div>
      </SettingsCard>

      {/* ── 2. Comisiones ── */}
      <SettingsCard
        title="Comisiones por Medio de Pago"
        subtitle="Se aplican en el desglose de rentabilidad por canal de cobro"
        footer={<SaveButton onSave={savePaymentFees} saved={feesSaved} />}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <PercentField
            label="MercadoPago"
            value={fees.mercadopago}
            onChange={(v) => setFees((p) => ({ ...p, mercadopago: v }))}
          />
          <PercentField
            label="Tarjeta Crédito"
            value={fees.tarjetaCredito}
            onChange={(v) => setFees((p) => ({ ...p, tarjetaCredito: v }))}
          />
          <PercentField
            label="Tarjeta Débito"
            value={fees.tarjetaDebito}
            onChange={(v) => setFees((p) => ({ ...p, tarjetaDebito: v }))}
          />
          <PercentField
            label="Transferencia"
            value={fees.transferencia}
            onChange={(v) => setFees((p) => ({ ...p, transferencia: v }))}
          />
          <PercentField
            label="Efectivo"
            value={fees.efectivo}
            onChange={(v) => setFees((p) => ({ ...p, efectivo: v }))}
          />
        </div>

        {/* Info note */}
        <p className="mt-4 text-xs text-[#8A8178] border-t border-[#DDD6CC] pt-3">
          Los porcentajes son la comisión neta que descuenta cada plataforma sobre el
          monto bruto de cada venta.
        </p>
      </SettingsCard>

      {/* ── 3. Usuarios ── */}
      <SettingsCard
        title="Usuarios con Acceso"
        badge={
          <span className="inline-flex items-center gap-1 bg-[#F0EDE8] text-[#5A4A3A] text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full">
            <Shield className="w-2.5 h-2.5" />
            solo admins
          </span>
        }
        subtitle="Gestión de acceso — funcionalidad completa disponible en V2"
        footer={
          <p className="text-xs text-[#8A8178]">
            La gestión de invitaciones y roles estará disponible próximamente.
          </p>
        }
      >
        <div className="flex flex-col gap-3">
          {[
            { nombre: "Socia 1", rol: "Admin", placeholder: "socia1@hakora.com.ar" },
            { nombre: "Socia 2", rol: "Admin", placeholder: "socia2@hakora.com.ar" },
          ].map(({ nombre, rol, placeholder }) => (
            <div
              key={nombre}
              className="flex items-center gap-4 p-3 rounded-lg border border-[#DDD6CC] bg-[#F5F0E8]/40"
            >
              {/* Avatar */}
              <div className="w-9 h-9 rounded-full bg-[#1A1A1A] flex items-center justify-center shrink-0">
                <span className="text-xs font-bold text-[#F5F0E8]">
                  {nombre.replace("Socia ", "S")}
                </span>
              </div>

              {/* Name + role */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-[#1A1A1A]">{nombre}</span>
                  <span className="text-[10px] font-bold uppercase tracking-wide bg-[#E8F0FB] text-[#1A4A80] px-1.5 py-0.5 rounded-full">
                    {rol}
                  </span>
                </div>
              </div>

              {/* Email placeholder */}
              <input
                type="email"
                defaultValue=""
                placeholder={placeholder}
                className="text-sm border border-[#DDD6CC] rounded-lg px-3 py-1.5 bg-white text-[#8A8178] placeholder-[#8A8178]/60 focus:outline-none focus:border-[#C4401C] w-56 transition-colors"
              />
            </div>
          ))}
        </div>
      </SettingsCard>
    </div>
  );
}
