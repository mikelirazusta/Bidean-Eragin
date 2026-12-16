export interface LatxaRequestBody {
  ekintza:
    | "aholkularia_eta_hipotesia"
    | "hobetu_hipotesia"
    | "elkarrizketa"
    | "ondorioak_eta_analisia"
    | "sortu_nudge_mezua"
    | "komunitate_txostena";
  esperimentu_id?: string;
  eragile_izena?: string;
  eragile_mota?: string;
  erronka_nagusia?: string;
  pilotu_id?: string;
  pilotu_izena?: string;
  pilotu_deskribapena?: string;
  pilotu_urratsak?: string[];
  hipotesia?: string;
  taldea?: string;
  pertsonak?: string;
  gunea?: string;
  xede_portzentajea?: number;
  nudge_mota?: "abisua" | "zoriontzea" | "bultzada";
  t0_stats?: {
    pct: number;
    count: number;
    euskaraz: number;
    total: number;
    wilson_behea?: number;
    wilson_goia?: number;
  } | null;
  t1_stats?: {
    pct: number;
    count: number;
    euskaraz: number;
    total: number;
    gain?: number;
    wilson_behea?: number;
    wilson_goia?: number;
  } | null;
  t2_stats?: {
    pct: number;
    count: number;
    euskaraz: number;
    total: number;
    gain?: number;
    wilson_behea?: number;
    wilson_goia?: number;
  } | null;
  aldea_tartea?: { d: number; behea: number; goia: number; etiketa?: string } | null;
  ondorioa_testua?: string;
  semaforoa_egoera?: string;
  abisuak?: string[];
  oharrak_zerrenda?: Array<{
    unea: string;
    oharra: string;
    behatzailea: string;
    data: string;
    eragilea?: string;
  }>;
  komunitate_datuak?: {
    eragile_kopurua: number;
    esperimentu_kopurua: number;
    neurketa_kopurua: number;
    elkarrizketa_guztira: number;
    global_t0_pct: number | null;
    global_t1_pct: number | null;
    global_t2_pct: number | null;
    eragile_laburpenak: Array<{
      izena: string;
      mota: string;
      erronka: string;
      pilotua: string;
      hipotesia: string;
      t0_pct: number | null;
      t1_pct: number | null;
      t2_pct: number | null;
    }>;
  };
  uneko_testua?: string;
  messages?: Array<{ role: "user" | "assistant"; content: string }>;
  pilotuak_zerrenda?: Array<{ id: string; izena: string; mota?: string; azpititulua?: string }>;
}

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

const SESSION_COOKIE_NAME = "bidean_session";

function base64UrlToBytes(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function verifyWebSession(
  request: Request,
  rawSecret: string
): Promise<boolean> {
  const cookieHeader = request.headers.get("cookie") || "";
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE_NAME}=([^;]+)`));
  const token = match ? decodeURIComponent(match[1]) : null;
  if (!token || !token.includes(".")) return false;
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) return false;

  try {
    const keyBytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rawSecret));
    const hmacKey = await crypto.subtle.importKey(
      "raw",
      keyBytes,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    const sigBuf = await crypto.subtle.sign("HMAC", hmacKey, new TextEncoder().encode(encoded));
    const expectedSig = bytesToBase64Url(new Uint8Array(sigBuf));
    if (sig !== expectedSig) return false;

    const payloadJson = new TextDecoder().decode(base64UrlToBytes(encoded));
    const decoded = JSON.parse(payloadJson) as { id?: string; role?: string; exp?: number };
    if (!decoded || !decoded.id || !decoded.role) return false;
    if (decoded.exp && decoded.exp < Math.floor(Date.now() / 1000)) return false;
    return true;
  } catch {
    return false;
  }
}

export function stripThinkingBlocks(rawContent: string): string {
  return rawContent
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/<think>[\s\S]*$/gi, "")
    .trim();
}

export function parseLatxaJsonSafely(rawContent: string): Record<string, unknown> | null {
  if (!rawContent || !rawContent.trim()) return null;

  const stripped = stripThinkingBlocks(rawContent)
    .replace(/```json\s*/gi, "")
    .replace(/```\s*/gi, "")
    .trim();

  try {
    const parsed = JSON.parse(stripped);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Continue to extraction
  }

  const match = stripped.match(/\{[\s\S]*\}/);
  if (match) {
    const candidate = match[0];
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      try {
        const repaired = candidate
          .replace(/,\s*([}\]])/g, "$1")
          .replace(/[\u0000-\u0019]+/g, " ");
        const parsed = JSON.parse(repaired);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        // Continue to truncated JSON recovery
      }
    }
  }

  // 4. Truncated JSON recovery (e.g. if output stopped before closing '}')
  const firstBrace = stripped.indexOf("{");
  if (firstBrace !== -1) {
    let partial = stripped.slice(firstBrace).replace(/[\u0000-\u0019]+/g, " ").trim();
    // Try stripping trailing incomplete key/value or comma and closing open brackets/braces
    const attempts = [
      partial.replace(/,\s*$/, "") + "}",
      partial.replace(/,\s*"[^"]*":?\s*[^}\]]*$/, "") + "}",
      partial.replace(/,\s*$/, "") + '"}',
      partial.replace(/,\s*$/, "") + '"]}',
    ];
    for (const attempt of attempts) {
      try {
        const cleaned = attempt.replace(/,\s*([}\]])/g, "$1");
        const parsed = JSON.parse(cleaned);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        // try next
      }
    }
  }

  return null;
}

export function buildLatxaResult(
  ekintza: LatxaRequestBody["ekintza"],
  rawContent: string,
  unekoTestua?: string
): Record<string, unknown> {
  const cleanContent = stripThinkingBlocks(rawContent);
  let parsedData = parseLatxaJsonSafely(rawContent);

  if (!parsedData) {
    if (ekintza === "ondorioak_eta_analisia") {
      parsedData = {
        ondorio_nagusia: cleanContent || "Ezin izan da analisia formatu egituratuan jaso.",
        oharren_analisia: "Ikus ondorio nagusia.",
        balorazio_kuantitatiboa: "Begiratu goiko grafiko eta taulako portzentajeak.",
        hurrengo_urratsak: ["Jarraitu behaketak egiten eta oharrak jasotzen."],
        txosten_laburpena: cleanContent,
      };
    } else if (ekintza === "komunitate_txostena") {
      parsedData = {
        ondorio_orokorra: cleanContent || "Ezin izan da komunitate-txostena formatu egituratuan jaso.",
        joera_kualitatiboak: "Ikus ondorio orokorra.",
        arrakasta_gakoak: "Ikus ondorio orokorra.",
        gomendio_estrategikoak: ["Jarraitu neurketak egiten eta datuak sendotzen."],
        txosten_exekutiboa: cleanContent,
      };
    } else if (ekintza === "hobetu_hipotesia") {
      parsedData = {
        hipotesi_hobetua: cleanContent.replace(/["{}]/g, "").trim() || unekoTestua || "",
        azalpena: "Latxak proposatutako hobekuntza.",
      };
    } else if (ekintza === "sortu_nudge_mezua") {
      parsedData = {
        titulua: "Animo esperimentuarekin!",
        mezua: cleanContent || "Jarraitu pausoz pauso neurketak osatzen.",
      };
    } else {
      parsedData = {
        bat_dator: false,
        egoera: "pilotua_prest",
        zintzotasun_mezua: "Hona hemen Latxaren proposamena:",
        aholkua: cleanContent,
        hipotesia: unekoTestua || "",
      };
    }
  }

  if (parsedData) {
    // Normalizatu testu-eremuak (Latxak array gisa itzultzen baditu, kate bakar bihurtu)
    const stringFields = [
      "ondorio_orokorra",
      "joera_kualitatiboak",
      "arrakasta_gakoak",
      "txosten_exekutiboa",
      "ondorio_nagusia",
      "oharren_analisia",
      "balorazio_kuantitatiboa",
      "txosten_laburpena",
    ];
    for (const key of stringFields) {
      const val = parsedData[key];
      if (Array.isArray(val)) {
        parsedData[key] = val.map((item) => `• ${String(item)}`).join("\n");
      }
    }
  }

  if (
    (ekintza === "ondorioak_eta_analisia" && parsedData.ondorio_nagusia) ||
    (ekintza === "komunitate_txostena" && parsedData.ondorio_orokorra)
  ) {
    parsedData = {
      ...parsedData,
      sortze_data: new Date().toISOString(),
    };
  }

  return parsedData;
}

export function buildLatxaMessages(body: LatxaRequestBody): ChatMessage[] {
  const {
    ekintza,
    eragile_izena,
    eragile_mota,
    erronka_nagusia,
    pilotu_id,
    pilotu_izena,
    pilotu_deskribapena,
    pilotu_urratsak,
    uneko_testua,
    messages,
    pilotuak_zerrenda,
  } = body;

  const pilotuakList =
    Array.isArray(pilotuak_zerrenda) && pilotuak_zerrenda.length > 0
      ? pilotuak_zerrenda
      : [
          {
            id: "barra-barra-txapak",
            izena: "Euskaraz barra-barra txapak",
            mota: "Merkataritza, ostalaritza eta harrera-guneak",
            azpititulua:
              "Langileek txapa bistan eramatea, herritarrek lehen hitza euskaraz egiteko konfiantza izan dezaten",
          },
        ];
  const pilotuLaburpenak = pilotuakList
    .map(
      (p) =>
        `- ID: "${p.id}", Izena: "${p.izena}", Mota: "${p.mota || ""}", Azalpena: "${p.azpititulua || ""}"`
    )
    .join("\n");

  const conversationMessages: ChatMessage[] = [];

  if (ekintza === "aholkularia_eta_hipotesia" || ekintza === "elkarrizketa") {
    const specificPilotContext =
      pilotu_id && pilotu_izena
        ? `\nOHARRA: Erabiltzaileak dagoeneko "${pilotu_izena}" (ID: "${pilotu_id}") pilotua hautatu du (${pilotu_deskribapena || ""}). Sortu hipotesia zuzenean pilotu horretarako ("bat_dator": true, "egoera": "pilotua_prest", "pilotu_mota": "existitzen_dena", "pilotu_id": "${pilotu_id}", "pilotu_berria": null).`
        : "";

    const systemPrompt = `Bidean Eragin egitasmoko aholkulari soziolinguistikoa eta portaera-ekonomian aditua zara.
Zure helburua da entitate bati (denda, enpresa, ikastetxe, elkarte edo zerbitzu bati) bere erronkari aurre egiteko soluziorik zintzoena, zientifikoena eta aproposena eraikitzen laguntzea, ELKARRIZKETA GIDATU baten bidez.

SISTEMAN DAUDEN PILOTUAK:
${pilotuLaburpenak}
${specificPilotContext}

ZURE JOKABIDE-ARAUAK (ZINTZOTASUNA ETA KO-DISEINUA):
1. Aztertu entitatearen erronka eta mezu-historia:
- Katalogoan dagoen piloturen batek bete-betean eta zuzenean balio badio:
  * Ezarri "bat_dator": true
  * Ezarri "egoera": "pilotua_prest"
  * Ezarri "pilotu_mota": "existitzen_dena"
  * Ezarri "pilotu_id": dagokion katalogoko IDa
  * Ezarri "pilotu_berria": null (EZ sortu pilotu berririk katalogokoak balio badu!)
  * Sortu hipotesia eta eremu guztiak.
- Katalogoan EZ BADAUKAGU erronka horri zuzenean erantzuten dion piloturik:
  * Erabiltzaileak bere erronka aipatu berri badu eta oraindik xehetasunak falta badira:
    - Ezarri "bat_dator": false
    - Ezarri "egoera": "galderak_behar_dira"
    - Ezarri "pilotu_berria": null
    - "zintzotasun_mezua": "Plataforman ez dago zure erronkari zuzenean erantzuten dion pilotu/hipotesirik sortua. Izan zaitez lehenengoa! Elkarrekin diseinatuko dugu zure neurriko esku-hartzea."
    - "galderak": Egin 2 edo 3 galdera zehatz eta lagungarri (adib.: 1. Zein espazio edo momentu zehatzetan gertatzen da erdarazko inertzia? 2. Zer ekintza edo euskarri txiki litzateke erosoa eta errealista zuen lantaldearentzat?).
    - "aholkua": Aholku soziolinguistiko labur eta motibagarria.
  * Erabiltzaileak galderak dagoeneko erantzun baditu:
    - Ezarri "bat_dator": false
    - Ezarri "egoera": "pilotua_prest"
    - Ezarri "pilotu_mota": "berria"
    - "zintzotasun_mezua": "Bikain! Zure erantzunekin pilotu berri hau diseinatu dugu elkarrekin:"
    - "pilotu_berria": Diseinatu pilotu osoa (izena, azpititulua, deskribapena, mota, adibidea, urratsak, ikonoa, kolorea).
    - "hipotesia", "taldea", "pertsonak", "gunea", "xede_portzentajea", "behaketa_aholkuak" sortu erantzunetan oinarrituta.

ERANTZUN BETI ETA SALBUESPENIK GABE JSON FORMATU BALIOZKOAN (markdown blokerik gabe, \`\`\` gabe):
{
  "bat_dator": true edo false,
  "egoera": "pilotua_prest" edo "galderak_behar_dira",
  "zintzotasun_mezua": "Azalpen zintzoa erabiltzaileari.",
  "aholkua": "Aholku soziolinguistikoa.",
  "galderak": ["1. galdera zehatza?", "2. galdera zehatza?"],
  "pilotu_mota": "existitzen_dena" edo "berria",
  "pilotu_id": "Existitzen denaren IDa edo null",
  "pilotu_berria": {
    "izena": "Pilotu berriaren izena",
    "azpititulua": "Dinamika zer den laburbiltzen duen esaldi bat",
    "deskribapena": "Portaera-aldaketa zergatik eta nola gertatuko den",
    "mota": "Sektorea",
    "adibidea": "Adibide praktikoa",
    "urratsak": [
      "1. Lantaldearekin erronka adostu eta dinamika aurkeztu.",
      "2. T0 hasierako neurketa egin.",
      "3. Dinamika espazioan aktibatu.",
      "4. T1 neurketa egin.",
      "5. T2 neurketa egin 14-21 egunera."
    ],
    "ikonoa": "Sparkles",
    "kolorea": "emerald"
  },
  "taldea": "Nork",
  "pertsonak": "Norekin",
  "gunea": "Non",
  "xede_portzentajea": 20,
  "hipotesia": "Gure ustez, ...",
  "behaketa_aholkuak": ["1. aholkua", "2. aholkua"]
}`;

    conversationMessages.push({ role: "system", content: systemPrompt });

    if (messages && Array.isArray(messages) && messages.length > 0) {
      for (const msg of messages) {
        conversationMessages.push({
          role: msg.role === "assistant" ? "assistant" : "user",
          content: msg.content,
        });
      }
    } else {
      conversationMessages.push({
        role: "user",
        content: `Entitatearen datuak:
- Izena: "${eragile_izena || "Entitatea"}"
- Mota: "${eragile_mota || "orokorra"}"
- Erronka nagusia: "${erronka_nagusia || "Egunerokoan lehen hitza eta elkarrizketak euskaraz piztea"}"${
          pilotu_izena
            ? `\n- Hautatutako pilotua: "${pilotu_izena}" (${pilotu_deskribapena || ""})\n- Pilotuaren urratsak: ${(pilotu_urratsak || []).join(" | ")}`
            : ""
        }`,
      });
    }
  } else if (ekintza === "ondorioak_eta_analisia") {
    const {
      eragile_izena: eIzena,
      erronka_nagusia: eErronka,
      pilotu_izena: pIzena,
      hipotesia: eHipo,
      t0_stats: t0,
      t1_stats: t1,
      t2_stats: t2,
      aldea_tartea: aldeaT,
      ondorioa_testua: ondorioTestua,
      semaforoa_egoera: semaforoEgoera,
      abisuak,
      oharrak_zerrenda: oharrak,
    } = body;

    const ondorioBlokea = ondorioTestua
      ? `Datuen ondorioa hau da: «${ondorioTestua}». Ez kontraesan ondorio hori, eta ez esan hipotesia egiaztatu denik aldea zoriz azal badaiteke. Zalantza badago, esan argi eta lasai, eta azaldu zer neurtu beharko litzatekeen jakiteko. Motibatu jarraitzera, ez emaitzak puztuz.`
      : `Ez esan hipotesia egiaztatu denik aldea zoriz azal badaiteke. Zalantza badago, esan argi eta lasai, eta azaldu zer neurtu beharko litzatekeen jakiteko. Motibatu jarraitzera, ez emaitzak puztuz.`;

    const systemPrompt = `Bidean Eragin egitasmoko ebaluatzaile soziolinguistikoa eta portaera-ekonomian aditua zara.
Zure zeregina da entitate batek burututako esperimentuaren datu kuantitatiboak (faseko emaitzak, Wilson zalantza-tarteak eta faseen arteko aldeak) eta behatzaileek idatzitako OHAR KUALITATIBOAK batera aztertzea, eta lantaldearentzako ondorio zintzo, zorrotz eta lagungarri bat osatzea.

GARRANTZITSUA:
1. ${ondorioBlokea}
2. Erreparatu bereziki behatzaileen oharrei (bezeroen erreakzioak, langileen jarrerak, zailtasunak, pasadizoak, etiketa kualitatiboak). Ohar horiek azaldu eta balioetsi behar dituzu, datu hutsetatik harago doan ikuspegia emateko.
3. balorazio_kuantitatiboa eremuak fase bakoitzaren Wilson zalantza-tarteak eta faseen arteko aldearen tartea aipatu behar ditu. Ez erabili p-baliorik edo estatistika-jargoirik.
4. Eman hurrengo urrats egingarri eta praktikoak (zer neurtu beharko litzatekeen zalantza murrizteko edo ohitura sendotzeko).

ERANTZUN BETI ETA SALBUESPENIK GABE JSON FORMATUAN (markdown gabe, \`\`\` gabe):
{
  "ondorio_nagusia": "Emaitzen eta bilakaeraren interpretazio orokor argia eta zintzoa (1-2 paragrafo).",
  "oharren_analisia": "Behatzaileen ohar kualitatiboetatik ateratako gako nagusiak: zer portaera-aldaketa ikusi diren kalean/espazioan, zer erresistentzia edo inertzia agertu diren eta zer indargune nabarmendu diren.",
  "balorazio_kuantitatiboa": "Faseen arteko datuen (% emaitza, Wilson tarteak, faseen arteko aldea eta bere tartea, saio kopurua) balorazio zehatza eta zintzoa.",
  "hurrengo_urratsak": [
    "1. gomendio praktikoa",
    "2. gomendio praktikoa",
    "3. gomendio praktikoa"
  ],
  "txosten_laburpena": "Lantaldearekin, zuzendaritzarekin edo bezeroekin partekatzeko orri bateko laburpen narratibo zintzo eta ulergarria."
}`;

    const oharrakTestua =
      oharrak && oharrak.length > 0
        ? oharrak
            .map((o) => `- [${o.unea}] (${o.behatzailea || "Ezezaguna"}): "${o.oharra}"`)
            .join("\n")
        : "(Ez dago testuzko ohar kualitatiborik jasoa saioetan)";

    const fmtWilson = (s?: { wilson_behea?: number; wilson_goia?: number } | null) =>
      s && s.wilson_behea !== undefined && s.wilson_goia !== undefined
        ? `, Wilson tartea: %${s.wilson_behea}–%${s.wilson_goia}`
        : "";

    const kuantitatiboaTestua = `
- T0 (hasierakoa): ${t0 ? `%${t0.pct} euskara (${t0.count} saiotan, ${t0.euskaraz}/${t0.total} elkarrizketa${fmtWilson(t0)})` : "Oraindik ez dago neurtuta"}
- T1 (esku-hartzea): ${t1 ? `%${t1.pct} euskara (${t1.count} saiotan, ${t1.euskaraz}/${t1.total} elkarrizketa${fmtWilson(t1)})` : "Oraindik ez dago neurtuta"}
- T2: ${t2 ? `%${t2.pct} euskara (${t2.count} saiotan, ${t2.euskaraz}/${t2.total} elkarrizketa${fmtWilson(t2)})` : "Oraindik ez dago neurtuta"}
- Faseen arteko aldea: ${aldeaT ? `${aldeaT.etiketa || "T1 − T0"}: ${aldeaT.d >= 0 ? "+" : ""}${aldeaT.d} puntu (tartea: ${aldeaT.behea}etik ${aldeaT.goia}ra)` : "Ez dago kalkulatzeko bi faserik"}
- Datuen ondorioa: ${ondorioTestua || "Oraindik ez dago bi faseren alderaketarik"}
- Semaforoaren egoera: ${semaforoEgoera || "Ez dago zehaztuta"}
- Abisuak: ${abisuak && abisuak.length > 0 ? abisuak.join(" | ") : "Abisurik ez"}`;

    conversationMessages.push({ role: "system", content: systemPrompt });
    conversationMessages.push({
      role: "user",
      content: `Esperimentuaren datuak:
- Entitatea: "${eIzena || "Entitatea"}"
- Erronka nagusia: "${eErronka || "Euskarazko elkarrizketak piztea"}"
- Pilotua: "${pIzena || "Esku-hartze pilotua"}"
- Hasierako hipotesia: "${eHipo || ""}"

Datu kuantitatiboak:${kuantitatiboaTestua}

Behatzaileen ohar kualitatiboak saioetan:
${oharrakTestua}

Egin ezazu analisi kualitatibo sakona eta idatzi lantaldearentzako txosten narratiboa.`,
    });
  } else if (ekintza === "sortu_nudge_mezua") {
    const {
      eragile_izena: eIzena,
      eragile_mota: eMota,
      erronka_nagusia: eErronka,
      pilotu_izena: pIzena,
      hipotesia: eHipo,
      nudge_mota: nMota,
      t0_stats: t0,
      t1_stats: t1,
      t2_stats: t2,
    } = body;

    const systemPrompt = `Bagera Euskaltzaleen Elkarteko Bidean Eragin egitasmoko koordinatzaile soziolinguistikoa zara.
Zure zeregina da entitate bati bidaltzeko bultzada-mezu (nudge) labur, bero, pertsonalizatu eta motibagarri bat idaztea, bere esperimentuaren egungo egoeraren arabera.

Mezu motak:
- "bultzada": Esku-hartzea edo neurketa egitera animatzeko mezu positiboa.
- "zoriontzea": Lortutako urratsak edo igoerak txalotzeko eta ohitura eusteko mezua.
- "abisua": Epeak edo falta den neurketa-fasea (T0, T1 edo T2) gogorarazteko mezu adeitsua.

ERANTZUN BETI JSON FORMATUAN (markdown gabe):
{
  "titulua": "Izenburu labur eta erakargarria (emojiekin, gehienez 65 karaktere)",
  "mezua": "Entitateari zuzendutako 2-3 esaldiko mezu hurbila, bere datu eta erronkari erreferentzia eginez."
}`;

    conversationMessages.push({ role: "system", content: systemPrompt });
    conversationMessages.push({
      role: "user",
      content: `Entitatearen datuak:
- Izena: "${eIzena || "Entitatea"}" (${eMota || "orokorra"})
- Erronka: "${eErronka || "Euskararen erabilera sustatzea"}"
- Pilotua: "${pIzena || "Oraindik aukeratu gabe"}"
- Hipotesia: "${eHipo || "Zehaztu gabe"}"
- Mezu mota: "${nMota || "bultzada"}"
- T0: ${t0 ? `%${t0.pct} (${t0.count} saio)` : "Neurtu gabe"}
- T1: ${t1 ? `%${t1.pct} (${t1.count} saio, +%${t1.gain ?? 0})` : "Neurtu gabe"}
- T2: ${t2 ? `%${t2.pct} (${t2.count} saio, +%${t2.gain ?? 0})` : "Neurtu gabe"}`,
    });
  } else if (ekintza === "komunitate_txostena") {
    const { komunitate_datuak: kDatuak, oharrak_zerrenda: oharrak } = body;

    const systemPrompt = `Bagera Euskaltzaleen Elkarteko Bidean Eragin egitasmoko ikertzaile soziolinguistiko nagusia zara.
Donostiako entitate guztiek egindako esperimentuen datu kuantitatiboak eta behatzaileen ohar kualitatiboak gurutzatu behar dituzu, komunitate osoko TXOSTEN EXEKUTIBO BATERATU zintzo eta zorrotz bat sortzeko.

HIZKERA ETA ZINTZOTASUN ARAUAK (NAHITAEZKOAK):
1. INOIZ EZ erabili "frogatu da", "baieztatu da", "egiaztatu da" edo "esanguratsua" bezalako esaldiak.
2. Lagin txikiak, egun gutxi edo merkatu/toki bereko postuak badira, esan argi eta lasai ("oraindik goizegi da ondorio sendoak ateratzeko", "aldea zoriz azal daiteke", "datu gehiago behar dira"). Ez puztu inoiz emaitzak.
3. Euskara batua erabili, Gipuzkoako erabilerari egokitua ("gabe", inoiz ez "barik").
4. JSONeko eremu guztiak (gomendio_estrategikoak izan ezik) TESTU-KATE BAKARRAK (string) izan behar dira, EZ array-ak.

ERANTZUN BETI JSON FORMATU BALIOZKOAN (markdown gabe, \`\`\` gabe):
{
  "ondorio_orokorra": "Donostiako komunitatearen bilakaera soziolinguistikoaren balorazio global zintzoa (1-2 paragrafo).",
  "joera_kualitatiboak": "Entitate guztietako behatzaileen oharretan errepikatzen diren portaera-ereduak, inertziak eta erreakzioak (testu-kate bakarra).",
  "arrakasta_gakoak": "Emaitza onenak lortu dituzten esperimentu eta sektoreetan funtzionatu duten gako praktikoak eta mugak (testu-kate bakarra).",
  "gomendio_estrategikoak": [
    "Koordinazio-taldearentzako 1. gomendio estrategikoa",
    "Koordinazio-taldearentzako 2. gomendio estrategikoa",
    "Hurrengo faseetarako 3. gomendioa"
  ],
  "txosten_exekutiboa": "Udalarekin, bazkideekin edo prentsarekin partekatzeko laburpen narratibo osoa, zintzoa eta profesionala (testu-kate bakarra)."
}`;

    const entitateZerrenda = (kDatuak?.eragile_laburpenak || [])
      .map(
        (e) =>
          `- ${e.izena} (${e.mota}): Pilotua="${e.pilotua}", T0=${e.t0_pct !== null ? `%${e.t0_pct}` : "-"}, T1=${e.t1_pct !== null ? `%${e.t1_pct}` : "-"}, T2=${e.t2_pct !== null ? `%${e.t2_pct}` : "-"}`
      )
      .join("\n");

    const oharrakTestua =
      oharrak && oharrak.length > 0
        ? oharrak
            .slice(0, 35)
            .map((o) => `- [${o.eragilea || "Entitatea"} | ${o.unea}]: "${o.oharra}"`)
            .join("\n")
        : "(Oraindik ez dago ohar kualitatiborik jasota)";

    conversationMessages.push({ role: "system", content: systemPrompt });
    conversationMessages.push({
      role: "user",
      content: `Komunitate osoko datuak:
- Entitate aktiboak: ${kDatuak?.eragile_kopurua ?? 0}
- Esperimentuak: ${kDatuak?.esperimentu_kopurua ?? 0}
- Behaketa-saioak guztira: ${kDatuak?.neurketa_kopurua ?? 0} (${kDatuak?.elkarrizketa_guztira ?? 0} elkarrizketa behatuta)
- Batez besteko bilakaera: T0=${kDatuak?.global_t0_pct !== null ? `%${kDatuak?.global_t0_pct}` : "-"} -> T1=${kDatuak?.global_t1_pct !== null ? `%${kDatuak?.global_t1_pct}` : "-"} -> T2=${kDatuak?.global_t2_pct !== null ? `%${kDatuak?.global_t2_pct}` : "-"}

Entitateen banakako bilakaera:
${entitateZerrenda || "(Daturik ez)"}

Behatzaileen ohar kualitatiboak:
${oharrakTestua}

Sortu komunitate osoko txosten soziolinguistiko bateratua.`,
    });
  } else {
    const systemPrompt = `Bidean Eragin egitasmoko euskal hizkuntza-aholkularia eta soziolinguista zara.
Erabiltzaileak idatzitako hipotesia edo zirriborroa aztertu eta soziolinguistikoki zehatzagoa, neurgarriagoa, naturalagoa eta euskaraz bikaina proposatu behar duzu ("Gure ustez, ..." egitura mantenduz).

Erantzun BETI JSON formatu baliozkoan bakarrik, markdownik gabe:
{
  "hipotesi_hobetua": "Gure ustez, ... (hipotesiaren formulazio hobetua eta profesionala)",
  "azalpena": "Zergatik den hobea formulazio hau (esaldi labur bat)."
}`;

    conversationMessages.push({ role: "system", content: systemPrompt });
    conversationMessages.push({
      role: "user",
      content: `Uneko hipotesia: "${uneko_testua || body.hipotesia || ""}"
Pilotua: "${pilotu_izena || pilotu_id || "orokorra"}"
Entitatea: "${eragile_izena || "Entitatea"}" (${eragile_mota || "orokorra"})
Erronka: "${erronka_nagusia || ""}"
Nork (taldea): "${body.taldea || ""}" | Norekin (pertsonak): "${body.pertsonak || ""}" | Non (gunea): "${body.gunea || ""}" | Xede portzentajea: +%${body.xede_portzentajea || 20}`,
    });
  }

  return conversationMessages;
}

/**
 * Proxies Latxa's OpenAI-compatible SSE stream with near-zero CPU overhead
 * (critical for Netlify Edge Functions' 50ms CPU budget while supporting 2+ minute responses).
 */
export function createLatxaProxyResponse(params: {
  apiUrl: string;
  apiKey: string;
  model: string;
  messages: ChatMessage[];
  ekintza: LatxaRequestBody["ekintza"];
  unekoTestua?: string;
  mode?: "sse" | "json";
}): Response {
  const cleanUrl = params.apiUrl.trim().replace(/\/+$/, "");
  const cleanKey = params.apiKey.trim();
  const cleanModel = params.model.trim() || "Latxa3";
  const endpoint = `${cleanUrl}/chat/completions`;
  const encoder = new TextEncoder();
  const mode = params.mode || "json";

  if (mode === "json") {
    // Backward-compatible whitespace-padded JSON stream for any client calling res.json()
    const jsonStream = new ReadableStream<Uint8Array>({
      async start(controller) {
        controller.enqueue(encoder.encode(" "));
        const keepAlive = setInterval(() => {
          try {
            controller.enqueue(encoder.encode(" "));
          } catch {}
        }, 3000);

        const finishJson = (obj: unknown) => {
          clearInterval(keepAlive);
          try {
            controller.enqueue(encoder.encode(JSON.stringify(obj)));
            controller.close();
          } catch {}
        };

        const abortController = new AbortController();
        const timeoutId = setTimeout(() => abortController.abort(), 170000);

        try {
          const res = await fetch(endpoint, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${cleanKey}`,
            },
            body: JSON.stringify({
              model: cleanModel,
              messages: params.messages,
              temperature: 0.4,
              top_p: 0.9,
              max_tokens: 12288,
              stream: true,
            }),
            signal: abortController.signal,
          });

          if (!res.ok) {
            const errText = await res.text().catch(() => "");
            finishJson({
              success: false,
              error: `Errorea Latxaren zerbitzariarekin konektatzean (${res.status}): ${errText.slice(0, 200)}`,
            });
            return;
          }

          let rawContent = "";
          const ct = res.headers.get("content-type") || "";
          if (ct.includes("text/event-stream") && res.body) {
            const reader = res.body.getReader();
            const decoder = new TextDecoder();
            let buffer = "";
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split("\n");
              buffer = lines.pop() || "";
              for (const line of lines) {
                const trimmed = line.trim();
                if (!trimmed.startsWith("data:")) continue;
                const payload = trimmed.slice(5).trim();
                if (!payload || payload === "[DONE]") continue;
                // Only JSON.parse lines that actually contain a "content" delta (saves Edge CPU on reasoning chunks!)
                if (!payload.includes('"content"')) continue;
                try {
                  const chunk = JSON.parse(payload);
                  const delta = chunk.choices?.[0]?.delta;
                  if (delta && typeof delta.content === "string") {
                    rawContent += delta.content;
                  }
                } catch {}
              }
            }
          } else {
            const text = await res.text();
            try {
              const outer = JSON.parse(text);
              rawContent = outer?.choices?.[0]?.message?.content || "";
            } catch {
              rawContent = text;
            }
          }

          if (!rawContent.trim()) {
            finishJson({
              success: false,
              error: "Latxak ez du erantzunik itzuli. Saiatu berriro.",
            });
            return;
          }

          const parsedData = buildLatxaResult(params.ekintza, rawContent, params.unekoTestua);
          finishJson({ success: true, data: parsedData });
        } catch (err) {
          finishJson({
            success: false,
            error:
              err instanceof Error
                ? err.name === "AbortError"
                  ? "Latxak denbora gehiegi behar izan du erantzuteko. Saiatu berriro."
                  : `Konexio-errorea Latxarekin: ${err.message}`
                : "Errore ezezaguna Latxarekin konektatzean.",
          });
        } finally {
          clearTimeout(timeoutId);
          clearInterval(keepAlive);
        }
      },
    });

    return new Response(jsonStream, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const sendErrorEvent = (message: string) => {
        try {
          controller.enqueue(
            encoder.encode(`event: latxa_error\ndata: ${JSON.stringify({ error: message })}\n\n`)
          );
        } catch {}
      };

      // Bidali berehala SSE iruzkina goiburuak eta konexioa irekita mantentzeko (0ms TTFB)
      controller.enqueue(encoder.encode(": ping\n\n"));
      const keepAlive = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": ping\n\n"));
        } catch {}
      }, 3000);

      const abortController = new AbortController();
      const timeoutId = setTimeout(() => abortController.abort(), 170000);

      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${cleanKey}`,
          },
          body: JSON.stringify({
            model: cleanModel,
            messages: params.messages,
            temperature: 0.4,
            top_p: 0.9,
            max_tokens: 12288,
            stream: true,
          }),
          signal: abortController.signal,
        });

        if (!res.ok) {
          const errText = await res.text().catch(() => "");
          sendErrorEvent(
            `Errorea Latxaren zerbitzariarekin konektatzean (${res.status}): ${errText.slice(0, 200)}`
          );
          return;
        }

        const ct = res.headers.get("content-type") || "";
        if (ct.includes("text/event-stream") && res.body) {
          // Geratu kanpoko setInterval-a, eta bidali ": ping\n\n" bakarrik lerro oso baten amaieran (\n) eta 4s isilik badago
          clearInterval(keepAlive);
          const reader = res.body.getReader();
          let pendingRead: Promise<ReadableStreamReadResult<Uint8Array>> | null = null;
          let safeForPing = true;

          while (true) {
            if (!pendingRead) {
              pendingRead = reader.read();
            }
            let pingTimer: ReturnType<typeof setTimeout> | undefined;
            const pingPromise = new Promise<"ping">((resolve) => {
              pingTimer = setTimeout(() => resolve("ping"), 4000);
            });
            const outcome = await Promise.race([pendingRead, pingPromise]);
            if (pingTimer !== undefined) clearTimeout(pingTimer);

            if (outcome === "ping") {
              if (safeForPing) {
                controller.enqueue(encoder.encode(": ping\n\n"));
              }
              continue;
            }

            pendingRead = null;
            const { done, value } = outcome;
            if (done) break;
            if (value && value.byteLength > 0) {
              controller.enqueue(value);
              safeForPing = value[value.byteLength - 1] === 10; // '\n'
            }
          }
        } else {
          clearInterval(keepAlive);
          const text = await res.text();
          controller.enqueue(
            encoder.encode(`event: latxa_json\ndata: ${JSON.stringify({ raw: text })}\n\n`)
          );
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.name === "AbortError"
              ? "Latxak denbora gehiegi behar izan du erantzuteko. Saiatu berriro."
              : `Konexio-errorea Latxarekin: ${err.message}`
            : "Errore ezezaguna Latxarekin konektatzean.";
        sendErrorEvent(msg);
      } finally {
        clearTimeout(timeoutId);
        clearInterval(keepAlive);
        try {
          controller.close();
        } catch {}
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
