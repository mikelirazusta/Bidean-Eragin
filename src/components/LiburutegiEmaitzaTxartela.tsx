"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronRight, Download, Layers } from "lucide-react";
import {
  formatAldeaTarteaEu,
  formatDecimalEu,
  formatSignedPuntu,
  ondorioa,
} from "@/lib/estatistika";
import type { LiburutegiKonparazioa, LiburutegiPilotuEmaitza } from "@/lib/scopedData";
import type { Pilotua } from "@/lib/db";

interface Props {
  pilotu: Pilotua;
  emaitza: LiburutegiPilotuEmaitza;
}

function KonparazioBlokea({
  pilotuIzena,
  konp,
}: {
  pilotuIzena: string;
  konp: LiburutegiKonparazioa;
}) {
  const [tokiakOpen, setTokiakOpen] = useState(false);
  const [techOpen, setTechOpen] = useState(false);

  const hasAny = konp.estratuak.length > 0 || konp.kanpoUtzitakoak.length > 0;
  if (!hasAny) return null;

  const mhDiff = konp.mh
    ? { d: konp.mh.rd, behea: konp.mh.behea, goia: konp.mh.goia }
    : null;
  const mhOndorioa = mhDiff ? ondorioa(mhDiff, 10) : null;

  const handleExportCsv = () => {
    const rows: string[][] = [
      ["Pilotua", "Konparazioa", "Tokia", "Egunak (lehen)", "Egunak (bigarren)", "n0", "n1", "ne0", "ne1", "Phi", "RD (puntu)", "Tartea"],
    ];
    for (const s of konp.estratuak) {
      rows.push([
        pilotuIzena,
        konp.etiketa,
        s.etiketa,
        String(s.egun0),
        String(s.egun1),
        String(s.n0),
        String(s.n1),
        formatDecimalEu(s.ne0, 1),
        formatDecimalEu(s.ne1, 1),
        formatDecimalEu(s.phi, 2),
        formatSignedPuntu(s.rd * 100),
        formatAldeaTarteaEu(s.diff),
      ]);
    }
    if (konp.mh) {
      rows.push([]);
      rows.push(["Bateratua (MH)", "RD_MH (puntu)", "Tartea", "Q", "df", "p_Q", "Heterogeneoa", "Mendekotasuna"]);
      rows.push([
        konp.etiketa,
        formatSignedPuntu(konp.mh.rd * 100),
        mhDiff ? formatAldeaTarteaEu(mhDiff) : "—",
        formatDecimalEu(konp.mh.q, 3),
        String(konp.mh.df),
        formatDecimalEu(konp.mh.pQ, 4),
        konp.mh.heterogeneoa ? "Bai" : "Ez",
        konp.mendekotasuna ? "Bai" : "Ez",
      ]);
    }
    if (konp.kanpoUtzitakoak.length > 0) {
      rows.push([]);
      rows.push(["Kanpo utzitako estratuak", "Arrazoia"]);
      for (const k of konp.kanpoUtzitakoak) {
        rows.push([k.etiketa, k.arrazoia]);
      }
    }
    const csv = rows
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";"))
      .join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `liburutegia-${pilotuIzena.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${konp.mota.toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-paper/70 rounded-xl p-4 border border-line space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-ink">
          {konp.etiketa} · {konp.estratuak.length} tokitan probatua
        </span>
      </div>

      {/* §4.5 Emaitza bateratua / heterogeneotasuna / gutxieneko muga */}
      {konp.bateratuaErakutsi && konp.mh && mhDiff && mhOndorioa ? (
        <div className="space-y-1.5">
          <p className="text-xs sm:text-sm text-ink leading-relaxed tabular-nums">
            Esku-hartzearekin, euskararen erabilera{" "}
            <strong
              className={
                konp.mh.rd > 0 ? "text-euskara" : konp.mh.rd < 0 ? "text-terracotta" : "text-ink"
              }
            >
              {formatSignedPuntu(konp.mh.rd * 100)} puntu
            </strong>{" "}
            aldatu da batez beste ({formatAldeaTarteaEu(mhDiff)}).
          </p>
          <p className="text-xs text-ink-muted">{mhOndorioa.testua}</p>
          {konp.mendekotasuna && (
            <p className="text-[11px] italic text-amber-900">
              Toki hauek egun berean neurtu dira; emaitza bateratuak zalantza handiagoa izan dezake.
            </p>
          )}
        </div>
      ) : konp.mh && konp.mh.heterogeneoa ? (
        <p className="text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          Eragina tokiaren arabera aldatzen da. Ikusi toki bakoitza bere aldetik.
        </p>
      ) : (
        <p className="text-xs text-ink-muted">
          Oraindik ez dago toki nahikorik emaitza bateratua ateratzeko (gutxienez 2 toki baliodun eta datu nahikoa behar dira).
        </p>
      )}

      {/* Botoiak: Ikusi toki bakoitza + Xehetasun teknikoak */}
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button
          type="button"
          onClick={() => setTokiakOpen((v) => !v)}
          className="inline-flex items-center gap-1 text-xs font-bold text-sea hover:underline cursor-pointer"
        >
          {tokiakOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          Ikusi toki bakoitza ({konp.estratuak.length + konp.kanpoUtzitakoak.length})
        </button>

        <button
          type="button"
          onClick={() => setTechOpen((v) => !v)}
          className="inline-flex items-center gap-1 text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer"
        >
          {techOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          Xehetasun teknikoak
        </button>
      </div>

      {/* Toki bakoitzaren xehakapena */}
      {tokiakOpen && (
        <div className="pt-2 border-t border-line/70 space-y-1.5 text-xs">
          {konp.estratuak.map((s) => (
            <div
              key={s.esperimentu_id}
              className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-lg px-3 py-2 border border-line/80 tabular-nums"
            >
              <div>
                <span className="font-bold text-ink">{s.etiketa}</span>
                <span className="text-[11px] text-ink-muted ml-2">
                  %{formatDecimalEu(s.p0 * 100)} → %{formatDecimalEu(s.p1 * 100)} ({s.egun0}+{s.egun1} egun baliodun)
                </span>
              </div>
              <span
                className={`font-bold ${
                  s.rd > 0 ? "text-euskara" : s.rd < 0 ? "text-terracotta" : "text-ink"
                }`}
              >
                {formatSignedPuntu(s.rd * 100)} puntu ({formatAldeaTarteaEu(s.diff)})
              </span>
            </div>
          ))}
          {konp.kanpoUtzitakoak.map((k) => (
            <div
              key={k.esperimentu_id}
              className="flex items-center justify-between gap-2 bg-sand/50 rounded-lg px-3 py-1.5 border border-line/60 text-[11px] text-ink-muted"
            >
              <span className="font-medium">{k.etiketa}</span>
              <span>kanpo utzita ({k.arrazoia})</span>
            </div>
          ))}
        </div>
      )}

      {/* §5 Xehetasun teknikoak (Liburutegia) */}
      {techOpen && (
        <div className="pt-2 border-t border-line/70 space-y-2.5 text-[11px] tabular-nums">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5 text-ink-muted">
              <p>
                Estratu baliodunak: <strong className="text-ink">{konp.estratuak.length}</strong> · Σne:{" "}
                <strong className="text-ink">{formatDecimalEu(konp.sumNe0, 1)}</strong> /{" "}
                <strong className="text-ink">{formatDecimalEu(konp.sumNe1, 1)}</strong>
              </p>
              {konp.mh && (
                <p>
                  Mantel-Haenszel RD_MH:{" "}
                  <strong className="text-ink">
                    {formatSignedPuntu(konp.mh.rd * 100)} puntu
                  </strong>{" "}
                  ({mhDiff ? formatAldeaTarteaEu(mhDiff) : "—"}) · Q ={" "}
                  <strong className="text-ink">{formatDecimalEu(konp.mh.q, 3)}</strong> (df ={" "}
                  {konp.mh.df}, p_Q = {formatDecimalEu(konp.mh.pQ, 3)})
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-line hover:bg-sand text-ink font-semibold cursor-pointer"
            >
              <Download className="w-3 h-3" />
              Esportatu (CSV)
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function LiburutegiEmaitzaTxartela({ pilotu, emaitza }: Props) {
  const hasT1T0 =
    emaitza.t1_t0.estratuak.length > 0 || emaitza.t1_t0.kanpoUtzitakoak.length > 0;
  const hasT2T1 =
    emaitza.t2_t1 &&
    (emaitza.t2_t1.estratuak.length > 0 || emaitza.t2_t1.kanpoUtzitakoak.length > 0);

  if (!hasT1T0 && !hasT2T1) return null;

  return (
    <div className="bg-white rounded-2xl p-5 border border-line shadow-2xs space-y-3">
      <div className="flex items-center gap-2">
        <Layers className="w-4 h-4 text-euskara shrink-0" />
        <h4 className="font-bold text-sm text-ink">{pilotu.izena}</h4>
        <span className="text-[11px] text-ink-muted">· {pilotu.mota}</span>
      </div>
      {hasT1T0 && <KonparazioBlokea pilotuIzena={pilotu.izena} konp={emaitza.t1_t0} />}
      {hasT2T1 && emaitza.t2_t1 && (
        <KonparazioBlokea pilotuIzena={pilotu.izena} konp={emaitza.t2_t1} />
      )}
    </div>
  );
}
