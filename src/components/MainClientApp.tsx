"use client";

import React from "react";
import { AppProvider, useApp } from "@/context/AppContext";
import Navbar from "@/components/Navbar";
import ZentroDashboard from "@/components/ZentroDashboard";
import PilotuenKatalogoa from "@/components/PilotuenKatalogoa";
import BehatzaileKontagailua from "@/components/BehatzaileKontagailua";
import AdminKoadroa from "@/components/AdminKoadroa";
import AuthPortal from "@/components/AuthPortal";
import PWAInitializer from "@/components/PWAInitializer";
import ToastContainer from "@/components/ToastContainer";
import { LogOut } from "lucide-react";
import type { Pilotua, Eragilea, Esperimentua, Neurketa, Nudge } from "@/lib/db";
import type { PilotuEmaitzaAgregatua, LiburutegiPilotuEmaitza } from "@/lib/scopedData";
import type { EgunBerekoAbisua } from "@/lib/estatistika";

interface MainClientAppProps {
  initialData?: {
    pilotuak: Pilotua[];
    eragileak: Eragilea[];
    esperimentuak: (Esperimentua & { eragile_izena?: string })[];
    neurketak: Neurketa[];
    nudges: Nudge[];
    pilotuEmaitzak?: PilotuEmaitzaAgregatua[];
    liburutegiEmaitzak?: LiburutegiPilotuEmaitza[];
    egunBerekoAbisuak?: EgunBerekoAbisua[];
    uiTexts?: Record<string, string>;
  };
}

function MainContent() {
  const { currentUser, activeTab, logout, activeEragilea, uiTexts } = useApp();

  // Wall: If user is not authenticated, ONLY render AuthPortal
  if (!currentUser) {
    return <AuthPortal />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-paper text-ink">
      <Navbar />

      <main className="flex-1 pb-8 lg:pb-14">
        {activeTab === "panela" && <ZentroDashboard />}
        {activeTab === "katalogoa" && <PilotuenKatalogoa />}
        {activeTab === "behaketa" && <BehatzaileKontagailua />}
        {activeTab === "admin" && <AdminKoadroa />}
      </main>

      {/* Footer */}
      <footer className="border-t border-line bg-white pt-6 pb-24 lg:pb-6 mt-auto print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-ink-muted">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-ink">{uiTexts.app_title || "Bidean Eragin"}</span>
            <span>•</span>
            <span>{uiTexts.footer_text || "Bagera Euskaltzaleen Elkartea • Euskararen erabilera neurgarria eta praktikoa"}</span>
            {activeEragilea && (
              <>
                <span className="hidden sm:inline">•</span>
                <span className="hidden sm:inline font-semibold text-sea">
                  {activeEragilea.izena}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-4">
            <button
              onClick={logout}
              className="text-terracotta hover:opacity-80 font-semibold flex items-center gap-1 cursor-pointer"
              title="Itxi saioa uneko kontutik"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Itxi saioa</span>
            </button>

            <span>•</span>
            <span className="text-ink-muted">
              Bagera Euskaltzaleen Elkartea
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function MainClientApp({ initialData }: MainClientAppProps) {
  return (
    <AppProvider initialData={initialData}>
      <PWAInitializer />
      <MainContent />
      <ToastContainer />
    </AppProvider>
  );
}
