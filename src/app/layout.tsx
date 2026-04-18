import type { Metadata } from "next";
import "./globals.css";
import Topbar from "@/components/Topbar";
import BottomNav from "@/components/BottomNav";
import { DataProvider } from "@/context/DataContext";

export const metadata: Metadata = {
  title: "Hakora Intelligence",
  description: "Panel de gestión Hakora Cocina",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className="min-h-screen bg-background">
        <DataProvider>
          <Topbar />
          {/* pb-16 on mobile leaves room for the fixed bottom nav */}
          <main className="mx-auto max-w-7xl px-4 md:px-6 py-6 md:py-8 pb-20 md:pb-8">
            {children}
          </main>
          <BottomNav />
        </DataProvider>
      </body>
    </html>
  );
}
