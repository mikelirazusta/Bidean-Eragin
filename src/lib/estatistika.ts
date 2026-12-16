export type Fasea = "T0" | "T1" | "T2";

export interface WilsonTartea {
  p: number;
  behea: number;
  goia: number;
}

export interface AldeaTartea {
  d: number;
  behea: number;
  goia: number;
}

export type OndorioKodea = "zoria" | "txikia" | "argia" | "jaitsiera";

export interface OndorioEmaitza {
  kodea: OndorioKodea;
  testua: string;
}

export interface Protokoloa {
  asteko_egunak: number[]; // 0 = igandea ... 6 = larunbata
  ordu_hasiera: string; // "HH:MM"
  ordu_amaiera: string; // "HH:MM"
  iraupena_min: number;
  tolerantzia_min: number;
}

export type NeurketaEgoeraMota = "osoa" | "lagin_txikia" | "protokolotik_kanpo";

export interface NeurketaEgoeraEmaitza {
  osoa: boolean;
  laginTxikia: boolean;
  protokolotikKanpo: boolean;
  etiketak: NeurketaEgoeraMota[];
  n: number;
}

export interface SemaforoEmaitza {
  kolorea: "gorria" | "horia" | "berdea";
  osoaKopurua: number;
  saioGutxienekoa: number;
  malda: number | null;
  aldakortasuna: number | null;
  pct: number | null;
  totalN: number;
  mezua: string;
}

export interface EgunDatua {
  data: string; // YYYY-MM-DD
  x: number;
  n: number;
  balioduna: boolean; // n >= 10
  saioKopurua: number;
  oharrak: string[];
}

export interface BakarkakoSemaforoEmaitza {
  kolorea: "gorria" | "horia" | "berdea";
  egunBaliodunak: number;
  egunGutxienekoa: number;
  totalN: number;
  faseNGutxienekoa: number;
  ne: number;
  phi: number;
  mezua: string;
}

export interface EgunEzohikoaEmaitza {
  data: string;
  x: number;
  n: number;
  p: number;
  z: number | null;
  ezohikoa: boolean;
  oharrak: string[];
}

export interface EgunBerekoAbisua {
  data: string;
  gune_taldea: string;
  fasea: Fasea;
  entitateak: Array<{ id: string; izena: string; z: number }>;
  stoufferZ: number;
  mezua: string;
}

export interface MantelHaenszelEmaitza {
  rd: number;
  behea: number;
  goia: number;
  q: number;
  df: number;
  pQ: number;
  heterogeneoa: boolean;
  kontrakoEmaitzak: boolean;
  estratuRdak: number[];
}

export const EGUN_BALIODUN_N_MIN = 10;
export const LIBURUTEGI_EGUN_MIN = 2;
export const LIBURUTEGI_FASE_N_MIN = 30;
export const LIBURUTEGI_FASE_NE_MIN = 25;
export const LIBURUTEGI_ESTRATU_MIN = 2;
export const LIBURUTEGI_BATURA_NE_MIN = 80;

/**
 * %95eko Wilson tartea. x = euskaraz, n = guztira (zenbaki ez-osoak onartzen ditu).
 * 0-1 eskalan itzultzen du. n <= 0 bada, null itzultzen du.
 */
export function wilson(x: number, n: number, z = 1.96): WilsonTartea | null {
  if (!Number.isFinite(n) || !Number.isFinite(x) || n <= 0) {
    return null;
  }
  const safeX = Math.max(0, Math.min(x, n));
  const p = safeX / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const zentroa = (p + z2 / (2 * n)) / denom;
  const inner = Math.max(0, (p * (1 - p)) / n + z2 / (4 * n * n));
  const marjina = (z * Math.sqrt(inner)) / denom;
  return {
    p,
    behea: Math.max(0, zentroa - marjina),
    goia: Math.min(1, zentroa + marjina),
  };
}

/**
 * Wilson tartearen erdia puntu portzentualetan (0-100 eskalan).
 */
export function wilsonMarjinaPuntu(x: number, n: number, z = 1.96): number {
  const w = wilson(x, n, z);
  if (!w) return 0;
  return ((w.goia - w.behea) / 2) * 100;
}

/**
 * Bi faseren arteko aldea (p1 - p0) eta bere %95eko tartea, Newcombe metodoa.
 * 0-1 eskalan itzultzen du.
 */
export function aldea(x0: number, n0: number, x1: number, n1: number, z = 1.96): AldeaTartea {
  const w0 = wilson(x0, n0, z);
  const w1 = wilson(x1, n1, z);
  if (!w0 || !w1) {
    return { d: 0, behea: 0, goia: 0 };
  }
  const d = w1.p - w0.p;
  const behea = d - Math.sqrt((w1.p - w1.behea) ** 2 + (w0.goia - w0.p) ** 2);
  const goia = d + Math.sqrt((w1.goia - w1.p) ** 2 + (w0.p - w0.behea) ** 2);
  return { d, behea, goia };
}

/**
 * Ondorio-esaldia Newcombe/MH aldearen eta xedearen (puntu portzentualetan) arabera.
 */
export function ondorioa(a: AldeaTartea, xede_pp: number): OndorioEmaitza {
  if (a.behea <= 0 && 0 <= a.goia) {
    return {
      kodea: "zoria",
      testua: "Aldea zoriz azal daiteke. Oraindik ez dakigu esku-hartzeak eragin duen. Neurtu gehiago.",
    };
  }
  if (a.goia < 0) {
    return {
      kodea: "jaitsiera",
      testua: "Erabilera jaitsi egin da.",
    };
  }
  const dPuntu = a.d * 100;
  if (a.behea > 0 && dPuntu < xede_pp) {
    return {
      kodea: "txikia",
      testua: `Igoera badago, baina zuen xedea (+${xede_pp} puntu) baino txikiagoa da.`,
    };
  }
  return {
    kodea: "argia",
    testua: "Aldea argia da eta zuen xedea betetzen du.",
  };
}

/**
 * Egun bereko saioak batzen ditu (YYYY-MM-DD gakoaren arabera).
 * Egun balioduna: n >= 10 (muga global finkoa).
 */
export function egunakBatu(
  neurketak: Array<{
    euskaraz_count: number;
    erdaraz_count: number;
    elebi_count: number;
    aldaketa_count?: number;
    data_ordu: string;
    hasiera_ordu?: string | null;
    oharra?: string | null;
  }>
): EgunDatua[] {
  const byDate = new Map<string, EgunDatua>();
  for (const item of neurketak) {
    const rawDate = item.hasiera_ordu || item.data_ordu || "";
    const data = rawDate.slice(0, 10) || "ezezaguna";
    const x = (item.euskaraz_count || 0) + (item.aldaketa_count || 0);
    const n = x + (item.erdaraz_count || 0) + (item.elebi_count || 0);
    const existing = byDate.get(data);
    const oharraTrim = (item.oharra || "").trim();
    if (existing) {
      existing.x += x;
      existing.n += n;
      existing.saioKopurua += 1;
      existing.balioduna = existing.n >= EGUN_BALIODUN_N_MIN;
      if (oharraTrim) existing.oharrak.push(oharraTrim);
    } else {
      byDate.set(data, {
        data,
        x,
        n,
        balioduna: n >= EGUN_BALIODUN_N_MIN,
        saioKopurua: 1,
        oharrak: oharraTrim ? [oharraTrim] : [],
      });
    }
  }
  return Array.from(byDate.values()).sort((a, b) => a.data.localeCompare(b.data));
}

/**
 * Fase bateko egun baliodunen (n >= 10) Pearson chi-karratua eta askatasun-graduak.
 */
export function saioenChi2(egunak: { x: number; n: number }[]): { chi2: number; df: number } {
  const baliodunak = egunak.filter((e) => Number.isFinite(e.n) && e.n >= EGUN_BALIODUN_N_MIN);
  if (baliodunak.length <= 1) {
    return { chi2: 0, df: 0 };
  }
  const totalX = baliodunak.reduce((s, e) => s + Math.max(0, Math.min(e.x, e.n)), 0);
  const totalN = baliodunak.reduce((s, e) => s + e.n, 0);
  const df = baliodunak.length - 1;
  if (totalN <= 0) {
    return { chi2: 0, df };
  }
  const p = totalX / totalN;
  if (p <= 0 || p >= 1) {
    return { chi2: 0, df };
  }
  let chi2 = 0;
  for (const e of baliodunak) {
    const safeX = Math.max(0, Math.min(e.x, e.n));
    const expected = e.n * p;
    const denom = e.n * p * (1 - p);
    if (denom > 0) {
      chi2 += ((safeX - expected) ** 2) / denom;
    }
  }
  return { chi2: Number.isFinite(chi2) ? chi2 : 0, df };
}

/**
 * Esperimentu baten gainsakabanaketa-faktorea (φ), fase guztietako chi2 eta df batuta.
 * Σdf < 2 bada -> 1. Beti [1, 10] tartean.
 */
export function gainsakabanaketa(faseak: Record<Fasea, { x: number; n: number }[]>): number {
  const keys: Fasea[] = ["T0", "T1", "T2"];
  let totalChi2 = 0;
  let totalDf = 0;
  for (const k of keys) {
    const res = saioenChi2(faseak[k] || []);
    totalChi2 += res.chi2;
    totalDf += res.df;
  }
  if (totalDf < 2) return 1;
  const rawPhi = totalChi2 / totalDf;
  if (!Number.isFinite(rawPhi)) return 1;
  return Math.min(10, Math.max(1, rawPhi));
}

/**
 * Lagin eraginkorra gainsakabanaketa-faktorearekin (φ).
 */
export function laginEraginkorra(
  x: number,
  n: number,
  phi: number
): { xe: number; ne: number } {
  const safePhi = Number.isFinite(phi) && phi >= 1 ? phi : 1;
  return {
    xe: x / safePhi,
    ne: n / safePhi,
  };
}

/**
 * Bakarkako semaforoa (§2): ebaluazio-ordena esplizitua Gorria > Horia > Berdea.
 * Kausa bat baino gehiago badago, lehenengoa ordena honetan: egunak -> elkarrizketak -> ne.
 */
export function bakarkakoSemaforoa(params: {
  fasea: Fasea;
  egunBaliodunak: number;
  totalN: number;
  phi: number;
  egunGutxienekoa?: number;
  faseNGutxienekoa?: number;
}): BakarkakoSemaforoEmaitza {
  const egunMin = params.egunGutxienekoa ?? 3;
  const faseNMin = params.faseNGutxienekoa ?? 60;
  const safePhi = Number.isFinite(params.phi) && params.phi >= 1 ? params.phi : 1;
  const ne = params.totalN / safePhi;

  if (params.egunBaliodunak < egunMin) {
    const falta = egunMin - params.egunBaliodunak;
    const faltaTestua = falta === 1 ? "egun bat gehiago" : `${falta} egun gehiago`;
    return {
      kolorea: "gorria",
      egunBaliodunak: params.egunBaliodunak,
      egunGutxienekoa: egunMin,
      totalN: params.totalN,
      faseNGutxienekoa: faseNMin,
      ne,
      phi: safePhi,
      mezua: `${params.fasea}: ${params.egunBaliodunak} egun baliodun bakarrik. Neurtu gutxienez ${faltaTestua}.`,
    };
  }

  if (params.totalN < faseNMin) {
    return {
      kolorea: "gorria",
      egunBaliodunak: params.egunBaliodunak,
      egunGutxienekoa: egunMin,
      totalN: params.totalN,
      faseNGutxienekoa: faseNMin,
      ne,
      phi: safePhi,
      mezua: `${params.fasea}: ${params.totalN} elkarrizketa. Neurtu gehiago (gutxienez ${faseNMin}).`,
    };
  }

  if (ne < 40) {
    return {
      kolorea: "gorria",
      egunBaliodunak: params.egunBaliodunak,
      egunGutxienekoa: egunMin,
      totalN: params.totalN,
      faseNGutxienekoa: faseNMin,
      ne,
      phi: safePhi,
      mezua: `${params.fasea}: datu-oinarri eraginkorra txikiegia da oraindik. Neurtu gehiago.`,
    };
  }

  if (safePhi > 2) {
    return {
      kolorea: "horia",
      egunBaliodunak: params.egunBaliodunak,
      egunGutxienekoa: egunMin,
      totalN: params.totalN,
      faseNGutxienekoa: faseNMin,
      ne,
      phi: safePhi,
      mezua:
        "Egun batetik bestera emaitzak asko aldatzen dira. Neurtu egun gehiagotan, egun berezi batek ondorioa alda ez dezan.",
    };
  }

  return {
    kolorea: "berdea",
    egunBaliodunak: params.egunBaliodunak,
    egunGutxienekoa: egunMin,
    totalN: params.totalN,
    faseNGutxienekoa: faseNMin,
    ne,
    phi: safePhi,
    mezua: "",
  };
}

/**
 * Konparazio baten (adib. T1 − T0) semaforoa = bi faseen kolorerik txarrena (Gorria > Horia > Berdea).
 */
export function konparazioSemaforoa(
  sA: BakarkakoSemaforoEmaitza,
  sB: BakarkakoSemaforoEmaitza
): { kolorea: "gorria" | "horia" | "berdea"; mezua: string } {
  const rank = { gorria: 3, horia: 2, berdea: 1 };
  if (rank[sA.kolorea] >= rank[sB.kolorea]) {
    return { kolorea: sA.kolorea, mezua: sA.mezua };
  }
  return { kolorea: sB.kolorea, mezua: sB.mezua };
}

/**
 * Egun jakin baten z balioa faseko gainerako egun baliodunekiko (§3.2 eta §3.3).
 */
export function egunZBalioa(
  egunBaliodunak: { x: number; n: number }[],
  index: number,
  phi: number
): number | null {
  if (index < 0 || index >= egunBaliodunak.length) return null;
  const target = egunBaliodunak[index];
  if (!target || target.n <= 0) return null;

  let xOther = 0;
  let nOther = 0;
  for (let j = 0; j < egunBaliodunak.length; j++) {
    if (j === index) continue;
    xOther += Math.max(0, Math.min(egunBaliodunak[j].x, egunBaliodunak[j].n));
    nOther += egunBaliodunak[j].n;
  }
  if (nOther <= 0) return null;

  const xi = Math.max(0, Math.min(target.x, target.n));
  const ni = target.n;
  const totalN = ni + nOther;
  const p = (xi + xOther) / totalN;
  if (p <= 0 || p >= 1) return 0;

  const safePhi = Number.isFinite(phi) && phi >= 1 ? phi : 1;
  const pi = xi / ni;
  const pOther = xOther / nOther;
  const denom = Math.sqrt(p * (1 - p) * safePhi * (1 / ni + 1 / nOther));
  if (!Number.isFinite(denom) || denom <= 0) return 0;
  const z = (pi - pOther) / denom;
  return Number.isFinite(z) ? z : 0;
}

/**
 * Fase bateko egun ezohikoak detektatzen ditu (§3.2, >= 3 egun baliodun dituenean).
 * |z| > 2 -> ezohikoa = true.
 */
export function egunEzohikoak(
  egunak: EgunDatua[],
  phi: number
): EgunEzohikoaEmaitza[] {
  const baliodunak = egunak.filter((e) => e.balioduna && e.n >= EGUN_BALIODUN_N_MIN);
  const canFlag = baliodunak.length >= 3;
  return baliodunak.map((e, idx) => {
    const z = baliodunak.length >= 2 ? egunZBalioa(baliodunak, idx, phi) : null;
    return {
      data: e.data,
      x: e.x,
      n: e.n,
      p: e.n > 0 ? e.x / e.n : 0,
      z,
      ezohikoa: canFlag && z !== null && Math.abs(z) > 2,
      oharrak: e.oharrak,
    };
  });
}

/**
 * Egun bereko efektua gune-talde bereko entitateen artean (§3.3).
 */
export function egunBerekoEfektua(
  entitateak: Array<{
    id: string;
    izena: string;
    gune_taldea?: string | null;
    phi: number;
    faseak: Record<Fasea, EgunDatua[]>;
  }>
): EgunBerekoAbisua[] {
  const byGroup = new Map<string, typeof entitateak>();
  for (const ent of entitateak) {
    const g = (ent.gune_taldea || "").trim();
    if (!g) continue;
    const arr = byGroup.get(g) || [];
    arr.push(ent);
    byGroup.set(g, arr);
  }

  const abisuak: EgunBerekoAbisua[] = [];
  const faseKeys: Fasea[] = ["T0", "T1", "T2"];

  for (const [guneTaldea, members] of byGroup.entries()) {
    if (members.length < 2) continue;

    for (const fasea of faseKeys) {
      // Map date -> list of { id, izena, z }
      const byDate = new Map<string, Array<{ id: string; izena: string; z: number }>>();

      for (const ent of members) {
        const validDays = (ent.faseak[fasea] || []).filter(
          (d) => d.balioduna && d.n >= EGUN_BALIODUN_N_MIN
        );
        if (validDays.length < 2) continue;

        validDays.forEach((day, idx) => {
          const z = egunZBalioa(validDays, idx, ent.phi);
          if (z === null || !Number.isFinite(z)) return;
          const list = byDate.get(day.data) || [];
          list.push({ id: ent.id, izena: ent.izena, z });
          byDate.set(day.data, list);
        });
      }

      for (const [data, entries] of byDate.entries()) {
        if (entries.length < 2) continue;
        const allPos = entries.every((e) => e.z > 0);
        const allNeg = entries.every((e) => e.z < 0);
        if (!allPos && !allNeg) continue;
        if (!entries.every((e) => Math.abs(e.z) >= 0.5)) continue;

        const sumZ = entries.reduce((s, e) => s + e.z, 0);
        const stoufferZ = sumZ / Math.sqrt(entries.length);
        if (Math.abs(stoufferZ) < 1.65) continue;

        const izenak = entries.map((e) => e.izena).join(" eta ");
        abisuak.push({
          data,
          gune_taldea: guneTaldea,
          fasea,
          entitateak: entries,
          stoufferZ,
          mezua: `${data}: ${izenak} batera aldatu dira. Egunak berak eragin dezake (eguraldia, jaiegunak, jende asko…).`,
        });
      }
    }
  }

  return abisuak.sort((a, b) => b.data.localeCompare(a.data));
}

/**
 * Log-gamma funtzioa (Lanczos hurbilketa, 1e-13 doitasuna).
 */
function logGamma(z: number): number {
  const p = [
    676.5203681218851,
    -1259.1392167224028,
    771.3234287776531,
    -176.6150291621406,
    12.507343278686905,
    -0.13857109526572012,
    9.984369578019572e-6,
    1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  }
  const zm = z - 1;
  let x = 0.9999999999998099;
  for (let i = 0; i < p.length; i++) {
    x += p[i] / (zm + i + 1);
  }
  const t = zm + p.length - 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (zm + 0.5) * Math.log(t) - t + Math.log(x);
}

/**
 * Chi-karratu banaketaren goiko buztana: Q_γ(df/2, q/2) (§4.3).
 * Serie-garapena x < a + 1 denean, zatiki jarraitua (Lentz) bestela.
 */
export function chi2pBalioa(q: number, df: number): number {
  if (!Number.isFinite(q) || !Number.isFinite(df) || q <= 0 || df <= 0) {
    return 1;
  }
  const a = df / 2;
  const x = q / 2;
  const gln = logGamma(a);
  const EPS = 1e-12;
  const FPMIN = 1e-300;
  const MAX_IT = 200;

  if (x < a + 1) {
    // Lower incomplete gamma P(a, x) via series
    let ap = a;
    let sum = 1 / a;
    let del = sum;
    for (let n = 1; n <= MAX_IT; n++) {
      ap += 1;
      del *= x / ap;
      sum += del;
      if (Math.abs(del) < Math.abs(sum) * EPS) break;
    }
    const lowerP = sum * Math.exp(-x + a * Math.log(x) - gln);
    const upperQ = 1 - lowerP;
    return Number.isFinite(upperQ) ? Math.min(1, Math.max(0, upperQ)) : 1;
  }

  // Upper incomplete gamma Q(a, x) via modified Lentz continued fraction
  let b = x + 1 - a;
  let c = 1 / FPMIN;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i <= MAX_IT; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = b + an / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  const upperQ = Math.exp(-x + a * Math.log(x) - gln) * h;
  return Number.isFinite(upperQ) ? Math.min(1, Math.max(0, upperQ)) : 0;
}

/**
 * Mantel-Haenszel arrisku-diferentzia estratifikatua eta heterogeneotasun-testa (§4.2, §4.3).
 */
export function mantelHaenszelRD(
  estratuak: Array<{ x0: number; n0: number; x1: number; n1: number }>
): MantelHaenszelEmaitza | null {
  const valid = estratuak.filter(
    (s) => Number.isFinite(s.n0) && Number.isFinite(s.n1) && s.n0 > 0 && s.n1 > 0
  );
  if (valid.length === 0) return null;

  let numSum = 0;
  let wSum = 0;
  let varNumSum = 0;
  const vList: number[] = [];
  const rdList: number[] = [];
  let hasClearIncrease = false;
  let hasClearDecrease = false;

  for (const s of valid) {
    const x0 = Math.max(0, Math.min(s.x0, s.n0));
    const x1 = Math.max(0, Math.min(s.x1, s.n1));
    const Nk = s.n0 + s.n1;
    const wk = (s.n0 * s.n1) / Nk;
    const p0Tilde = (x0 + 0.5) / (s.n0 + 1);
    const p1Tilde = (x1 + 0.5) / (s.n1 + 1);
    const vk = (p1Tilde * (1 - p1Tilde)) / s.n1 + (p0Tilde * (1 - p0Tilde)) / s.n0;
    const rdk = x1 / s.n1 - x0 / s.n0;

    numSum += (x1 * s.n0 - x0 * s.n1) / Nk;
    wSum += wk;
    varNumSum += wk * wk * vk;
    vList.push(vk);
    rdList.push(rdk);

    const diff = aldea(x0, s.n0, x1, s.n1);
    if (diff.behea > 0) hasClearIncrease = true;
    if (diff.goia < 0) hasClearDecrease = true;
  }

  if (wSum <= 0) return null;

  const rd = numSum / wSum;
  const variance = varNumSum / (wSum * wSum);
  const se = Math.sqrt(Math.max(0, variance));
  const behea = rd - 1.96 * se;
  const goia = rd + 1.96 * se;

  const df = valid.length - 1;
  let q = 0;
  if (df > 0) {
    for (let i = 0; i < valid.length; i++) {
      if (vList[i] > 0) {
        q += ((rdList[i] - rd) ** 2) / vList[i];
      }
    }
  }
  const pQ = df > 0 ? chi2pBalioa(q, df) : 1;
  const kontrakoEmaitzak = hasClearIncrease && hasClearDecrease;
  const heterogeneoa = (df > 0 && pQ < 0.1) || kontrakoEmaitzak;

  return {
    rd,
    behea,
    goia,
    q: Number.isFinite(q) ? q : 0,
    df,
    pQ,
    heterogeneoa,
    kontrakoEmaitzak,
    estratuRdak: rdList,
  };
}

/**
 * Formateatu zenbakia euskal hamartar komarekin (adib. 21,4).
 */
export function formatDecimalEu(val: number, decimals = 1): string {
  return val.toFixed(decimals).replace(".", ",");
}

/**
 * Formateatu zeinudun aldea puntutan (adib. +13,5 edo −1,5).
 */
export function formatSignedPuntu(val: number, decimals = 1): string {
  const abs = Math.abs(val).toFixed(decimals).replace(".", ",");
  if (val > 0) return `+${abs}`;
  if (val < 0) return `−${abs}`;
  return abs;
}

/**
 * Formateatu tartearen muturrak euskaraz (adib. "−1,5etik +26,3ra").
 */
export function formatAldeaTarteaEu(a: AldeaTartea, decimals = 1): string {
  const low = formatSignedPuntu(a.behea * 100, decimals);
  const high = formatSignedPuntu(a.goia * 100, decimals);
  return `${low}etik ${high}ra`;
}

/**
 * Parseatu protokoloa JSON kate batetik modu seguruan.
 */
export function parseProtokoloa(protokoloaJson?: string | null): Protokoloa | null {
  if (!protokoloaJson) return null;
  try {
    const p = JSON.parse(protokoloaJson);
    if (!p || typeof p !== "object") return null;
    return {
      asteko_egunak: Array.isArray(p.asteko_egunak) ? p.asteko_egunak.map(Number) : [],
      ordu_hasiera: String(p.ordu_hasiera || ""),
      ordu_amaiera: String(p.ordu_amaiera || ""),
      iraupena_min: Number(p.iraupena_min || 30),
      tolerantzia_min: Number(p.tolerantzia_min ?? 60),
    };
  } catch {
    return null;
  }
}

export function isDateInProtokoloa(dateInput: Date | string, protokoloa: Protokoloa | null): boolean {
  if (!protokoloa) return true;
  const dt = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (isNaN(dt.getTime())) return true;

  if (protokoloa.asteko_egunak.length > 0 && !protokoloa.asteko_egunak.includes(dt.getDay())) {
    return false;
  }

  if (protokoloa.ordu_hasiera && protokoloa.ordu_amaiera) {
    const [h1, m1] = protokoloa.ordu_hasiera.split(":").map(Number);
    const [h2, m2] = protokoloa.ordu_amaiera.split(":").map(Number);
    if (!isNaN(h1) && !isNaN(h2)) {
      const tol = Number(protokoloa.tolerantzia_min ?? 60);
      const mins = dt.getHours() * 60 + dt.getMinutes();
      const startMins = h1 * 60 + (m1 || 0) - tol;
      const endMins = h2 * 60 + (m2 || 0) + tol;
      if (mins < startMins || mins > endMins) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Neurketa baten egoera kalkulatua (ez da datu-basean gordetzen).
 */
export function neurketaEgoera(
  neurketa: {
    euskaraz_count: number;
    erdaraz_count: number;
    elebi_count: number;
    aldaketa_count?: number;
    data_ordu: string;
    hasiera_ordu?: string | null;
  },
  options?: {
    nGutxienekoa?: number;
    protokoloa?: Protokoloa | null;
  }
): NeurketaEgoeraEmaitza {
  const nMin = options?.nGutxienekoa ?? 20;
  const protokoloa = options?.protokoloa ?? null;
  const n =
    (neurketa.euskaraz_count || 0) +
    (neurketa.aldaketa_count || 0) +
    (neurketa.erdaraz_count || 0) +
    (neurketa.elebi_count || 0);

  const laginTxikia = n < nMin;
  const refDate = neurketa.hasiera_ordu || neurketa.data_ordu;
  const protokolotikKanpo = protokoloa ? !isDateInProtokoloa(refDate, protokoloa) : false;

  const etiketak: NeurketaEgoeraMota[] = [];
  if (laginTxikia) etiketak.push("lagin_txikia");
  if (protokolotikKanpo) etiketak.push("protokolotik_kanpo");
  if (etiketak.length === 0) etiketak.push("osoa");

  return {
    osoa: !laginTxikia && !protokolotikKanpo,
    laginTxikia,
    protokolotikKanpo,
    etiketak,
    n,
  };
}

/**
 * Fase baten semaforoa kalkulatzen du azken `saioGutxienekoa` saio osoekin
 * (T0 oinarri-lerroa T1 hasteko prest dagoen jakiteko).
 */
export function faseSemaforoa(
  phaseNeurketak: Array<{
    euskaraz_count: number;
    erdaraz_count: number;
    elebi_count: number;
    aldaketa_count?: number;
    data_ordu: string;
    hasiera_ordu?: string | null;
  }>,
  fasea: "T0" | "T1" | "T2",
  options?: {
    nGutxienekoa?: number;
    saioGutxienekoa?: number;
    protokoloa?: Protokoloa | null;
  }
): SemaforoEmaitza {
  const nMin = options?.nGutxienekoa ?? 20;
  const saioMin = options?.saioGutxienekoa ?? 4;
  const protokoloa = options?.protokoloa ?? null;

  const totalEusk = phaseNeurketak.reduce(
    (s, n) => s + (n.euskaraz_count || 0) + (n.aldaketa_count || 0),
    0
  );
  const totalN = phaseNeurketak.reduce(
    (s, n) =>
      s +
      (n.euskaraz_count || 0) +
      (n.aldaketa_count || 0) +
      (n.erdaraz_count || 0) +
      (n.elebi_count || 0),
    0
  );
  const pct = totalN > 0 ? Math.round((totalEusk / totalN) * 1000) / 10 : null;

  const osoaList = phaseNeurketak
    .filter((n) => neurketaEgoera(n, { nGutxienekoa: nMin, protokoloa }).osoa)
    .sort((a, b) => (a.hasiera_ordu || a.data_ordu).localeCompare(b.hasiera_ordu || b.data_ordu));

  if (osoaList.length < saioMin) {
    const extraInfo =
      phaseNeurketak.length > osoaList.length
        ? ` (${phaseNeurketak.length} erregistratuta guztira; gainerakoak protokolotik kanpo edo <${nMin} elk.)`
        : "";
    return {
      kolorea: "gorria",
      osoaKopurua: osoaList.length,
      saioGutxienekoa: saioMin,
      malda: null,
      aldakortasuna: null,
      pct,
      totalN,
      mezua: `Ez dago prest — ${fasea}: ${osoaList.length}/${saioMin} saio oso${extraInfo}.`,
    };
  }

  const recent = osoaList.slice(-saioMin);
  const pcts = recent.map((n) => {
    const eusk = (n.euskaraz_count || 0) + (n.aldaketa_count || 0);
    const tot = eusk + (n.erdaraz_count || 0) + (n.elebi_count || 0);
    return tot > 0 ? (eusk / tot) * 100 : 0;
  });

  const aldakortasuna = Math.max(...pcts) - Math.min(...pcts);
  const k = pcts.length;
  const xMean = (k - 1) / 2;
  const yMean = pcts.reduce((a, b) => a + b, 0) / k;
  let num = 0;
  let den = 0;
  for (let i = 0; i < k; i++) {
    num += (i - xMean) * (pcts[i] - yMean);
    den += (i - xMean) * (i - xMean);
  }
  const malda = den > 0 ? num / den : 0;

  if (Math.abs(malda) >= 3 || aldakortasuna > 15) {
    return {
      kolorea: "horia",
      osoaKopurua: osoaList.length,
      saioGutxienekoa: saioMin,
      malda,
      aldakortasuna,
      pct,
      totalN,
      mezua:
        fasea === "T0"
          ? "Itxaron — Erabilera igotzen ari da esku-hartu gabe ere. Neurtu beste behin edo bitan."
          : `Itxaron — ${fasea} faseko neurketak oraindik ez daude egonkor. Neurtu beste behin edo bitan.`,
    };
  }

  return {
    kolorea: "berdea",
    osoaKopurua: osoaList.length,
    saioGutxienekoa: saioMin,
    malda,
    aldakortasuna,
    pct,
    totalN,
    mezua:
      fasea === "T0"
        ? `Prest — Oinarri-lerroa egonkor dago: %${pct !== null ? formatDecimalEu(pct) : "0"} (${totalN} elkarrizketa).`
        : `Prest — ${fasea} fasea egonkor dago: %${pct !== null ? formatDecimalEu(pct) : "0"} (${totalN} elkarrizketa).`,
  };
}
