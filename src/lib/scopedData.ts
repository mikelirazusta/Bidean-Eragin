import db, {
  Eragilea,
  Esperimentua,
  Neurketa,
  Nudge,
  Pilotua,
  getUiTexts,
  getPublicEragileLabel,
} from "@/lib/db";
import type { SessionPayload } from "@/lib/auth";
import {
  aldea,
  egunakBatu,
  egunBerekoEfektua,
  gainsakabanaketa,
  laginEraginkorra,
  mantelHaenszelRD,
  neurketaEgoera,
  parseProtokoloa,
  LIBURUTEGI_EGUN_MIN,
  LIBURUTEGI_FASE_N_MIN,
  LIBURUTEGI_FASE_NE_MIN,
  LIBURUTEGI_ESTRATU_MIN,
  LIBURUTEGI_BATURA_NE_MIN,
  type AldeaTartea,
  type EgunBerekoAbisua,
  type EgunDatua,
  type Fasea,
  type MantelHaenszelEmaitza,
} from "@/lib/estatistika";

export interface PilotuEmaitzaAgregatua {
  pilotu_id: string;
  esperimentuKopurua: number;
  neurketaKopurua: number;
  elkarrizketaKopurua: number;
  eraginPuntu: number;
  diff: AldeaTartea | null;
  konfiantza: "Handia" | "Ertaina" | "Baxua";
  konfiantzaRank: number;
  heterogeneoa?: boolean;
}

export interface LiburutegiEstratuDatua {
  esperimentu_id: string;
  etiketa: string;
  gune_taldea: string | null;
  phi: number;
  p0: number;
  p1: number;
  n0: number;
  n1: number;
  ne0: number;
  ne1: number;
  egun0: number;
  egun1: number;
  rd: number;
  diff: AldeaTartea;
  datak: string[];
}

export interface LiburutegiKonparazioa {
  mota: "T1_T0" | "T2_T1";
  etiketa: string;
  estratuak: LiburutegiEstratuDatua[];
  kanpoUtzitakoak: Array<{ esperimentu_id: string; etiketa: string; arrazoia: string }>;
  bateratuaErakutsi: boolean;
  mh: MantelHaenszelEmaitza | null;
  sumNe0: number;
  sumNe1: number;
  mendekotasuna: boolean;
}

export interface LiburutegiPilotuEmaitza {
  pilotu_id: string;
  t1_t0: LiburutegiKonparazioa;
  t2_t1: LiburutegiKonparazioa | null;
}

export interface ScopedBootstrapData {
  pilotuak: Pilotua[];
  eragileak: Eragilea[];
  esperimentuak: (Esperimentua & { eragile_izena?: string })[];
  neurketak: Neurketa[];
  nudges: Nudge[];
  pilotuEmaitzak: PilotuEmaitzaAgregatua[];
  liburutegiEmaitzak: LiburutegiPilotuEmaitza[];
  egunBerekoAbisuak: EgunBerekoAbisua[];
  uiTexts: Record<string, string>;
}

function computePilotuEmaitzak(
  pilotuak: Pilotua[],
  validEsperimentuak: Esperimentua[],
  validNeurketak: Neurketa[],
  liburutegiEmaitzak: LiburutegiPilotuEmaitza[]
): PilotuEmaitzaAgregatua[] {
  const getPhaseTotals = (expId: string, phase: Fasea) => {
    const list = validNeurketak.filter((n) => n.esperimentu_id === expId && n.unea === phase);
    const eusk = list.reduce((s, n) => s + (n.euskaraz_count || 0) + (n.aldaketa_count || 0), 0);
    const tot = list.reduce(
      (s, n) =>
        s +
        (n.euskaraz_count || 0) +
        (n.aldaketa_count || 0) +
        (n.erdaraz_count || 0) +
        (n.elebi_count || 0),
      0
    );
    return { count: list.length, eusk, tot };
  };

  const isZikloOsatua = (exp: Esperimentua): boolean => {
    const t0 = getPhaseTotals(exp.id, "T0");
    const t1 = getPhaseTotals(exp.id, "T1");
    const t2 = getPhaseTotals(exp.id, "T2");
    if (t0.count === 0 || t1.count === 0 || t2.count === 0) return false;
    if (exp.estatusa === "Amaituta") return true;
    const saioMin = exp.saio_gutxienekoa || 4;
    const nMin = exp.n_gutxienekoa || 20;
    const protokoloa = parseProtokoloa(exp.protokoloa_json);
    const expN = validNeurketak.filter((n) => n.esperimentu_id === exp.id);
    const osoak = (p: Fasea) =>
      expN.filter((n) => n.unea === p && neurketaEgoera(n, { nGutxienekoa: nMin, protokoloa }).osoa).length;
    return osoak("T0") >= saioMin && osoak("T1") >= saioMin && osoak("T2") >= saioMin;
  };

  const libMap = new Map(liburutegiEmaitzak.map((l) => [l.pilotu_id, l]));

  return pilotuak
    .map((pilotu) => {
      const completedExps = validEsperimentuak.filter(
        (e) => e.pilotu_id === pilotu.id && isZikloOsatua(e)
      );
      if (completedExps.length === 0) return null;

      let neurketaKopurua = 0;
      let elkarrizketaKopurua = 0;
      const estratuakT1T0: Array<{ x0: number; n0: number; x1: number; n1: number }> = [];

      completedExps.forEach((exp) => {
        const t0 = getPhaseTotals(exp.id, "T0");
        const t1 = getPhaseTotals(exp.id, "T1");
        const t2 = getPhaseTotals(exp.id, "T2");
        neurketaKopurua += t0.count + t1.count + t2.count;
        elkarrizketaKopurua += t0.tot + t1.tot + t2.tot;

        if (t0.tot > 0 && t1.tot > 0) {
          const faseak = buildExpDays(exp.id, validNeurketak);
          const phi = gainsakabanaketa(faseak);
          const eff0 = laginEraginkorra(t0.eusk, t0.tot, phi);
          const eff1 = laginEraginkorra(t1.eusk, t1.tot, phi);
          estratuakT1T0.push({ x0: eff0.xe, n0: eff0.ne, x1: eff1.xe, n1: eff1.ne });
        }
      });

      // Lehenetsi Liburutegiko Mantel-Haenszel (T1 − T0) emaitza estratifikatua
      const lib = libMap.get(pilotu.id);
      let diff: AldeaTartea | null = null;
      let heterogeneoa = false;

      if (lib?.t1_t0.mh) {
        if (lib.t1_t0.mh.heterogeneoa) {
          heterogeneoa = true;
        } else if (lib.t1_t0.bateratuaErakutsi) {
          diff = {
            d: lib.t1_t0.mh.rd,
            behea: lib.t1_t0.mh.behea,
            goia: lib.t1_t0.mh.goia,
          };
        }
      }

      // Estratu bakarra edo liburutegi-muga oraindik osatu gabea bada:
      // estratifikatua (MH) edo Newcombe (φ zuzendua) T1 − T0 erabili (INOIZ ez zaku bakarrean)
      if (!diff && !heterogeneoa && estratuakT1T0.length > 0) {
        if (estratuakT1T0.length === 1) {
          const s = estratuakT1T0[0];
          diff = aldea(s.x0, s.n0, s.x1, s.n1);
        } else {
          const mh = mantelHaenszelRD(estratuakT1T0);
          if (mh) {
            if (mh.heterogeneoa) {
              heterogeneoa = true;
            } else {
              diff = { d: mh.rd, behea: mh.behea, goia: mh.goia };
            }
          }
        }
      }

      const eraginPuntu = diff ? Math.round(diff.d * 100) : 0;

      let konfiantza: "Handia" | "Ertaina" | "Baxua" = "Baxua";
      let konfiantzaRank = 1;
      if (!heterogeneoa && diff && (diff.behea > 0 || diff.goia < 0)) {
        if (elkarrizketaKopurua >= 200 || completedExps.length >= 3) {
          konfiantza = "Handia";
          konfiantzaRank = 3;
        } else {
          konfiantza = "Ertaina";
          konfiantzaRank = 2;
        }
      }

      return {
        pilotu_id: pilotu.id,
        esperimentuKopurua: completedExps.length,
        neurketaKopurua,
        elkarrizketaKopurua,
        eraginPuntu,
        diff,
        konfiantza,
        konfiantzaRank,
        heterogeneoa,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
}

function buildExpDays(expId: string, validNeurketak: Neurketa[]): Record<Fasea, EgunDatua[]> {
  const expN = validNeurketak.filter((n) => n.esperimentu_id === expId);
  return {
    T0: egunakBatu(expN.filter((n) => n.unea === "T0")),
    T1: egunakBatu(expN.filter((n) => n.unea === "T1")),
    T2: egunakBatu(expN.filter((n) => n.unea === "T2")),
  };
}

function buildLiburutegiKonparazioa(params: {
  mota: "T1_T0" | "T2_T1";
  etiketa: string;
  exps: Esperimentua[];
  eragileMap: Map<string, Eragilea>;
  validNeurketak: Neurketa[];
  viewerRole: "admin" | "eragilea";
  viewerEragileId?: string;
}): LiburutegiKonparazioa {
  const f0: Fasea = params.mota === "T1_T0" ? "T0" : "T1";
  const f1: Fasea = params.mota === "T1_T0" ? "T1" : "T2";

  const estratuak: LiburutegiEstratuDatua[] = [];
  const kanpoUtzitakoak: Array<{ esperimentu_id: string; etiketa: string; arrazoia: string }> = [];

  for (const exp of params.exps) {
    const er = params.eragileMap.get(exp.eragile_id);
    const etiketa = er
      ? getPublicEragileLabel(er, params.viewerRole, params.viewerEragileId)
      : "Entitate anonimoa";

    const faseak = buildExpDays(exp.id, params.validNeurketak);
    const d0 = faseak[f0];
    const d1 = faseak[f1];
    const valid0 = d0.filter((d) => d.balioduna);
    const valid1 = d1.filter((d) => d.balioduna);

    const x0 = d0.reduce((s, d) => s + d.x, 0);
    const n0 = d0.reduce((s, d) => s + d.n, 0);
    const x1 = d1.reduce((s, d) => s + d.x, 0);
    const n1 = d1.reduce((s, d) => s + d.n, 0);

    // Ez sartu bi faseetatik batean daturik ez duten esperimentuak ezta "kanpo utzita" zerrendan ere (oraindik fase horretara iritsi ez direnak)
    if (n0 === 0 && n1 === 0) continue;

    const phi = gainsakabanaketa(faseak);
    const eff0 = laginEraginkorra(x0, n0, phi);
    const eff1 = laginEraginkorra(x1, n1, phi);

    // §4.1 muga global finkoak (INOIZ ez erabili exp.egun_gutxienekoa / exp.fase_n_gutxienekoa)
    const ok0 =
      valid0.length >= LIBURUTEGI_EGUN_MIN &&
      n0 >= LIBURUTEGI_FASE_N_MIN &&
      eff0.ne >= LIBURUTEGI_FASE_NE_MIN;
    const ok1 =
      valid1.length >= LIBURUTEGI_EGUN_MIN &&
      n1 >= LIBURUTEGI_FASE_N_MIN &&
      eff1.ne >= LIBURUTEGI_FASE_NE_MIN;

    if (!ok0 || !ok1) {
      kanpoUtzitakoak.push({
        esperimentu_id: exp.id,
        etiketa,
        arrazoia: "datu gutxiegi",
      });
      continue;
    }

    const diff = aldea(eff0.xe, eff0.ne, eff1.xe, eff1.ne);
    const datak = Array.from(new Set([...d0.map((d) => d.data), ...d1.map((d) => d.data)]));

    estratuak.push({
      esperimentu_id: exp.id,
      etiketa,
      gune_taldea: er?.gune_taldea || null,
      phi,
      p0: n0 > 0 ? x0 / n0 : 0,
      p1: n1 > 0 ? x1 / n1 : 0,
      n0,
      n1,
      ne0: eff0.ne,
      ne1: eff1.ne,
      egun0: valid0.length,
      egun1: valid1.length,
      rd: diff.d,
      diff,
      datak,
    });
  }

  const sumNe0 = estratuak.reduce((s, e) => s + e.ne0, 0);
  const sumNe1 = estratuak.reduce((s, e) => s + e.ne1, 0);
  const canPool =
    estratuak.length >= LIBURUTEGI_ESTRATU_MIN &&
    sumNe0 >= LIBURUTEGI_BATURA_NE_MIN &&
    sumNe1 >= LIBURUTEGI_BATURA_NE_MIN;

  const mh = canPool
    ? mantelHaenszelRD(
        estratuak.map((e) => ({
          x0: e.p0 * e.ne0,
          n0: e.ne0,
          x1: e.p1 * e.ne1,
          n1: e.ne1,
        }))
      )
    : null;

  // §4.4 Mendekotasuna: gune_talde bera eta gutxienez data bat partekatuta
  let mendekotasuna = false;
  for (let i = 0; i < estratuak.length && !mendekotasuna; i++) {
    const a = estratuak[i];
    if (!a.gune_taldea) continue;
    const setA = new Set(a.datak);
    for (let j = i + 1; j < estratuak.length; j++) {
      const b = estratuak[j];
      if (b.gune_taldea && b.gune_taldea === a.gune_taldea) {
        if (b.datak.some((d) => setA.has(d))) {
          mendekotasuna = true;
          break;
        }
      }
    }
  }

  return {
    mota: params.mota,
    etiketa: params.etiketa,
    estratuak,
    kanpoUtzitakoak,
    bateratuaErakutsi: Boolean(canPool && mh && !mh.heterogeneoa),
    mh,
    sumNe0,
    sumNe1,
    mendekotasuna,
  };
}

function computeLiburutegiEmaitzak(
  pilotuak: Pilotua[],
  validEsperimentuak: Esperimentua[],
  validNeurketak: Neurketa[],
  allEragileak: Eragilea[],
  viewerRole: "admin" | "eragilea",
  viewerEragileId?: string
): LiburutegiPilotuEmaitza[] {
  const eragileMap = new Map<string, Eragilea>();
  for (const er of allEragileak) eragileMap.set(er.id, er);

  return pilotuak.map((pilotu) => {
    const exps = validEsperimentuak.filter((e) => e.pilotu_id === pilotu.id);
    const t1_t0 = buildLiburutegiKonparazioa({
      mota: "T1_T0",
      etiketa: "T1 − T0",
      exps,
      eragileMap,
      validNeurketak,
      viewerRole,
      viewerEragileId,
    });

    const abaExps = exps.filter((e) => e.t2_mota === "kentzea");
    const t2_t1 =
      abaExps.length > 0
        ? buildLiburutegiKonparazioa({
            mota: "T2_T1",
            etiketa: "T2 − T1 (kentzea)",
            exps: abaExps,
            eragileMap,
            validNeurketak,
            viewerRole,
            viewerEragileId,
          })
        : null;

    return {
      pilotu_id: pilotu.id,
      t1_t0,
      t2_t1,
    };
  });
}

function computeEgunBerekoAbisuak(
  allEragileak: Eragilea[],
  validEsperimentuak: Esperimentua[],
  validNeurketak: Neurketa[],
  viewerRole: "admin" | "eragilea",
  viewerEragileId?: string
): EgunBerekoAbisua[] {
  const eragileMap = new Map<string, Eragilea>();
  for (const er of allEragileak) eragileMap.set(er.id, er);

  const entitateInput = validEsperimentuak
    .map((exp) => {
      const er = eragileMap.get(exp.eragile_id);
      if (!er || !er.gune_taldea) return null;
      const faseak = buildExpDays(exp.id, validNeurketak);
      const phi = gainsakabanaketa(faseak);
      return {
        id: er.id,
        izena: getPublicEragileLabel(er, viewerRole, viewerEragileId),
        gune_taldea: er.gune_taldea,
        phi,
        faseak,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const allAbisuak = egunBerekoEfektua(entitateInput);
  if (viewerRole === "admin") return allAbisuak;

  // Entitate arruntari bere gune-taldeko abisuak bakarrik erakutsi
  const ownEntity = viewerEragileId ? eragileMap.get(viewerEragileId) : undefined;
  const ownGroup = (ownEntity?.gune_taldea || "").trim();
  if (!ownGroup) return [];
  return allAbisuak.filter((a) => a.gune_taldea === ownGroup);
}

export function getScopedBootstrapData(session: SessionPayload | null): ScopedBootstrapData {
  const rawUiTexts = getUiTexts();
  const uiTexts: Record<string, string> = {};
  for (const [k, v] of Object.entries(rawUiTexts)) {
    if (!k.startsWith("__")) {
      uiTexts[k] = v;
    }
  }

  // Never leak entities, emails, experiments, measurements or nudges to unauthenticated visitors
  if (!session) {
    return {
      pilotuak: [],
      eragileak: [],
      esperimentuak: [],
      neurketak: [],
      nudges: [],
      pilotuEmaitzak: [],
      liburutegiEmaitzak: [],
      egunBerekoAbisuak: [],
      uiTexts,
    };
  }

  const pilotuak = db.prepare("SELECT * FROM pilotuak").all() as Pilotua[];
  const allEragileak = db
    .prepare("SELECT * FROM eragileak ORDER BY sortze_data DESC")
    .all() as Eragilea[];
  const allEsperimentuak = db
    .prepare(`
      SELECT e.*, p.izena as pilotu_izena, p.ikonoa as pilotu_ikonoa, er.izena as eragile_izena
      FROM esperimentuak e
      LEFT JOIN pilotuak p ON e.pilotu_id = p.id
      LEFT JOIN eragileak er ON e.eragile_id = er.id
      ORDER BY e.hasiera_data DESC
    `)
    .all() as (Esperimentua & { eragile_izena?: string })[];
  const allNeurketak = db
    .prepare("SELECT * FROM neurketak ORDER BY data_ordu DESC")
    .all() as Neurketa[];
  const allNudges = db
    .prepare("SELECT * FROM nudges ORDER BY sortze_data DESC")
    .all() as Nudge[];

  // Iragazi umezurtz geratutako esperimentuak/neurketak (ezabatutako entitateenak)
  const validEragileIds = new Set(allEragileak.map((er) => er.id));
  const validEsperimentuak = allEsperimentuak.filter((exp) =>
    validEragileIds.has(exp.eragile_id)
  );
  const validExpIds = new Set(validEsperimentuak.map((exp) => exp.id));
  const validNeurketak = allNeurketak.filter((neu) =>
    validExpIds.has(neu.esperimentu_id)
  );
  const validNudges = allNudges.filter((nd) => validEragileIds.has(nd.eragile_id));

  const ownId = session.eragile_id || "";
  const liburutegiEmaitzak = computeLiburutegiEmaitzak(
    pilotuak,
    validEsperimentuak,
    validNeurketak,
    allEragileak,
    session.role,
    ownId
  );
  const pilotuEmaitzak = computePilotuEmaitzak(
    pilotuak,
    validEsperimentuak,
    validNeurketak,
    liburutegiEmaitzak
  );
  const egunBerekoAbisuak = computeEgunBerekoAbisuak(
    allEragileak,
    validEsperimentuak,
    validNeurketak,
    session.role,
    ownId
  );

  if (session.role === "admin") {
    return {
      pilotuak,
      eragileak: allEragileak,
      esperimentuak: validEsperimentuak,
      neurketak: validNeurketak,
      nudges: validNudges,
      pilotuEmaitzak,
      liburutegiEmaitzak,
      egunBerekoAbisuak,
      uiTexts,
    };
  }

  // Regular entity user: own entity (full) + public entities (email stripped)
  const eragileak = allEragileak
    .filter((er) => er.id === ownId || Number(er.publikoa) === 1)
    .map((er) => (er.id === ownId ? er : { ...er, email: "" }));

  const visibleEragileIds = new Set(eragileak.map((er) => er.id));
  const esperimentuak = validEsperimentuak.filter((exp) =>
    visibleEragileIds.has(exp.eragile_id)
  );
  const visibleExpIds = new Set(esperimentuak.map((exp) => exp.id));
  const neurketak = validNeurketak.filter((neu) => visibleExpIds.has(neu.esperimentu_id));
  const nudges = validNudges.filter((nd) => nd.eragile_id === ownId);

  return {
    pilotuak,
    eragileak,
    esperimentuak,
    neurketak,
    nudges,
    pilotuEmaitzak,
    liburutegiEmaitzak,
    egunBerekoAbisuak,
    uiTexts,
  };
}
