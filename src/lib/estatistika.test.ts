import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  wilson,
  wilsonMarjinaPuntu,
  aldea,
  ondorioa,
  neurketaEgoera,
  faseSemaforoa,
  saioenChi2,
  gainsakabanaketa,
  laginEraginkorra,
  bakarkakoSemaforoa,
  konparazioSemaforoa,
  egunZBalioa,
  egunEzohikoak,
  egunBerekoEfektua,
  chi2pBalioa,
  mantelHaenszelRD,
  LIBURUTEGI_EGUN_MIN,
  LIBURUTEGI_FASE_N_MIN,
  LIBURUTEGI_FASE_NE_MIN,
  LIBURUTEGI_ESTRATU_MIN,
  LIBURUTEGI_BATURA_NE_MIN,
  type Protokoloa,
  type EgunDatua,
} from "./estatistika.ts";

function assertNear(actual: number, expected: number, tol = 0.2, label = "") {
  assert.ok(Number.isFinite(actual), `${label}: not finite (${actual})`);
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${label}: expected ${expected} ± ${tol}, got ${actual.toFixed(4)}`
  );
}

const SAN_MARTIN_PROTOKOLOA: Protokoloa = {
  asteko_egunak: [5], // ostirala
  ordu_hasiera: "11:00",
  ordu_amaiera: "12:30",
  iraupena_min: 30,
  tolerantzia_min: 60,
};

// §7.1 Datuak: San Martin Merkatua (Ameri-goikoa eta Lizardi)
const AMERI_EGUNAK = {
  T0: [
    { data: "2026-10-16", x: 5, n: 26, balioduna: true, saioKopurua: 1, oharrak: [] },
    { data: "2026-10-28", x: 7, n: 30, balioduna: true, saioKopurua: 1, oharrak: [] },
  ] as EgunDatua[],
  T1: [
    { data: "2026-10-30", x: 7, n: 27, balioduna: true, saioKopurua: 1, oharrak: [] },
    { data: "2026-11-06", x: 9, n: 29, balioduna: true, saioKopurua: 1, oharrak: [] },
    { data: "2026-11-13", x: 11, n: 26, balioduna: true, saioKopurua: 1, oharrak: [] },
    { data: "2026-11-20", x: 10, n: 24, balioduna: true, saioKopurua: 1, oharrak: [] },
  ] as EgunDatua[],
  T2: [
    { data: "2026-11-27", x: 9, n: 25, balioduna: true, saioKopurua: 1, oharrak: [] },
    { data: "2026-12-04", x: 7, n: 25, balioduna: true, saioKopurua: 1, oharrak: [] },
  ] as EgunDatua[],
};

const LIZARDI_EGUNAK = {
  T0: [
    { data: "2026-10-16", x: 11, n: 21, balioduna: true, saioKopurua: 1, oharrak: [] },
    { data: "2026-10-28", x: 14, n: 22, balioduna: true, saioKopurua: 1, oharrak: [] },
  ] as EgunDatua[],
  T1: [
    { data: "2026-10-30", x: 12, n: 16, balioduna: true, saioKopurua: 1, oharrak: [] },
    { data: "2026-11-06", x: 9, n: 13, balioduna: true, saioKopurua: 1, oharrak: [] },
    { data: "2026-11-13", x: 10, n: 13, balioduna: true, saioKopurua: 1, oharrak: [] },
    { data: "2026-11-20", x: 11, n: 17, balioduna: true, saioKopurua: 1, oharrak: [] },
  ] as EgunDatua[],
  T2: [
    { data: "2026-11-27", x: 12, n: 16, balioduna: true, saioKopurua: 1, oharrak: [] },
    { data: "2026-12-04", x: 4, n: 12, balioduna: true, saioKopurua: 1, oharrak: [] },
  ] as EgunDatua[],
};

describe("estatistika.ts — 1. txandako onarpen-probak (San Martin)", () => {
  it("Ameri-goikoa: T0, T1, Newcombe aldea eta ondorioa", () => {
    const t0 = wilson(12, 56)!;
    assert.ok(t0);
    assertNear(t0.p * 100, 21.4, 0.2, "Ameri T0 p");
    assertNear(t0.behea * 100, 12.7, 0.2, "Ameri T0 behea");
    assertNear(t0.goia * 100, 33.8, 0.2, "Ameri T0 goia");

    const t1 = wilson(37, 106)!;
    assert.ok(t1);
    assertNear(t1.p * 100, 34.9, 0.2, "Ameri T1 p");
    assertNear(t1.behea * 100, 26.5, 0.2, "Ameri T1 behea");
    assertNear(t1.goia * 100, 44.4, 0.2, "Ameri T1 goia");

    const diff = aldea(12, 56, 37, 106);
    assertNear(diff.d * 100, 13.5, 0.2, "Ameri aldea d");
    assertNear(diff.behea * 100, -1.5, 0.2, "Ameri aldea behea");
    assertNear(diff.goia * 100, 26.3, 0.2, "Ameri aldea goia");

    const ond = ondorioa(diff, 20);
    assert.equal(ond.kodea, "zoria");
    assert.match(ond.testua, /Aldea zoriz azal daiteke/);
  });

  it("Lizardi: T0, T1, Newcombe aldea eta ondorioa", () => {
    const t0 = wilson(25, 43)!;
    assert.ok(t0);
    assertNear(t0.p * 100, 58.1, 0.2, "Lizardi T0 p");
    assertNear(t0.behea * 100, 43.3, 0.2, "Lizardi T0 behea");
    assertNear(t0.goia * 100, 71.6, 0.2, "Lizardi T0 goia");

    const t1 = wilson(42, 59)!;
    assert.ok(t1);
    assertNear(t1.p * 100, 71.2, 0.2, "Lizardi T1 p");
    assertNear(t1.behea * 100, 58.6, 0.2, "Lizardi T1 behea");
    assertNear(t1.goia * 100, 81.2, 0.2, "Lizardi T1 goia");

    const diff = aldea(25, 43, 42, 59);
    assertNear(diff.d * 100, 13.0, 0.2, "Lizardi aldea d");
    assertNear(diff.behea * 100, -5.4, 0.2, "Lizardi aldea behea");
    assertNear(diff.goia * 100, 30.9, 0.2, "Lizardi aldea goia");

    const ond = ondorioa(diff, 20);
    assert.equal(ond.kodea, "zoria");
  });

  it("Wilson tartearen erdia p = 0,5 denean (§7 taula)", () => {
    assertNear(wilsonMarjinaPuntu(6.5, 13), 23.9, 0.2, "n=13");
    assertNear(wilsonMarjinaPuntu(7.5, 15), 22.6, 0.2, "n=15");
    assertNear(wilsonMarjinaPuntu(10, 20), 20.1, 0.2, "n=20");
    assertNear(wilsonMarjinaPuntu(15, 30), 16.8, 0.2, "n=30");
    assertNear(wilsonMarjinaPuntu(25, 50), 13.4, 0.2, "n=50");
  });

  it("Ameri-goikoa eta Lizardi T0 semaforoa: gorria 1/4 saio oso", () => {
    const ameriT0 = [
      { euskaraz_count: 5, erdaraz_count: 21, elebi_count: 0, data_ordu: "2026-10-16T11:47:00" },
      { euskaraz_count: 7, erdaraz_count: 23, elebi_count: 0, data_ordu: "2026-10-28T15:30:00" },
    ];
    const sAmeri = faseSemaforoa(ameriT0, "T0", { nGutxienekoa: 20, saioGutxienekoa: 4, protokoloa: SAN_MARTIN_PROTOKOLOA });
    assert.equal(sAmeri.kolorea, "gorria");
    assert.equal(sAmeri.osoaKopurua, 1);

    const lizardiT0 = [
      { euskaraz_count: 11, erdaraz_count: 9, elebi_count: 1, data_ordu: "2026-10-16T13:04:00" },
      { euskaraz_count: 14, erdaraz_count: 7, elebi_count: 1, data_ordu: "2026-10-29T10:36:00" },
    ];
    const e1 = neurketaEgoera(lizardiT0[0], { nGutxienekoa: 20, protokoloa: SAN_MARTIN_PROTOKOLOA });
    assert.equal(e1.osoa, true);
    const e2 = neurketaEgoera(lizardiT0[1], { nGutxienekoa: 20, protokoloa: SAN_MARTIN_PROTOKOLOA });
    assert.equal(e2.protokolotikKanpo, true);

    const sLizardi = faseSemaforoa(lizardiT0, "T0", { nGutxienekoa: 20, saioGutxienekoa: 4, protokoloa: SAN_MARTIN_PROTOKOLOA });
    assert.equal(sLizardi.kolorea, "gorria");
    assert.equal(sLizardi.osoaKopurua, 1);
  });

  it("ondorioa(): txikia, argia eta jaitsiera kasuak", () => {
    const txikia = ondorioa({ d: 0.15, behea: 0.05, goia: 0.25 }, 20);
    assert.equal(txikia.kodea, "txikia");
    assert.match(txikia.testua, /\+20 puntu/);

    const argia = ondorioa({ d: 0.25, behea: 0.10, goia: 0.40 }, 20);
    assert.equal(argia.kodea, "argia");

    const jaitsiera = ondorioa({ d: -0.20, behea: -0.35, goia: -0.05 }, 20);
    assert.equal(jaitsiera.kodea, "jaitsiera");
  });
});

describe("estatistika.ts — 2. txandako §7 onarpen-probak (HOBEKUNTZAK_2.md)", () => {
  it("§7.2: φ Ameri-goikoa = 1 eta φ Lizardi = 1,223 ± 0,005", () => {
    const phiAmeri = gainsakabanaketa(AMERI_EGUNAK);
    assert.equal(phiAmeri, 1);

    const phiLizardi = gainsakabanaketa(LIZARDI_EGUNAK);
    assertNear(phiLizardi, 1.223, 0.005, "φ Lizardi");
  });

  it("§7.2: Lizardi T0 zuzendua, Ameri T1−T0, Lizardi T1−T0 eta T2−T1 zuzenduak", () => {
    const phiAmeri = gainsakabanaketa(AMERI_EGUNAK);
    const phiLizardi = gainsakabanaketa(LIZARDI_EGUNAK);

    const lizT0Eff = laginEraginkorra(25, 43, phiLizardi);
    assertNear(lizT0Eff.ne, 35.2, 0.2, "Lizardi T0 ne");
    const lizT0W = wilson(lizT0Eff.xe, lizT0Eff.ne)!;
    assert.ok(lizT0W);
    assertNear(lizT0W.p * 100, 58.1, 0.2, "Lizardi T0 p");
    assertNear(lizT0W.behea * 100, 41.8, 0.2, "Lizardi T0 behea zuzendua");
    assertNear(lizT0W.goia * 100, 72.8, 0.2, "Lizardi T0 goia zuzendua");

    const amT0 = laginEraginkorra(12, 56, phiAmeri);
    const amT1 = laginEraginkorra(37, 106, phiAmeri);
    const amDiff = aldea(amT0.xe, amT0.ne, amT1.xe, amT1.ne);
    assertNear(amDiff.d * 100, 13.5, 0.2, "Ameri T1-T0 d");
    assertNear(amDiff.behea * 100, -1.5, 0.2, "Ameri T1-T0 behea");
    assertNear(amDiff.goia * 100, 26.3, 0.2, "Ameri T1-T0 goia");

    const lizT1Eff = laginEraginkorra(42, 59, phiLizardi);
    const lizDiff10 = aldea(lizT0Eff.xe, lizT0Eff.ne, lizT1Eff.xe, lizT1Eff.ne);
    assertNear(lizDiff10.d * 100, 13.0, 0.2, "Lizardi T1-T0 d");
    assertNear(lizDiff10.behea * 100, -7.2, 0.2, "Lizardi T1-T0 behea");
    assertNear(lizDiff10.goia * 100, 32.6, 0.2, "Lizardi T1-T0 goia");

    const lizT2Eff = laginEraginkorra(16, 28, phiLizardi);
    const lizDiff21 = aldea(lizT1Eff.xe, lizT1Eff.ne, lizT2Eff.xe, lizT2Eff.ne);
    assertNear(lizDiff21.d * 100, -14.0, 0.2, "Lizardi T2-T1 d");
    assertNear(lizDiff21.behea * 100, -36.6, 0.2, "Lizardi T2-T1 behea");
    assertNear(lizDiff21.goia * 100, 8.5, 0.2, "Lizardi T2-T1 goia");
  });

  it("§7.2: Ameri T1 egunen z-ak eta Abenduaren 4ko egun bereko efektua (§3.3)", () => {
    const phiAmeri = gainsakabanaketa(AMERI_EGUNAK);
    const phiLizardi = gainsakabanaketa(LIZARDI_EGUNAK);

    const amT1Ezoh = egunEzohikoak(AMERI_EGUNAK.T1, phiAmeri);
    assertNear(amT1Ezoh[0].z!, -1.13, 0.05, "Ameri T1 z[0]");
    assertNear(amT1Ezoh[1].z!, -0.51, 0.05, "Ameri T1 z[1]");
    assertNear(amT1Ezoh[2].z!, 0.91, 0.05, "Ameri T1 z[2]");
    assertNear(amT1Ezoh[3].z!, 0.79, 0.05, "Ameri T1 z[3]");
    assert.equal(amT1Ezoh.some((e) => e.ezohikoa), false);

    const abisuak = egunBerekoEfektua([
      {
        id: "ameri",
        izena: "Ameri-goikoa",
        gune_taldea: "san-martin-merkatua",
        phi: phiAmeri,
        faseak: AMERI_EGUNAK,
      },
      {
        id: "lizardi",
        izena: "Lizardi",
        gune_taldea: "san-martin-merkatua",
        phi: phiLizardi,
        faseak: LIZARDI_EGUNAK,
      },
    ]);
    const ab4 = abisuak.find((a) => a.data === "2026-12-04" && a.fasea === "T2");
    assert.ok(ab4, "Abenduaren 4ko egun bereko abisua piztu behar da");
    const zAm = ab4.entitateak.find((e) => e.id === "ameri")!.z;
    const zLiz = ab4.entitateak.find((e) => e.id === "lizardi")!.z;
    assertNear(zAm, -0.61, 0.05, "Ameri Dec 4 z");
    assertNear(zLiz, -1.99, 0.05, "Lizardi Dec 4 z");
    assertNear(ab4.stoufferZ, -1.84, 0.05, "Stouffer Dec 4 Z");
  });

  it("§7.2: Liburutegia T1−T0 (Mantel-Haenszel + Q + p_Q) eta T2−T1 iragazkia", () => {
    const phiAmeri = gainsakabanaketa(AMERI_EGUNAK);
    const phiLizardi = gainsakabanaketa(LIZARDI_EGUNAK);

    const amT0 = laginEraginkorra(12, 56, phiAmeri);
    const amT1 = laginEraginkorra(37, 106, phiAmeri);
    const lizT0 = laginEraginkorra(25, 43, phiLizardi);
    const lizT1 = laginEraginkorra(42, 59, phiLizardi);

    assert.ok(amT0.ne + lizT0.ne >= LIBURUTEGI_BATURA_NE_MIN, "Σne T0 >= 80");
    assertNear(amT0.ne + lizT0.ne, 91.2, 0.2, "Σne T0");

    const mh = mantelHaenszelRD([
      { x0: amT0.xe, n0: amT0.ne, x1: amT1.xe, n1: amT1.ne },
      { x0: lizT0.xe, n0: lizT0.ne, x1: lizT1.xe, n1: lizT1.ne },
    ])!;
    assert.ok(mh);
    assertNear(mh.rd * 100, 13.3, 0.2, "MH RD");
    assertNear(mh.behea * 100, 1.6, 0.2, "MH behea");
    assertNear(mh.goia * 100, 25.1, 0.2, "MH goia");
    assertNear(mh.q, 0.001, 0.01, "MH Q");
    assertNear(mh.pQ, 0.97, 0.03, "MH p_Q");
    assert.equal(mh.heterogeneoa, false);

    // Zaku bakarrean batuta +10.5 litzateke, MH-k EZ du hori ematen
    assert.ok(Math.abs(mh.rd * 100 - 10.5) > 2);

    // T2−T1: Lizardi T2 Σn = 28 < 30 -> kanpo; estratu bakarra -> ez dago bateratzerik
    const lizardiT2N = LIZARDI_EGUNAK.T2.reduce((s, d) => s + d.n, 0);
    assert.ok(lizardiT2N < LIBURUTEGI_FASE_N_MIN);
    assert.equal(LIBURUTEGI_EGUN_MIN, 2);
    assert.equal(LIBURUTEGI_FASE_NE_MIN, 25);
    assert.equal(LIBURUTEGI_ESTRATU_MIN, 2);
  });

  it("§7.3: Bakarkako semaforoa (Ameri eta Lizardi + Gorria > Horia lehentasuna)", () => {
    const phiAmeri = gainsakabanaketa(AMERI_EGUNAK);
    const phiLizardi = gainsakabanaketa(LIZARDI_EGUNAK);

    const amT0 = bakarkakoSemaforoa({ fasea: "T0", egunBaliodunak: 2, totalN: 56, phi: phiAmeri });
    assert.equal(amT0.kolorea, "gorria");
    assert.match(amT0.mezua, /2 egun baliodun/);

    const amT1 = bakarkakoSemaforoa({ fasea: "T1", egunBaliodunak: 4, totalN: 106, phi: phiAmeri });
    assert.equal(amT1.kolorea, "berdea");

    const lizT1 = bakarkakoSemaforoa({ fasea: "T1", egunBaliodunak: 4, totalN: 59, phi: phiLizardi });
    assert.equal(lizT1.kolorea, "gorria");
    assert.match(lizT1.mezua, /59 elkarrizketa/);

    const amT2 = bakarkakoSemaforoa({ fasea: "T2", egunBaliodunak: 2, totalN: 50, phi: phiAmeri });
    assert.equal(amT2.kolorea, "gorria");
    const lizT2 = bakarkakoSemaforoa({ fasea: "T2", egunBaliodunak: 2, totalN: 28, phi: phiLizardi });
    assert.equal(lizT2.kolorea, "gorria");

    // §7.6.3: φ > 2 eta ne < 40 batera direnean, gorria da (ez horia)
    const gorriEtaHori = bakarkakoSemaforoa({ fasea: "T1", egunBaliodunak: 4, totalN: 80, phi: 3.0 });
    assert.equal(gorriEtaHori.kolorea, "gorria");

    // Konparazio-semaforoa = kolorerik txarrena
    const konp = konparazioSemaforoa(amT0, amT1);
    assert.equal(konp.kolorea, "gorria");
  });

  it("§7.4: chi2pBalioa zehaztasuna (±0,0005)", () => {
    assertNear(chi2pBalioa(3.841, 1), 0.05, 0.0005, "chi2(3.841, 1)");
    assertNear(chi2pBalioa(5.991, 2), 0.05, 0.0005, "chi2(5.991, 2)");
    assertNear(chi2pBalioa(7.815, 3), 0.05, 0.0005, "chi2(7.815, 3)");
    assertNear(chi2pBalioa(10.0, 4), 0.0404, 0.0005, "chi2(10.0, 4)");
    assertNear(chi2pBalioa(0, 2), 1.0, 0.0005, "chi2(0, 2)");
  });

  it("§7.5: Ertz-kasuak (inoiz ez NaN edo Infinity)", () => {
    const c0 = saioenChi2([{ x: 0, n: 20 }, { x: 0, n: 20 }, { x: 0, n: 20 }]);
    assert.deepEqual(c0, { chi2: 0, df: 2 });

    const c1 = saioenChi2([{ x: 20, n: 20 }, { x: 20, n: 20 }]);
    assert.deepEqual(c1, { chi2: 0, df: 1 });

    const cSingle = saioenChi2([{ x: 10, n: 20 }]);
    assert.deepEqual(cSingle, { chi2: 0, df: 0 });

    const phiDf1 = gainsakabanaketa({
      T0: [{ x: 5, n: 20 }, { x: 15, n: 20 }],
      T1: [{ x: 10, n: 20 }],
      T2: [],
    });
    assert.equal(phiDf1, 1);

    assert.equal(wilson(0, 0), null);

    const w015 = wilson(0, 15)!;
    assert.ok(w015 && Number.isFinite(w015.behea) && Number.isFinite(w015.goia));
    assert.ok(w015.behea >= 0 && w015.goia <= 1);

    const w1515 = wilson(15, 15)!;
    assert.ok(w1515 && Number.isFinite(w1515.behea) && Number.isFinite(w1515.goia));
    assert.ok(w1515.behea >= 0 && w1515.goia <= 1);

    const zZero = egunZBalioa([{ x: 0, n: 20 }, { x: 0, n: 20 }, { x: 0, n: 20 }], 0, 1);
    assert.equal(zZero, 0);

    const mhZero = mantelHaenszelRD([
      { x0: 0, n0: 30, x1: 0, n1: 30 },
      { x0: 0, n0: 30, x1: 0, n1: 30 },
    ])!;
    assert.ok(mhZero);
    assert.ok(Number.isFinite(mhZero.rd));
    assert.ok(Number.isFinite(mhZero.behea));
    assert.ok(Number.isFinite(mhZero.goia));
    assert.ok(Number.isFinite(mhZero.q));
    assert.ok(Number.isFinite(mhZero.pQ));

    assert.equal(chi2pBalioa(0, 3), 1);

    // §7.6.7: Heterogeneotasuna — kontrako estratu argiak (+30 eta -20)
    const mhKontra = mantelHaenszelRD([
      { x0: 20, n0: 100, x1: 50, n1: 100 },
      { x0: 50, n0: 100, x1: 30, n1: 100 },
    ])!;
    assert.equal(mhKontra.heterogeneoa, true);
    assert.equal(mhKontra.kontrakoEmaitzak, true);
  });
});
