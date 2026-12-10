import db, {
  Eragilea,
  Esperimentua,
  Neurketa,
  Nudge,
  Pilotua,
  getUiTexts,
} from "@/lib/db";
import type { SessionPayload } from "@/lib/auth";
import {
  aldea,
  neurketaEgoera,
  parseProtokoloa,
  type AldeaTartea,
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
}

export interface ScopedBootstrapData {
  pilotuak: Pilotua[];
  eragileak: Eragilea[];
  esperimentuak: (Esperimentua & { eragile_izena?: string })[];
  neurketak: Neurketa[];
  nudges: Nudge[];
  pilotuEmaitzak: PilotuEmaitzaAgregatua[];
  uiTexts: Record<string, string>;
}

function computePilotuEmaitzak(
  pilotuak: Pilotua[],
  validEsperimentuak: Esperimentua[],
  validNeurketak: Neurketa[]
): PilotuEmaitzaAgregatua[] {
  const getPhaseTotals = (expId: string, phase: "T0" | "T1" | "T2") => {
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
    const osoak = (p: "T0" | "T1" | "T2") =>
      expN.filter((n) => n.unea === p && neurketaEgoera(n, { nGutxienekoa: nMin, protokoloa }).osoa).length;
    return osoak("T0") >= saioMin && osoak("T1") >= saioMin && osoak("T2") >= saioMin;
  };

  return pilotuak
    .map((pilotu) => {
      const completedExps = validEsperimentuak.filter(
        (e) => e.pilotu_id === pilotu.id && isZikloOsatua(e)
      );
      if (completedExps.length === 0) return null;

      let neurketaKopurua = 0;
      let elkarrizketaKopurua = 0;
      let t0X = 0;
      let t0N = 0;
      let postX = 0;
      let postN = 0;

      completedExps.forEach((exp) => {
        const t0 = getPhaseTotals(exp.id, "T0");
        const t1 = getPhaseTotals(exp.id, "T1");
        const t2 = getPhaseTotals(exp.id, "T2");
        neurketaKopurua += t0.count + t1.count + t2.count;
        elkarrizketaKopurua += t0.tot + t1.tot + t2.tot;

        const post = exp.t2_mota === "kentzea" ? t1 : t2;
        t0X += t0.eusk;
        t0N += t0.tot;
        postX += post.eusk;
        postN += post.tot;
      });

      const diff = t0N > 0 && postN > 0 ? aldea(t0X, t0N, postX, postN) : null;
      const eraginPuntu = diff ? Math.round(diff.d * 100) : 0;

      let konfiantza: "Handia" | "Ertaina" | "Baxua" = "Baxua";
      let konfiantzaRank = 1;
      if (diff && (diff.behea > 0 || diff.goia < 0)) {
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
      };
    })
    .filter((x): x is PilotuEmaitzaAgregatua => x !== null);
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

  // Komunitate osoko emaitza agregatu eta anonimoak pilotu/hipotesika (entitateen pribatutasuna mantenduz)
  const pilotuEmaitzak = computePilotuEmaitzak(pilotuak, validEsperimentuak, validNeurketak);

  if (session.role === "admin") {
    return {
      pilotuak,
      eragileak: allEragileak,
      esperimentuak: validEsperimentuak,
      neurketak: validNeurketak,
      nudges: validNudges,
      pilotuEmaitzak,
      uiTexts,
    };
  }

  // Regular entity user: own entity (full) + public entities (email stripped)
  const ownId = session.eragile_id || "";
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
    uiTexts,
  };
}
