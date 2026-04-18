"use client";

import {
  createContext,
  useContext,
  useState,
  useCallback,
  useMemo,
  type ReactNode,
} from "react";
import type { SalesRow, CostRow } from "@/lib/parser";
import type {
  ChannelBreakdown,
  PaymentNetRevenue,
  Anomaly,
} from "@/lib/calculations";

// ─── Processed month shape ────────────────────────────────────────────────────

export interface ProcessedMonth {
  id: string;
  mesLabel: string;
  processedAt: string;
  salesRows: SalesRow[];
  costRows: CostRow[];
  totalRevenue: number;
  totalCosts: number;
  totalUnits: number;
  netMargin: number;
  averageTicket: number;
  breakeven: number;
  channelBreakdown: ChannelBreakdown[];
  paymentNetRevenue: PaymentNetRevenue[];
  anomalies: Anomaly[];
}

// ─── Context value ────────────────────────────────────────────────────────────

interface DataContextValue {
  months: ProcessedMonth[];
  latestMonth: ProcessedMonth | null;
  selectedMonth: ProcessedMonth | null;
  selectedMonthId: string | null;
  isProcessing: boolean;
  setSelectedMonthId: (id: string | null) => void;
  setIsProcessing: (v: boolean) => void;
  addMonth: (month: ProcessedMonth) => void;
  loadDemoData: (months: ProcessedMonth[]) => void;
  clearData: () => void;
}

const DataContext = createContext<DataContextValue | null>(null);

// ─── Provider ─────────────────────────────────────────────────────────────────

export function DataProvider({ children }: { children: ReactNode }) {
  const [months, setMonths] = useState<ProcessedMonth[]>([]);
  const [selectedMonthId, setSelectedMonthId] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const addMonth = useCallback((month: ProcessedMonth) => {
    setMonths((prev) => [...prev, month]);
  }, []);

  const loadDemoData = useCallback((incoming: ProcessedMonth[]) => {
    setMonths(incoming);
    setSelectedMonthId(null); // default to latest
  }, []);

  const clearData = useCallback(() => {
    setMonths([]);
    setSelectedMonthId(null);
  }, []);

  const latestMonth = months.length > 0 ? months[months.length - 1] : null;

  const selectedMonth = useMemo(() => {
    if (!selectedMonthId) return latestMonth;
    return months.find((m) => m.id === selectedMonthId) ?? latestMonth;
  }, [selectedMonthId, months, latestMonth]);

  return (
    <DataContext.Provider
      value={{
        months,
        latestMonth,
        selectedMonth,
        selectedMonthId,
        isProcessing,
        setSelectedMonthId,
        setIsProcessing,
        addMonth,
        loadDemoData,
        clearData,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("useData must be used inside <DataProvider>");
  return ctx;
}
