"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronRight, Download, AlertTriangle, RotateCcw } from "lucide-react";
import {
  aldea,
  egunEzohikoak,
  formatAldeaTarteaEu,
  formatDecimalEu,
  formatSignedPuntu,
  gainsakabanaketa,
  laginEraginkorra,
  wilson,
  type AldeaTartea,
  type EgunDatua,
  type Fasea,
} from "@/lib/estatistika";

interface SaioXehakapenGrafikoaProps {
  expIzena: string;
  faseak: Record<Fasea, EgunDatua[]>;
  phi: number;
  isT2Kentzea: boolean;
  t1VsT0: AldeaTartea | null;
  t2VsT0: AldeaTartea | null;
  t2VsT1: AldeaTartea | null;
}

const PHASE_COLORS: Record<Fasea, { stroke: string; fill: string; band: string; label: string }> = {
  T0: { stroke: "#475569", fill: "#475569", band: "rgba(71, 85, 105, 0.12)", label: "T0" },
  T1: { stroke: "#b45309", fill: "#b45309", band: "rgba(180, 83, 9, 0.13)", label: "T1" },
  T2: { stroke: "#0d5c63", fill: "#0d5c63", band: "rgba(13, 92, 99, 0.13)", label: "T2" },
};

export default function SaioXehakapenGrafikoa({
  expIzena,
  faseak,
  phi,
  isT2Kentzea,
  t1VsT0,
  t2VsT0,
  t2VsT1,
}: SaioXehakapenGrafikoaProps) {
  const [techOpen, setTechOpen] = useState(false);
  const [excludedDay, setExcludedDay] = useState<{ fasea: Fasea; data: string } | null>(null);

  const faseKeys: Fasea[] = ["T0", "T1", "T2"];

  // Compute per-phase summaries & unusual days
  const phaseSummaries = faseKeys.map((f) => {
    const days = faseak[f] || [];
    const validDays = days.filter((d) => d.balioduna);
    const x = days.reduce((s, d) => s + d.x, 0);
    const n = days.reduce((s, d) => s + d.n, 0);
    const eff = laginEraginkorra(x, n, phi);
    const wRaw = wilson(x, n);
    const wCorr = wilson(eff.xe, eff.ne);
    const ezohikoak = egunEzohikoak(days, phi);
    const ezohMap = new Map(ezohikoak.map((e) => [e.data, e]));
    return {
      fasea: f,
      days,
      validDays,
      x,
      n,
      pct: n > 0 ? (x / n) * 100 : null,
      ne: eff.ne,
      xe: eff.xe,
      wRaw,
      wCorr,
      ezohikoak,
      ezohMap,
    };
  });

  // Flatten timeline points across phases with non-empty days
  const allPoints: Array<{
    fasea: Fasea;
    day: EgunDatua;
    w: ReturnType<typeof wilson>;
    ezohikoa: boolean;
    z: number | null;
  }> = [];
  for (const ps of phaseSummaries) {
    for (const day of ps.days) {
      const ez = ps.ezohMap.get(day.data);
      allPoints.push({
        fasea: ps.fasea,
        day,
        w: wilson(day.x, day.n),
        ezohikoa: Boolean(ez?.ezohikoa),
        z: ez?.z ?? null,
      });
    }
  }

  // Temporary "Ikusi egun hau gabe" recalculation (NEVER saved to DB)
  const withoutExcludedPreview = React.useMemo(() => {
    if (!excludedDay) return null;
    const filtered: Record<Fasea, EgunDatua[]> = {
      T0: (faseak.T0 || []).filter((d) => !(excludedDay.fasea === "T0" && d.data === excludedDay.data)),
      T1: (faseak.T1 || []).filter((d) => !(excludedDay.fasea === "T1" && d.data === excludedDay.data)),
      T2: (faseak.T2 || []).filter((d) => !(excludedDay.fasea === "T2" && d.data === excludedDay.data)),
    };
    const newPhi = gainsakabanaketa(filtered);
    const sum = (f: Fasea) => ({
      x: filtered[f].reduce((s, d) => s + d.x, 0),
      n: filtered[f].reduce((s, d) => s + d.n, 0),
    });
    const s0 = sum("T0");
    const s1 = sum("T1");
    const s2 = sum("T2");
    const e0 = laginEraginkorra(s0.x, s0.n, newPhi);
    const e1 = laginEraginkorra(s1.x, s1.n, newPhi);
    const e2 = laginEraginkorra(s2.x, s2.n, newPhi);
    const d10 = s0.n > 0 && s1.n > 0 ? aldea(e0.xe, e0.ne, e1.xe, e1.ne) : null;
    const d20 = s0.n > 0 && s2.n > 0 ? aldea(e0.xe, e0.ne, e2.xe, e2.ne) : null;
    const d21 = s1.n > 0 && s2.n > 0 ? aldea(e1.xe, e1.ne, e2.xe, e2.ne) : null;
    const primary = isT2Kentzea ? d10 : d20 || d10;
    return { newPhi, d10, d20, d21, primary };
  }, [excludedDay, faseak, isT2Kentzea]);

  const handleExportCsv = () => {
    const rows: string[][] = [
      [
        "Fasea",
        "Euskaraz",
        "Guztira",
        "Ehunekoa (%)",
        "Egun baliodunak",
        "Phi",
        "Lagin eraginkorra (ne)",
        "Wilson zuzendu gabea (%)",
        "Wilson zuzendua (%)",
      ],
    ];
    for (const ps of phaseSummaries) {
      if (ps.n === 0) continue;
      rows.push([
        ps.fasea,
        String(ps.x),
        String(ps.n),
        ps.pct !== null ? formatDecimalEu(ps.pct) : "—",
        String(ps.validDays.length),
        formatDecimalEu(phi, 3),
        formatDecimalEu(ps.ne, 1),
        ps.wRaw ? `${formatDecimalEu(ps.wRaw.behea * 100)}–${formatDecimalEu(ps.wRaw.goia * 100)}` : "—",
        ps.wCorr ? `${formatDecimalEu(ps.wCorr.behea * 100)}–${formatDecimalEu(ps.wCorr.goia * 100)}` : "—",
      ]);
    }
    rows.push([]);
    rows.push(["Fasea", "Data", "Euskaraz", "Guztira", "Ehunekoa (%)", "Balioduna", "z", "Ezohikoa"]);
    for (const pt of allPoints) {
      rows.push([
        pt.fasea,
        pt.day.data,
        String(pt.day.x),
        String(pt.day.n),
        pt.day.n > 0 ? formatDecimalEu((pt.day.x / pt.day.n) * 100) : "—",
        pt.day.balioduna ? "Bai" : "Ez (<10)",
        pt.z !== null ? formatDecimalEu(pt.z, 2) : "—",
        pt.ezohikoa ? "Bai" : "Ez",
      ]);
    }

    const csv = rows
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(";"))
      .join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `xehetasun-teknikoak-${expIzena.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (allPoints.length === 0) return null;

  // SVG dimensions
  const width = Math.max(460, allPoints.length * 56 + 90);
  const height = 210;
  const padL = 44;
  const padR = 24;
  const padT = 22;
  const padB = 42;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const yScale = (pct: number) => padT + plotH * (1 - Math.max(0, Math.min(100, pct)) / 100);
  const xStep = allPoints.length > 1 ? plotW / (allPoints.length - 1) : 0;
  const xPos = (idx: number) => (allPoints.length === 1 ? padL + plotW / 2 : padL + idx * xStep);

  // Compute x ranges per phase for horizontal phase line & φ-corrected shaded band
  const phaseSpans: Array<{ fasea: Fasea; x1: number; x2: number; pct: number; behea: number; goia: number }> = [];
  for (const ps of phaseSummaries) {
    if (ps.pct === null || !ps.wCorr) continue;
    const indices: number[] = [];
    allPoints.forEach((pt, idx) => {
      if (pt.fasea === ps.fasea) indices.push(idx);
    });
    if (indices.length === 0) continue;
    const firstX = xPos(indices[0]) - 18;
    const lastX = xPos(indices[indices.length - 1]) + 18;
    phaseSpans.push({
      fasea: ps.fasea,
      x1: Math.max(padL - 8, firstX),
      x2: Math.min(width - padR + 8, lastX),
      pct: ps.pct,
      behea: ps.wCorr.behea * 100,
      goia: ps.wCorr.goia * 100,
    });
  }

  const allUnusual = phaseSummaries.flatMap((ps) =>
    ps.ezohikoak.filter((e) => e.ezohikoa).map((e) => ({ ...e, fasea: ps.fasea }))
  );

  return (
    <div className="space-y-4">
      {/* §3.1 Saioz saioko xehakapena grafikoa */}
      <div className="bg-paper/70 rounded-2xl p-4 border border-line">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h5 className="text-xs font-bold text-ink">Saioz saioko bilakaera (eguneko emaitzak)</h5>
            <p className="text-[11px] text-ink-muted">
              Puntu bakoitza egun bat da; itzalak fasearen zalantza-tartea erakusten du. Puntu hutsak: 10 elkarrizketa baino gutxiagoko egunak.
            </p>
          </div>
          <div className="flex items-center gap-3 text-[10px] font-semibold text-ink-muted">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-600 inline-block" /> T0
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-700 inline-block" /> T1
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-[#0d5c63] inline-block" /> T2
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full min-w-[440px] h-auto select-none"
            role="img"
            aria-label="Saioz saioko bilakaera grafikoa"
          >
            {/* Horizontal grid lines */}
            {[0, 25, 50, 75, 100].map((tick) => {
              const y = yScale(tick);
              return (
                <g key={tick}>
                  <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#e7e5e4" strokeDasharray="3 3" />
                  <text x={padL - 8} y={y + 3} textAnchor="end" fontSize="9" fill="#78716c">
                    %{tick}
                  </text>
                </g>
              );
            })}

            {/* Phase φ-corrected shaded bands & horizontal phase averages */}
            {phaseSpans.map((span) => {
              const c = PHASE_COLORS[span.fasea];
              const yTop = yScale(span.goia);
              const yBot = yScale(span.behea);
              const yMid = yScale(span.pct);
              return (
                <g key={span.fasea}>
                  <rect
                    x={span.x1}
                    y={yTop}
                    width={Math.max(8, span.x2 - span.x1)}
                    height={Math.max(2, yBot - yTop)}
                    fill={c.band}
                    rx={4}
                  />
                  <line
                    x1={span.x1}
                    y1={yMid}
                    x2={span.x2}
                    y2={yMid}
                    stroke={c.stroke}
                    strokeWidth={2}
                    strokeDasharray="5 3"
                  />
                </g>
              );
            })}

            {/* Day points & per-day uncorrected Wilson bars */}
            {allPoints.map((pt, idx) => {
              const cx = xPos(idx);
              const pct = pt.day.n > 0 ? (pt.day.x / pt.day.n) * 100 : 0;
              const cy = yScale(pct);
              const c = PHASE_COLORS[pt.fasea];
              const noteText =
                pt.day.oharrak.length > 0 ? `\nOharra: ${pt.day.oharrak.join(" · ")}` : "";
              const tooltip = `${pt.fasea} · ${pt.day.data}: %${formatDecimalEu(pct)} (${pt.day.x}/${pt.day.n})${
                !pt.day.balioduna ? " — 10 elkarrizketa baino gutxiago" : ""
              }${
                pt.ezohikoa
                  ? "\nEzohikoa: Egun honen emaitza fasearen gainerakoetatik urrun dago."
                  : ""
              }${noteText}`;

              return (
                <g key={`${pt.fasea}-${pt.day.data}-${idx}`}>
                  <title>{tooltip}</title>
                  {pt.w && (
                    <>
                      <line
                        x1={cx}
                        y1={yScale(pt.w.goia * 100)}
                        x2={cx}
                        y2={yScale(pt.w.behea * 100)}
                        stroke={c.stroke}
                        strokeWidth={1.5}
                        opacity={pt.day.balioduna ? 0.7 : 0.35}
                      />
                      <line
                        x1={cx - 4}
                        y1={yScale(pt.w.goia * 100)}
                        x2={cx + 4}
                        y2={yScale(pt.w.goia * 100)}
                        stroke={c.stroke}
                        strokeWidth={1.5}
                        opacity={pt.day.balioduna ? 0.7 : 0.35}
                      />
                      <line
                        x1={cx - 4}
                        y1={yScale(pt.w.behea * 100)}
                        x2={cx + 4}
                        y2={yScale(pt.w.behea * 100)}
                        stroke={c.stroke}
                        strokeWidth={1.5}
                        opacity={pt.day.balioduna ? 0.7 : 0.35}
                      />
                    </>
                  )}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={pt.ezohikoa ? 6 : 5}
                    fill={pt.day.balioduna ? c.fill : "#ffffff"}
                    stroke={pt.ezohikoa ? "#dc2626" : c.stroke}
                    strokeWidth={pt.ezohikoa ? 2.5 : 2}
                  />
                  {pt.ezohikoa && (
                    <text
                      x={cx}
                      y={Math.max(12, cy - 10)}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="700"
                      fill="#b91c1c"
                    >
                      Ezohikoa
                    </text>
                  )}
                  <text
                    x={cx}
                    y={height - 22}
                    textAnchor="middle"
                    fontSize="8.5"
                    fill="#57534e"
                  >
                    {pt.day.data.slice(5)}
                  </text>
                  <text
                    x={cx}
                    y={height - 10}
                    textAnchor="middle"
                    fontSize="8"
                    fontWeight="600"
                    fill={c.stroke}
                  >
                    {pt.fasea}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* §5 Xehetasun teknikoak (tolesgarria, lehenetsia: itxita) */}
      <div className="bg-white rounded-2xl border border-line overflow-hidden print:hidden">
        <button
          type="button"
          onClick={() => setTechOpen((v) => !v)}
          className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold text-ink hover:bg-paper/60 transition cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5">
            {techOpen ? <ChevronDown className="w-4 h-4 text-ink-muted" /> : <ChevronRight className="w-4 h-4 text-ink-muted" />}
            Xehetasun teknikoak
          </span>
          <span className="text-[11px] font-medium text-ink-muted">
            {techOpen ? "Ezkutatu" : "Ikusi kalkuluak eta CSVa"}
          </span>
        </button>

        {techOpen && (
          <div className="px-4 pb-4 pt-2 border-t border-line space-y-4 text-xs">
            {/* φ azalpena */}
            <div className="p-3 rounded-xl bg-paper border border-line flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-ink">
                  Gainsakabanaketa (φ): <span className="font-mono">{formatDecimalEu(phi, 2)}</span>
                </p>
                <p className="text-[11px] text-ink-muted mt-0.5">
                  Egunen arteko aldakortasuna zoriak azal dezakeena baino{" "}
                  <strong>{formatDecimalEu(phi, 2)}</strong> aldiz handiagoa da.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-line hover:bg-sand text-ink font-semibold text-[11px] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Esportatu (CSV)
              </button>
            </div>

            {/* Faseen taula teknikoa */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11px] tabular-nums">
                <thead>
                  <tr className="border-b border-line text-[10px] font-bold uppercase text-ink-muted">
                    <th className="pb-2 pr-2">Fasea</th>
                    <th className="pb-2 px-2 text-right">x / n</th>
                    <th className="pb-2 px-2 text-right">%</th>
                    <th className="pb-2 px-2 text-right">Egun baliodunak</th>
                    <th className="pb-2 px-2 text-right">Lagin eraginkorra (ne)</th>
                    <th className="pb-2 px-2 text-right">Wilson zuzendu gabea</th>
                    <th className="pb-2 pl-2 text-right">Wilson zuzendua</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {phaseSummaries
                    .filter((ps) => ps.n > 0)
                    .map((ps) => (
                      <tr key={ps.fasea}>
                        <td className="py-2 pr-2 font-bold text-ink">{ps.fasea}</td>
                        <td className="py-2 px-2 text-right">
                          {ps.x}/{ps.n}
                        </td>
                        <td className="py-2 px-2 text-right font-semibold">
                          {ps.pct !== null ? `%${formatDecimalEu(ps.pct)}` : "—"}
                        </td>
                        <td className="py-2 px-2 text-right">{ps.validDays.length}</td>
                        <td className="py-2 px-2 text-right">{formatDecimalEu(ps.ne, 1)}</td>
                        <td className="py-2 px-2 text-right text-ink-muted">
                          {ps.wRaw
                            ? `%${formatDecimalEu(ps.wRaw.behea * 100)}–%${formatDecimalEu(ps.wRaw.goia * 100)}`
                            : "—"}
                        </td>
                        <td className="py-2 pl-2 text-right font-semibold text-ink">
                          {ps.wCorr
                            ? `%${formatDecimalEu(ps.wCorr.behea * 100)}–%${formatDecimalEu(ps.wCorr.goia * 100)}`
                            : "—"}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>

            {/* Faseen arteko aldeak */}
            <div className="flex flex-wrap gap-3 text-[11px] tabular-nums">
              {t1VsT0 && (
                <div className="px-3 py-1.5 rounded-lg bg-paper border border-line">
                  <span className="font-bold text-ink">T1 − T0:</span>{" "}
                  {formatSignedPuntu(t1VsT0.d * 100)} puntu ({formatAldeaTarteaEu(t1VsT0)})
                </div>
              )}
              {t2VsT0 && (
                <div className="px-3 py-1.5 rounded-lg bg-paper border border-line">
                  <span className="font-bold text-ink">T2 − T0:</span>{" "}
                  {formatSignedPuntu(t2VsT0.d * 100)} puntu ({formatAldeaTarteaEu(t2VsT0)})
                </div>
              )}
              {t2VsT1 && (
                <div className="px-3 py-1.5 rounded-lg bg-paper border border-line">
                  <span className="font-bold text-ink">T2 − T1:</span>{" "}
                  {formatSignedPuntu(t2VsT1.d * 100)} puntu ({formatAldeaTarteaEu(t2VsT1)})
                </div>
              )}
            </div>

            {/* §3.2 Egun ezohikoak eta "Ikusi egun hau gabe" (behin-behinekoa, gordetzen ez dena) */}
            {allUnusual.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-amber-900 inline-flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Egun ezohikoak (|z| &gt; 2)
                  </span>
                  {excludedDay && (
                    <button
                      type="button"
                      onClick={() => setExcludedDay(null)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-900 underline cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Berrezarri
                    </button>
                  )}
                </div>
                <div className="space-y-1.5">
                  {allUnusual.map((u) => {
                    const isSelected =
                      excludedDay?.fasea === u.fasea && excludedDay?.data === u.data;
                    return (
                      <div
                        key={`${u.fasea}-${u.data}`}
                        className="flex flex-wrap items-center justify-between gap-2 bg-white/80 rounded-lg px-2.5 py-1.5 border border-amber-200/70"
                      >
                        <span className="text-[11px] text-ink tabular-nums">
                          <strong>
                            {u.fasea} · {u.data}
                          </strong>
                          : %{formatDecimalEu(u.p * 100)} ({u.x}/{u.n}) · z ={" "}
                          {u.z !== null ? formatSignedPuntu(u.z, 2) : "—"}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setExcludedDay(isSelected ? null : { fasea: u.fasea, data: u.data })
                          }
                          className={`px-2 py-1 rounded-md text-[10px] font-bold border cursor-pointer ${
                            isSelected
                              ? "bg-amber-900 text-white border-amber-900"
                              : "bg-white text-amber-900 border-amber-300 hover:bg-amber-50"
                          }`}
                        >
                          {isSelected ? "Egun hau kanpo (behin-behinean)" : "Ikusi egun hau gabe"}
                        </button>
                      </div>
                    );
                  })}
                </div>
                {excludedDay && withoutExcludedPreview && (
                  <div className="p-2.5 rounded-lg bg-white border border-amber-300 text-[11px] text-ink space-y-1">
                    <p className="font-bold text-amber-900">
                      Behin-behineko emaitza {excludedDay.fasea} ({excludedDay.data}) gabe (ez da gordetzen):
                    </p>
                    <p className="tabular-nums">
                      φ berria: {formatDecimalEu(withoutExcludedPreview.newPhi, 2)}
                      {withoutExcludedPreview.primary && (
                        <>
                          {" · "}Aldea:{" "}
                          <strong>
                            {formatSignedPuntu(withoutExcludedPreview.primary.d * 100)} puntu
                          </strong>{" "}
                          ({formatAldeaTarteaEu(withoutExcludedPreview.primary)})
                        </>
                      )}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
