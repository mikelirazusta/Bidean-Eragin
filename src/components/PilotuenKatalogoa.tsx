"use client";

import React, { useState } from "react";
import { callLatxaApi } from "@/lib/latxaClient";
import {
  Sparkles,
  BadgeCheck,
  Star,
  Flame,
  MessageCircleHeart,
  Store,
  Award,
  Heart,
  ArrowRight,
  CheckCircle,
  Clock,
  Layers,
  FileText,
  X,
  Printer,
  PlusCircle,
  Check,
  HelpCircle,
  Shield,
  Tag,
  Pencil,
  Trash2,
  Upload,
  Download,
  Eye,
  Paperclip,
  Bot,
  Lightbulb,
  RotateCcw,
  Search,
  TrendingUp,
} from "lucide-react";
import { useApp, parsePilotuMaterialak, getPublicEragileLabel } from "@/context/AppContext";
import LiburutegiEmaitzaTxartela from "@/components/LiburutegiEmaitzaTxartela";
import type { Pilotua, PilotuMateriala } from "@/lib/db";
import {
  aldea,
  parseProtokoloa,
  neurketaEgoera,
  formatAldeaTarteaEu,
} from "@/lib/estatistika";
import MadLibsSortzailea from "./MadLibsSortzailea";

const AVAILABLE_ICONS = [
  { id: "BadgeCheck", label: "Txapa / Ikurra", icon: BadgeCheck },
  { id: "Store", label: "Denda / Merkataritza", icon: Store },
  { id: "MessageCircleHeart", label: "Agurra / Hitza", icon: MessageCircleHeart },
  { id: "Star", label: "Erreferentea", icon: Star },
  { id: "Flame", label: "Erronka / Sua", icon: Flame },
  { id: "Award", label: "Lorpena", icon: Award },
  { id: "Sparkles", label: "Portaera-bultzada", icon: Sparkles },
];

const AVAILABLE_COLORS = [
  { id: "emerald", label: "Berdea", bg: "bg-emerald-500", ring: "ring-emerald-400" },
  { id: "sky", label: "Urdina", bg: "bg-sky-500", ring: "ring-sky-400" },
  { id: "amber", label: "Laranja", bg: "bg-amber-500", ring: "ring-amber-400" },
  { id: "indigo", label: "Morea", bg: "bg-indigo-500", ring: "ring-indigo-400" },
  { id: "rose", label: "Gorrixka", bg: "bg-rose-500", ring: "ring-rose-400" },
];

function formatFileSize(bytes?: number): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function PilotuenKatalogoa() {
  const {
    pilotuak,
    eragileak,
    esperimentuak,
    neurketak,
    pilotuEmaitzak: serverPilotuEmaitzak,
    liburutegiEmaitzak,
    activeEragilea,
    currentUser,
    createPilotua,
    updatePilotua,
    deletePilotua,
    createEsperimentua,
    setActiveTab,
    setObservationConfig,
    triggerConfetti,
    uiTexts,
  } = useApp();
  const [selectedPilot, setSelectedPilot] = useState<Pilotua | null>(null);

  // Zikloa osatu duten hipotesien/pilotuen zerrenda iragazgarria
  const [hypoSearch, setHypoSearch] = useState<string>("");
  const [hypoSort, setHypoSort] = useState<"eragina" | "konfiantza" | "esperimentuak">("eragina");
  const [highlightedPilotId, setHighlightedPilotId] = useState<string | null>(null);

  const handleJumpToPilotCard = (pilotuId: string) => {
    setHighlightedPilotId(pilotuId);
    const el = document.getElementById(`pilot-card-${pilotuId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    window.setTimeout(() => {
      setHighlightedPilotId((prev) => (prev === pilotuId ? null : prev));
    }, 3000);
  };

  const getPhaseTotals = (expId: string, phase: "T0" | "T1" | "T2") => {
    const list = neurketak.filter((n) => n.esperimentu_id === expId && n.unea === phase);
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

  const isZikloOsatua = (exp: (typeof esperimentuak)[number]): boolean => {
    const t0 = getPhaseTotals(exp.id, "T0");
    const t1 = getPhaseTotals(exp.id, "T1");
    const t2 = getPhaseTotals(exp.id, "T2");
    if (t0.count === 0 || t1.count === 0 || t2.count === 0) return false;
    if (exp.estatusa === "Amaituta") return true;
    const saioMin = exp.saio_gutxienekoa || 4;
    const nMin = exp.n_gutxienekoa || 20;
    const protokoloa = parseProtokoloa(exp.protokoloa_json);
    const expN = neurketak.filter((n) => n.esperimentu_id === exp.id);
    const osoak = (p: "T0" | "T1" | "T2") =>
      expN.filter((n) => n.unea === p && neurketaEgoera(n, { nGutxienekoa: nMin, protokoloa }).osoa).length;
    return osoak("T0") >= saioMin && osoak("T1") >= saioMin && osoak("T2") >= saioMin;
  };

  // Pilotu / hipotesi bakoitzaren emaitza bateratuak (ZIKLOA OSATU DUTENAK BAKARRIK)
  // Zerbitzarian kalkulatutako komunitate osoko datu agregatu eta anonimoak erabiltzen dira
  // (admin zein entitate arruntek emaitza bateratu berberak ikus ditzaten).
  const pilotuEmaitzak = React.useMemo(() => {
    if (serverPilotuEmaitzak && serverPilotuEmaitzak.length > 0) {
      return serverPilotuEmaitzak
        .map((stat) => {
          const pilotu = pilotuak.find((p) => p.id === stat.pilotu_id);
          if (!pilotu) return null;
          return {
            pilotu,
            esperimentuKopurua: stat.esperimentuKopurua,
            neurketaKopurua: stat.neurketaKopurua,
            elkarrizketaKopurua: stat.elkarrizketaKopurua,
            eraginPuntu: stat.eraginPuntu,
            diff: stat.diff,
            konfiantza: stat.konfiantza,
            konfiantzaRank: stat.konfiantzaRank,
            konfiantzaArrazoia: stat.konfiantzaArrazoia,
            konfiantzaPuntuak: stat.konfiantzaPuntuak,
            konfiantzaXehakapena: stat.konfiantzaXehakapena,
            heterogeneoa: Boolean(stat.heterogeneoa),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);
    }

    return pilotuak
      .map((pilotu) => {
        const completedExps = esperimentuak.filter(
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
          pilotu,
          esperimentuKopurua: completedExps.length,
          neurketaKopurua,
          elkarrizketaKopurua,
          eraginPuntu,
          diff,
          konfiantza,
          konfiantzaRank,
          konfiantzaArrazoia: undefined,
          konfiantzaPuntuak: undefined,
          konfiantzaXehakapena: undefined,
          heterogeneoa: false,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [pilotuak, esperimentuak, neurketak, serverPilotuEmaitzak]);

  const filteredPilotuEmaitzak = React.useMemo(() => {
    const q = hypoSearch.trim().toLowerCase();
    return pilotuEmaitzak
      .filter((item) => {
        if (!q) return true;
        return `${item.pilotu.izena} ${item.pilotu.mota} ${item.pilotu.azpititulua}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => {
        if (hypoSort === "eragina") return b.eraginPuntu - a.eraginPuntu;
        if (hypoSort === "konfiantza") {
          if (b.konfiantzaRank !== a.konfiantzaRank) return b.konfiantzaRank - a.konfiantzaRank;
          return b.eraginPuntu - a.eraginPuntu;
        }
        return b.esperimentuKopurua - a.esperimentuKopurua;
      });
  }, [pilotuEmaitzak, hypoSearch, hypoSort]);

  // Latxa Copilot state
  const [copilotChallenge, setCopilotChallenge] = useState<string>("");
  const [isCopilotLoading, setIsCopilotLoading] = useState<boolean>(false);
  const [copilotHistory, setCopilotHistory] = useState<Array<{ role: "user" | "assistant"; content: string }>>([]);
  const [questionAnswers, setQuestionAnswers] = useState<Record<number, string>>({});
  const [userFollowUpAnswer, setUserFollowUpAnswer] = useState<string>("");
  const [isEditingCopilotProposal, setIsEditingCopilotProposal] = useState<boolean>(false);
  const [isImprovingCopilotHypo, setIsImprovingCopilotHypo] = useState<boolean>(false);
  const [copilotHypoExplanation, setCopilotHypoExplanation] = useState<string | null>(null);
  const [copilotResult, setCopilotResult] = useState<{
    bat_dator?: boolean;
    egoera?: "pilotua_prest" | "galderak_behar_dira";
    zintzotasun_mezua?: string;
    aholkua?: string;
    galderak?: string[];
    pilotu_mota?: "existitzen_dena" | "berria";
    pilotu_id?: string | null;
    pilotu_berria?: {
      izena: string;
      azpititulua: string;
      deskribapena: string;
      mota: string;
      adibidea?: string;
      urratsak?: string[];
      ikonoa?: string;
      kolorea?: string;
    } | null;
    taldea?: string;
    pertsonak?: string;
    gunea?: string;
    xede_portzentajea?: number;
    hipotesia?: string;
    behaketa_aholkuak?: string[];
  } | null>(null);
  const [copilotChoice, setCopilotChoice] = useState<"berria" | "existitzen_dena">("berria");
  const [copilotError, setCopilotError] = useState<string | null>(null);
  const [isApplyingCopilot, setIsApplyingCopilot] = useState<boolean>(false);
  const [pilotToDelete, setPilotToDelete] = useState<Pilotua | null>(null);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (pilotToDelete) setPilotToDelete(null);
      else if (showMaterialsPilot) setShowMaterialsPilot(null);
      else if (showCreateModal) setShowCreateModal(false);
      else if (selectedPilot) setSelectedPilot(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  // Initialize copilotChallenge when activeEragilea changes
  React.useEffect(() => {
    if (activeEragilea?.erronka_nagusia && !copilotChallenge) {
      setCopilotChallenge(activeEragilea.erronka_nagusia);
    }
  }, [activeEragilea, copilotChallenge]);

  const handleAskLatxaCopilot = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!copilotChallenge.trim()) return;

    setIsCopilotLoading(true);
    setCopilotError(null);
    setCopilotResult(null);
    setQuestionAnswers({});
    setUserFollowUpAnswer("");
    setIsEditingCopilotProposal(false);
    setCopilotHypoExplanation(null);

    const initialUserMsg = `Entitatearen erronka: "${copilotChallenge.trim()}" (Entitatea: ${activeEragilea?.izena || "Entitatea"}, Mota: ${activeEragilea?.mota || "orokorra"})`;
    const newHistory: Array<{ role: "user" | "assistant"; content: string }> = [{ role: "user", content: initialUserMsg }];
    setCopilotHistory(newHistory);

    try {
      const json = await callLatxaApi<NonNullable<typeof copilotResult>>({
        ekintza: "aholkularia_eta_hipotesia",
        pilotuak_zerrenda: pilotuak.map((p) => ({
          id: p.id,
          izena: p.izena,
          mota: p.mota,
          azpititulua: p.azpititulua,
        })),
        eragile_izena: activeEragilea?.izena || "Entitatea",
        eragile_mota: activeEragilea?.mota || "orokorra",
        erronka_nagusia: copilotChallenge.trim(),
        messages: newHistory,
      });

      if (!json.success || !json.data) {
        throw new Error(json.error || "Ezin izan da Latxaren erantzuna jaso.");
      }

      setCopilotResult(json.data);
      if (json.data.bat_dator && json.data.pilotu_id) {
        setCopilotChoice("existitzen_dena");
      } else {
        setCopilotChoice("berria");
      }

      const historyWithReply: Array<{ role: "user" | "assistant"; content: string }> = [
        ...newHistory,
        {
          role: "assistant",
          content: JSON.stringify(json.data),
        },
      ];
      setCopilotHistory(historyWithReply);
      triggerConfetti();
    } catch (err) {
      console.error("Latxa kopilotu errorea:", err);
      setCopilotError(err instanceof Error ? err.message : "Errorea gertatu da Latxari galdetzean.");
    } finally {
      setIsCopilotLoading(false);
    }
  };

  const hasAnyFollowUpAnswer =
    Object.values(questionAnswers).some((v) => v && v.trim().length > 0) ||
    userFollowUpAnswer.trim().length > 0;

  const handleSendFollowUpAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasAnyFollowUpAnswer || isCopilotLoading) return;

    const formattedPairs = (copilotResult?.galderak || [])
      .map((galdera, idx) => {
        const ans = (questionAnswers[idx] || "").trim();
        return ans ? `${idx + 1}. Galdera ("${galdera}") -> Erantzuna: "${ans}"` : null;
      })
      .filter(Boolean)
      .join("\n");

    const extraText = userFollowUpAnswer.trim();
    const combinedAnswer = [
      formattedPairs,
      extraText ? `Ohar gehigarria: "${extraText}"` : "",
    ]
      .filter(Boolean)
      .join("\n");

    setQuestionAnswers({});
    setUserFollowUpAnswer("");
    setIsCopilotLoading(true);
    setCopilotError(null);

    const updatedHistory: Array<{ role: "user" | "assistant"; content: string }> = [
      ...copilotHistory,
      {
        role: "user",
        content: `Erabiltzailearen erantzunak galderei:\n${combinedAnswer}\n\nOrain sortu pilotu berriaren fitxa osoa ("egoera": "pilotua_prest", "pilotu_berria": {...}) eta hipotesi neurgarria datu hauekin.`,
      },
    ];
    setCopilotHistory(updatedHistory);

    try {
      const json = await callLatxaApi<NonNullable<typeof copilotResult>>({
        ekintza: "elkarrizketa",
        pilotuak_zerrenda: pilotuak.map((p) => ({
          id: p.id,
          izena: p.izena,
          mota: p.mota,
          azpititulua: p.azpititulua,
        })),
        eragile_izena: activeEragilea?.izena || "Entitatea",
        eragile_mota: activeEragilea?.mota || "orokorra",
        messages: updatedHistory,
      });

      if (!json.success || !json.data) {
        throw new Error(json.error || "Ezin izan da Latxaren erantzuna jaso.");
      }

      setCopilotResult(json.data);
      setCopilotChoice("berria");
      setCopilotHistory([
        ...updatedHistory,
        {
          role: "assistant",
          content: JSON.stringify(json.data),
        },
      ]);
      triggerConfetti();
    } catch (err) {
      console.error("Latxa galdera-erantzun errorea:", err);
      setCopilotError(err instanceof Error ? err.message : "Errorea gertatu da Latxari erantzutean.");
    } finally {
      setIsCopilotLoading(false);
    }
  };

  const handleImproveCopilotHypothesis = async () => {
    if (!copilotResult || isImprovingCopilotHypo) return;
    setIsImprovingCopilotHypo(true);
    setCopilotHypoExplanation(null);

    const currentHypoText =
      copilotResult.hipotesia ||
      `Gure ustez, ${copilotResult.taldea || "lantaldeak"} ${copilotResult.pertsonak || "bezeroekin"} ${copilotResult.gunea || "gunean"} dinamika aktibatuta, euskararen erabilera %${copilotResult.xede_portzentajea || 20} igoko da.`;

    try {
      const json = await callLatxaApi<{ hipotesi_hobetua?: string; azalpena?: string }>({
        ekintza: "hobetu_hipotesia",
        uneko_testua: currentHypoText,
        eragile_izena: activeEragilea?.izena || "Entitatea",
        eragile_mota: activeEragilea?.mota || "orokorra",
        erronka_nagusia: copilotChallenge.trim(),
        pilotu_izena:
          copilotChoice === "berria"
            ? copilotResult.pilotu_berria?.izena
            : pilotuak.find((p) => p.id === copilotResult.pilotu_id)?.izena,
        taldea: copilotResult.taldea,
        pertsonak: copilotResult.pertsonak,
        gunea: copilotResult.gunea,
        xede_portzentajea: copilotResult.xede_portzentajea,
      });
      if (json.success && json.data?.hipotesi_hobetua) {
        const improvedHypo = json.data.hipotesi_hobetua;
        setCopilotResult((prev) =>
          prev
            ? {
                ...prev,
                hipotesia: improvedHypo,
              }
            : prev
        );
        if (json.data.azalpena) {
          setCopilotHypoExplanation(json.data.azalpena);
        }
      }
    } catch (err) {
      console.error("Errorea hipotesia hobetzean:", err);
    } finally {
      setIsImprovingCopilotHypo(false);
    }
  };

  const handleApplyCopilotExperiment = async () => {
    if (!copilotResult) return;
    setIsApplyingCopilot(true);

    try {
      let finalPilotId = copilotResult.pilotu_id;

      // Only create a new pilot if user explicitly selected "berria" or there is no matching catalog pilot ID
      if (copilotChoice === "berria" || !finalPilotId) {
        const berria = copilotResult.pilotu_berria;
        const newPilot = await createPilotua({
          izena: berria?.izena?.trim() || "Esku-hartze berria",
          azpititulua: berria?.azpititulua?.trim() || "Entitaterako berariaz sortutako pilotua",
          deskribapena: berria?.deskribapena?.trim() || "Euskararen erabilera sustatzeko dinamika pertsonalizatua.",
          mota: berria?.mota?.trim() || activeEragilea?.mota || "Orokorra",
          adibidea: berria?.adibidea?.trim() || "Dinamika espazioan aktibatuta.",
          urratsak: berria?.urratsak || [
            "1. Lantaldearekin erronka adostu eta dinamika aurkeztu.",
            "2. T0 hasierako neurketa egin.",
            "3. Dinamika espazioan aktibatu.",
            "4. T1 neurketa egin.",
            "5. T2 neurketa egin 14-21 egunera.",
          ],
          ikonoa: berria?.ikonoa || "Sparkles",
          kolorea: berria?.kolorea || "emerald",
        });

        if (newPilot) {
          finalPilotId = newPilot.id;
        } else {
          finalPilotId = "barra-barra-txapak";
        }
      }

      const created = await createEsperimentua({
        pilotu_id: finalPilotId || "barra-barra-txapak",
        hipotesia:
          copilotResult.hipotesia ||
          `Gure ustez, ${copilotResult.taldea || "lantaldeak"} ${copilotResult.pertsonak || "bezeroekin"} ${copilotResult.gunea || "gunean"} dinamika aktibatuta, euskararen erabilera %${copilotResult.xede_portzentajea || 20} igoko da.`,
        taldea: copilotResult.taldea || "Lantaldeak",
        pertsonak: copilotResult.pertsonak || "herritarrekin",
        gunea: copilotResult.gunea || "harreran",
        xede_portzentajea: Number(copilotResult.xede_portzentajea) || 20,
      });

      if (created) {
        setObservationConfig({ expId: created.id, phase: "T0" });
        triggerConfetti();
        setActiveTab("panela");
      }
    } catch (err) {
      console.error("Errorea esperimentua aplikatzean:", err);
    } finally {
      setIsApplyingCopilot(false);
    }
  };
  const [showMaterialsPilot, setShowMaterialsPilot] = useState<Pilotua | null>(null);
  const [previewMaterialId, setPreviewMaterialId] = useState<string | null>(null);
  const [isUploadingDirectMaterial, setIsUploadingDirectMaterial] = useState<boolean>(false);
  const [isUploadingModalFiles, setIsUploadingModalFiles] = useState<boolean>(false);
  const [uploadProgressText, setUploadProgressText] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [resolvedBlobUrls, setResolvedBlobUrls] = useState<Record<string, string>>({});
  const [isLoadingPreviewId, setIsLoadingPreviewId] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [editingPilotId, setEditingPilotId] = useState<string | null>(null);
  const [deletingPilotId, setDeletingPilotId] = useState<string | null>(null);

  // Create/Edit pilot modal form state
  const [newIzena, setNewIzena] = useState("");
  const [newAzpititulua, setNewAzpititulua] = useState("");
  const [newMota, setNewMota] = useState("Merkataritza eta ostalaritza");
  const [newDeskribapena, setNewDeskribapena] = useState("");
  const [newAdibidea, setNewAdibidea] = useState("");
  const [newIkonoa, setNewIkonoa] = useState("BadgeCheck");
  const [newKolorea, setNewKolorea] = useState("emerald");
  const [newUrratsak, setNewUrratsak] = useState([
    "1. Lantaldearekin erronka adostu eta materialak prestatu.",
    "2. T0 hasierako neurketa egin (esku-hartzea hasi aurretik).",
    "3. Pilotua espazioan aktibatu.",
    "4. T1 neurketa egin (lehen asteko eragina jasotzeko).",
    "5. T2 neurketa egin 14-21 egunera (ohitura finkatu dela neurtzeko).",
  ]);
  const [newMaterialak, setNewMaterialak] = useState<PilotuMateriala[]>([]);
  const [isSubmittingPilot, setIsSubmittingPilot] = useState(false);

  const ensureMaterialUrl = async (mat: PilotuMateriala): Promise<string> => {
    if (resolvedBlobUrls[mat.id]) {
      return resolvedBlobUrls[mat.id];
    }
    if (mat.data_url && mat.data_url.startsWith("data:")) {
      return mat.data_url;
    }
    // If file is large (> 3.5 MB or > 2 chunks), reassemble chunks in browser into a Blob URL
    const needsChunkFetch =
      (mat.chunk_count && mat.chunk_count > 2) ||
      (mat.tamaina && mat.tamaina > 3500000);

    if (!needsChunkFetch) {
      return mat.data_url || `/api/materialak?id=${encodeURIComponent(mat.id)}`;
    }

    try {
      setIsLoadingPreviewId(mat.id);
      let totalChunks = mat.chunk_count || 1;
      if (!mat.chunk_count) {
        const metaRes = await fetch(`/api/materialak?id=${encodeURIComponent(mat.id)}&meta=1`);
        const metaJson = await metaRes.json();
        if (metaJson.success && metaJson.meta?.totalChunks) {
          totalChunks = metaJson.meta.totalChunks;
        }
      }

      const chunkPromises: Promise<string>[] = [];
      for (let i = 0; i < totalChunks; i++) {
        chunkPromises.push(
          fetch(`/api/materialak?id=${encodeURIComponent(mat.id)}&chunk=${i}`).then(async (r) => {
            const j = await r.json();
            if (!j.success || typeof j.chunkData !== "string") {
              throw new Error("Errorea zatia deskargatzean");
            }
            return j.chunkData as string;
          })
        );
      }

      const chunks = await Promise.all(chunkPromises);
      const fullBase64 = chunks.join("");
      const binaryStr = atob(fullBase64);
      const bytes = new Uint8Array(binaryStr.length);
      for (let i = 0; i < binaryStr.length; i++) {
        bytes[i] = binaryStr.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: mat.mota || "application/pdf" });
      const blobUrl = URL.createObjectURL(blob);
      setResolvedBlobUrls((prev) => ({ ...prev, [mat.id]: blobUrl }));
      return blobUrl;
    } catch (e) {
      console.error("Errorea PDF handia berreraikitzean:", e);
      return mat.data_url || `/api/materialak?id=${encodeURIComponent(mat.id)}`;
    } finally {
      setIsLoadingPreviewId(null);
    }
  };

  const readFilesAsMaterials = async (files: FileList | null): Promise<PilotuMateriala[]> => {
    if (!files || files.length === 0) return [];
    setUploadError(null);
    const items: PilotuMateriala[] = [];
    const CHUNK_CHAR_SIZE = 1400000; // ~1.4 MB per HTTP request (avoids serverless 6MB payload limit)

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (file.size > 25 * 1024 * 1024) {
        setUploadError(`"${file.name}" handiegia da (gehienez 25 MB fitxategiko).`);
        continue;
      }

      setUploadProgressText(`"${file.name}" irakurtzen... (${i + 1}/${files.length})`);

      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Errorea fitxategia irakurtzean"));
        reader.readAsDataURL(file);
      });

      const commaIdx = dataUrl.indexOf(",");
      const base64Raw = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
      const totalChunks = Math.max(1, Math.ceil(base64Raw.length / CHUNK_CHAR_SIZE));
      const matId = `mat-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`;
      const cleanTitle = file.name.replace(/\.[^/.]+$/, "").replace(/[-_]/g, " ");
      const sortzeData = new Date().toISOString();

      let uploadFailed = false;
      for (let c = 0; c < totalChunks; c++) {
        const pct = Math.round(((c + 1) / totalChunks) * 100);
        setUploadProgressText(
          totalChunks > 1
            ? `"${file.name}" hodeira igotzen... (%${pct})`
            : `"${file.name}" hodeira igotzen...`
        );

        const slice = base64Raw.slice(c * CHUNK_CHAR_SIZE, (c + 1) * CHUNK_CHAR_SIZE);
        try {
          const res = await fetch("/api/materialak", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: matId,
              izena: cleanTitle || file.name,
              fitxategi_izena: file.name,
              mota: file.type || "application/pdf",
              tamaina: file.size,
              chunkIndex: c,
              totalChunks,
              chunkData: slice,
              sortze_data: sortzeData,
            }),
          });
          const json = await res.json();
          if (!res.ok || !json.success) {
            uploadFailed = true;
            setUploadError(
              json.error || `"${file.name}" fitxategia igotzean errorea gertatu da.`
            );
            break;
          }
        } catch (err) {
          console.error("Errorea fitxategiaren zatia igotzean:", err);
          uploadFailed = true;
          setUploadError(`Errorea "${file.name}" zerbitzarira igotzean. Saiatu berriro.`);
          break;
        }
      }

      if (uploadFailed) continue;

      try {
        const localUrl = URL.createObjectURL(file);
        setResolvedBlobUrls((prev) => ({ ...prev, [matId]: localUrl }));
      } catch {}

      items.push({
        id: matId,
        izena: cleanTitle || file.name,
        fitxategi_izena: file.name,
        mota: file.type || "application/pdf",
        tamaina: file.size,
        chunk_count: totalChunks,
        data_url: `/api/materialak?id=${encodeURIComponent(matId)}`,
        sortze_data: sortzeData,
      });
    }

    setUploadProgressText(null);
    return items;
  };

  const handleModalFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    setIsUploadingModalFiles(true);
    try {
      const added = await readFilesAsMaterials(fileList);
      if (added.length > 0) {
        setNewMaterialak((prev) => [...prev, ...added]);
      }
    } finally {
      setIsUploadingModalFiles(false);
      e.target.value = "";
    }
  };

  const handleDirectUploadInMaterialsModal = async (
    e: React.ChangeEvent<HTMLInputElement>,
    pilotu: Pilotua
  ) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    setIsUploadingDirectMaterial(true);
    const added = await readFilesAsMaterials(fileList);
    e.target.value = "";
    if (added.length === 0) {
      setIsUploadingDirectMaterial(false);
      return;
    }

    const existing = parsePilotuMaterialak(pilotu.materialak_json);
    const combined = [...existing, ...added];
    const updated = await updatePilotua({
      id: pilotu.id,
      materialak: combined,
    });
    setIsUploadingDirectMaterial(false);
    if (updated) {
      setShowMaterialsPilot(updated);
      setPreviewMaterialId(added[0].id);
    } else {
      setUploadError("Ezin izan dira material berriak pilotuan gorde. Saiatu berriro.");
    }
  };

  const handleDeleteDirectMaterial = async (pilotu: Pilotua, matId: string) => {
    const existing = parsePilotuMaterialak(pilotu.materialak_json);
    const filtered = existing.filter((m) => m.id !== matId);
    setIsUploadingDirectMaterial(true);
    const updated = await updatePilotua({
      id: pilotu.id,
      materialak: filtered,
    });
    setIsUploadingDirectMaterial(false);
    if (updated) {
      setShowMaterialsPilot(updated);
      if (previewMaterialId === matId) {
        setPreviewMaterialId(null);
      }
    }
  };

  const handleOpenCreateModal = () => {
    setEditingPilotId(null);
    setNewIzena("");
    setNewAzpititulua("");
    setNewMota("Merkataritza eta ostalaritza");
    setNewDeskribapena("");
    setNewAdibidea("");
    setNewIkonoa("BadgeCheck");
    setNewKolorea("emerald");
    setNewUrratsak([
      "1. Lantaldearekin erronka adostu eta materialak prestatu.",
      "2. T0 hasierako neurketa egin (esku-hartzea hasi aurretik).",
      "3. Pilotua espazioan aktibatu.",
      "4. T1 neurketa egin (lehen asteko eragina jasotzeko).",
      "5. T2 neurketa egin 14-21 egunera (ohitura finkatu dela neurtzeko).",
    ]);
    setNewMaterialak([]);
    setUploadError(null);
    setUploadProgressText(null);
    setShowCreateModal(true);
  };

  const handleOpenEditPilot = (pilotu: Pilotua) => {
    setEditingPilotId(pilotu.id);
    setNewIzena(pilotu.izena);
    setNewAzpititulua(pilotu.azpititulua);
    setNewMota(pilotu.mota);
    setNewDeskribapena(pilotu.deskribapena);
    setNewAdibidea(pilotu.adibidea);
    setNewIkonoa(pilotu.ikonoa || "BadgeCheck");
    setNewKolorea(pilotu.kolorea || "emerald");
    setNewMaterialak(parsePilotuMaterialak(pilotu.materialak_json));
    setUploadError(null);
    setUploadProgressText(null);
    try {
      const parsed = JSON.parse(pilotu.urratsak_json || "[]");
      if (Array.isArray(parsed) && parsed.length > 0) {
        setNewUrratsak(parsed);
      }
    } catch {}
    setShowCreateModal(true);
  };

  const handleDeletePilot = (pilotu: Pilotua) => {
    setPilotToDelete(pilotu);
  };

  const handleConfirmDeletePilot = async () => {
    if (!pilotToDelete) return;
    setDeletingPilotId(pilotToDelete.id);
    const ok = await deletePilotua(pilotToDelete.id);
    setDeletingPilotId(null);
    if (ok) {
      if (selectedPilot?.id === pilotToDelete.id) {
        setSelectedPilot(null);
      }
      setPilotToDelete(null);
    }
  };

  const getPilotTheme = (kolorea: string, ikonoa: string, id: string) => {
    // Resolve icon
    let IconComponent = BadgeCheck;
    if (ikonoa === "Star") IconComponent = Star;
    else if (ikonoa === "Flame") IconComponent = Flame;
    else if (ikonoa === "MessageCircleHeart") IconComponent = MessageCircleHeart;
    else if (ikonoa === "Store") IconComponent = Store;
    else if (ikonoa === "Award") IconComponent = Award;
    else if (ikonoa === "Sparkles") IconComponent = Sparkles;
    else if (ikonoa === "Heart") IconComponent = Heart;

    if (id === "barra-barra-txapak" || kolorea === "emerald") {
      return {
        icon: IconComponent,
        badgeColor: "bg-euskara/15 text-euskara border-euskara/25",
        cardBorder: "hover:border-emerald-400 group-hover:shadow-emerald-500/10",
        buttonColor: "bg-euskara hover:opacity-95 shadow-xs",
        accentGradient: "from-emerald-500 to-teal-700",
      };
    }

    if (kolorea === "amber") {
      return {
        icon: IconComponent,
        badgeColor: "bg-amber-100 text-amber-800 border-amber-200",
        cardBorder: "hover:border-amber-400 group-hover:shadow-amber-500/10",
        buttonColor: "bg-amber-600 hover:bg-amber-700 shadow-amber-600/25",
        accentGradient: "from-amber-500 to-orange-600",
      };
    }

    if (kolorea === "indigo") {
      return {
        icon: IconComponent,
        badgeColor: "bg-sea/15 text-sea border-sea/25",
        cardBorder: "hover:border-indigo-400 group-hover:shadow-indigo-500/10",
        buttonColor: "bg-sea hover:opacity-95 shadow-xs",
        accentGradient: "from-indigo-500 to-violet-600",
      };
    }

    if (kolorea === "rose") {
      return {
        icon: IconComponent,
        badgeColor: "bg-terracotta/15 text-terracotta border-terracotta/25",
        cardBorder: "hover:border-rose-400 group-hover:shadow-rose-500/10",
        buttonColor: "bg-terracotta hover:opacity-95 shadow-xs",
        accentGradient: "from-rose-500 to-pink-600",
      };
    }

    // Default: sky
    return {
      icon: IconComponent,
      badgeColor: "bg-sky-100 text-sky-800 border-sky-200",
      cardBorder: "hover:border-sky-400 group-hover:shadow-sky-500/10",
      buttonColor: "bg-sky-600 hover:bg-sky-700 shadow-sky-600/25",
      accentGradient: "from-sky-500 to-blue-600",
    };
  };

  const handleCreatePilotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isUploadingModalFiles) return;
    if (!newIzena.trim() || !newAzpititulua.trim() || !newDeskribapena.trim()) {
      setUploadError("Pilotuaren izena, azpititulua eta deskribapena bete behar dira.");
      return;
    }

    setUploadError(null);
    setIsSubmittingPilot(true);
    let savedPilot: Pilotua | null = null;

    if (editingPilotId) {
      savedPilot = await updatePilotua({
        id: editingPilotId,
        izena: newIzena.trim(),
        azpititulua: newAzpititulua.trim(),
        deskribapena: newDeskribapena.trim(),
        mota: newMota.trim(),
        adibidea: newAdibidea.trim() || `"${newIzena}" dinamika espazioan aktibatuta`,
        urratsak: newUrratsak.filter((u) => u.trim().length > 0),
        ikonoa: newIkonoa,
        kolorea: newKolorea,
        materialak: newMaterialak,
      });
    } else {
      savedPilot = await createPilotua({
        izena: newIzena.trim(),
        azpititulua: newAzpititulua.trim(),
        deskribapena: newDeskribapena.trim(),
        mota: newMota.trim(),
        adibidea: newAdibidea.trim() || `"${newIzena}" dinamika espazioan aktibatuta`,
        urratsak: newUrratsak.filter((u) => u.trim().length > 0),
        ikonoa: newIkonoa,
        kolorea: newKolorea,
        materialak: newMaterialak,
      });
    }

    setIsSubmittingPilot(false);
    if (savedPilot) {
      setShowCreateModal(false);
      setEditingPilotId(null);
      setNewIzena("");
      setNewAzpititulua("");
      setNewDeskribapena("");
      setNewAdibidea("");
      setNewMaterialak([]);
    } else {
      setUploadError("Ezin izan dira aldaketak gorde. Saiatu berriro mesedez.");
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      
      {/* Title & Context Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10 pb-6 border-b border-line">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-sand text-sea border border-line text-xs font-bold mb-3">
            <Layers className="w-3.5 h-3.5 text-euskara" />
            <span>Pilotuen katalogoa • Errezetak</span>
          </div>
          <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-ink tracking-tight">
            {uiTexts.katalogoa_title || "Aukeratu edo sortu zure esku-hartze pilotua"}
          </h1>
          <p className="mt-2 text-ink-muted text-sm sm:text-base leading-relaxed">
            {activeEragilea ? (
              <span>
                <strong className="text-ink">{activeEragilea.izena}</strong>: aukeratu beheko pilotua edo sortu zurea zure erronkari (
                <em>&ldquo;{activeEragilea.erronka_nagusia}&rdquo;</em>) aurre egiteko.
              </span>
            ) : (
              uiTexts.katalogoa_subtitle || "Hautatu pilotu bat zure entitatean esperimentu kontrolatu bat abiatzeko."
            )}
          </p>
        </div>

        {/* Create Pilot Button */}
        <div className="shrink-0">
          <button
            onClick={handleOpenCreateModal}
            className="w-full sm:w-auto px-5 py-3 rounded-xl bg-euskara hover:opacity-95 text-white font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Sortu pilotu berria</span>
          </button>
        </div>
      </div>

      {/* LATXA KOPILOTUA & AHOLKULARI SOZIOLINGUISTIKOA */}
      <div className="bg-white rounded-2xl p-6 sm:p-8 text-ink border border-line border-l-4 border-l-sea mb-12 relative">
        <div className="relative z-10">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-sand border border-line flex items-center justify-center text-sea shrink-0">
                <Bot className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-editorial text-xl sm:text-2xl font-semibold text-ink tracking-tight">
                    Latxa Kopilotua: Aholkulari Soziolinguistikoa
                  </h2>
                  <span className="px-2 py-0.5 rounded-md bg-sand border border-line text-sea text-[10px] font-bold">
                    Latxa 3
                  </span>
                </div>
                <p className="text-xs text-ink-muted mt-0.5">
                  Azaldu zure erronka eta Latxak esku-hartze aproposena eta hipotesi neurgarria proposatuko dizkizu.
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleAskLatxaCopilot} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-ink mb-1.5 flex items-center justify-between">
                <span>Zuen entitatearen egoera edo erronka:</span>
                <span className="text-[11px] text-ink-muted font-normal">
                  {activeEragilea ? `${activeEragilea.izena} (${activeEragilea.mota})` : "Entitatea"}
                </span>
              </label>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  value={copilotChallenge}
                  onChange={(e) => setCopilotChallenge(e.target.value)}
                  placeholder="Adibidez: Tabernan gaztelaniaz hasten dira bezero gehienak, edo lantaldeak lotsa du euskaraz abiatzeko..."
                  className="flex-1 bg-paper border border-line rounded-xl px-4 py-3 text-xs sm:text-sm text-ink placeholder:text-ink-muted/60 focus:outline-hidden focus:ring-2 focus:ring-sea focus:bg-white transition"
                />
                <button
                  type="submit"
                  disabled={isCopilotLoading || !copilotChallenge.trim()}
                  className="px-6 py-3 rounded-xl bg-sea hover:opacity-95 text-white font-bold text-xs sm:text-sm transition cursor-pointer flex items-center justify-center gap-2 shrink-0 disabled:opacity-50"
                >
                  {isCopilotLoading ? (
                    <>
                      <RotateCcw className="w-4 h-4 animate-spin" />
                      <span>Latxa pentsatzen ari da...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Galdetu Latxari →</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>

          {copilotError && (
            <div className="mt-4 p-3.5 rounded-xl bg-terracotta/10 border border-terracotta/25 text-terracotta text-xs">
              {copilotError}
            </div>
          )}

          {/* LATXA RESULT CARD */}
          {copilotResult && (
            <div className="mt-6 pt-6 border-t border-line space-y-4 animate-in fade-in duration-300">
              {/* Zintzotasunaren eta Egoeraren Diagnostikoa */}
              <div
                className={`p-4 sm:p-5 rounded-xl border ${
                  !copilotResult.bat_dator
                    ? "bg-amber-50/80 border-amber-200 text-amber-950"
                    : "bg-euskara/10 border-euskara/25 text-emerald-950"
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                      !copilotResult.bat_dator
                        ? "bg-amber-100 text-amber-800"
                        : "bg-euskara/15 text-euskara"
                    }`}
                  >
                    {!copilotResult.bat_dator ? <Lightbulb className="w-4 h-4" /> : <CheckCircle className="w-4 h-4" />}
                  </div>
                  <div>
                    <h4 className="font-bold text-sm sm:text-base text-ink mb-1">
                      {copilotResult.zintzotasun_mezua ||
                        (!copilotResult.bat_dator
                          ? "Plataforman ez dago zure erronkari zuzenean erantzuten dion pilotu/hipotesirik sortua. Izan zaitez lehenengoa!"
                          : "Zure erronkarako pilotu egokia dugu jada katalogoan!")}
                    </h4>
                    {copilotResult.aholkua && (
                      <p className="text-xs sm:text-sm text-ink mt-2 leading-relaxed">
                        <strong>Aholku soziolinguistikoa:</strong> &ldquo;{copilotResult.aholkua}&rdquo;
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Elkarrizketa-historiaren laburpena (erabiltzaileak dagoeneko erantzun badu) */}
              {copilotHistory.filter((m) => m.role === "user").length > 1 && (
                <div className="bg-paper border border-line rounded-xl p-3.5 text-xs text-ink space-y-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-sea block">
                    Ko-diseinuko elkarrizketa-haria ({copilotHistory.filter((m) => m.role === "user").length - 1} erantzun bidalita)
                  </span>
                  {copilotHistory
                    .filter((m) => m.role === "user")
                    .slice(1)
                    .map((msg, i) => (
                      <div key={i} className="bg-white px-3 py-2 rounded-lg border border-line text-ink whitespace-pre-line">
                        {msg.content.replace(/^Erabiltzailearen erantzunak galderei:\n/, "").replace(/\n\nOrain sortu[\s\S]*$/, "")}
                      </div>
                    ))}
                </div>
              )}

              {/* Galderak eta Ko-diseinurako Banan-banako Erantzun Koadroa */}
              {copilotResult.galderak && copilotResult.galderak.length > 0 && (
                <div className="bg-paper border border-amber-200 rounded-xl p-5 text-ink space-y-4">
                  <div className="flex items-center gap-2">
                    <Lightbulb className="w-4 h-4 text-amber-600" />
                    <h4 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-amber-900">
                      Ko-diseinurako galderak (erantzun zure egoeraren arabera):
                    </h4>
                  </div>

                  <form onSubmit={handleSendFollowUpAnswer} className="space-y-3.5">
                    <div className="space-y-3">
                      {copilotResult.galderak.map((galdera, idx) => (
                        <div
                          key={idx}
                          className="bg-white p-3.5 rounded-xl border border-line space-y-2"
                        >
                          <label className="flex items-start gap-2 text-xs sm:text-sm font-bold text-ink">
                            <span className="font-bold text-amber-700 shrink-0">{idx + 1}.</span>
                            <span>{galdera}</span>
                          </label>
                          <input
                            type="text"
                            value={questionAnswers[idx] || ""}
                            onChange={(e) =>
                              setQuestionAnswers((prev) => ({
                                ...prev,
                                [idx]: e.target.value,
                              }))
                            }
                            placeholder={`${idx + 1}. galderari zure erantzuna...`}
                            className="w-full bg-paper border border-line rounded-lg px-3.5 py-2 text-xs text-ink placeholder:text-ink-muted focus:ring-2 focus:ring-amber-500 focus:bg-white focus:outline-hidden"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="pt-1">
                      <label className="block text-[11px] font-bold text-ink-muted mb-1.5">
                        Beste xehetasun edo ideiaren bat gehitu nahi duzu? (aukerakoa):
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={userFollowUpAnswer}
                          onChange={(e) => setUserFollowUpAnswer(e.target.value)}
                          placeholder="Adibidez: Lantaldean 6 pertsona gara eta goizeko txandan egin nahi dugu..."
                          className="flex-1 bg-white border border-line rounded-xl px-3.5 py-2.5 text-xs text-ink placeholder:text-ink-muted focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                        />
                        <button
                          type="submit"
                          disabled={isCopilotLoading || !hasAnyFollowUpAnswer}
                          className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50"
                        >
                          {isCopilotLoading ? (
                            <>
                              <RotateCcw className="w-3.5 h-3.5 animate-spin" />
                              <span>Pilotua eta hipotesia eraikitzen...</span>
                            </>
                          ) : (
                            <>
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>Sortu proposamena erantzunekin →</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </form>
                </div>
              )}

              {/* Aukera: Katalogokoa erabili ala Pilotu berri bat sortu */}
              {copilotResult.egoera !== "galderak_behar_dira" && (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 bg-sand p-2 rounded-xl border border-line">
                  <div className="flex items-center gap-2 flex-1">
                    {copilotResult.pilotu_id && (
                      <button
                        type="button"
                        onClick={() => setCopilotChoice("existitzen_dena")}
                        className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
                          copilotChoice === "existitzen_dena"
                            ? "bg-sea text-white shadow-xs"
                            : "text-ink-muted hover:text-ink hover:bg-white/70"
                        }`}
                      >
                        Katalogoko pilotua erabili (
                        {pilotuak.find((p) => p.id === copilotResult.pilotu_id)?.izena || "Dagoena"})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setCopilotChoice("berria");
                        if (!copilotResult.pilotu_berria) {
                          setCopilotResult((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  pilotu_berria: {
                                    izena: "Gure neurriko esku-hartzea",
                                    azpititulua: "Entitaterako berariaz egokitutako dinamika",
                                    deskribapena:
                                      prev.aholkua ||
                                      "Euskarazko lehen hitza eta elkarrizketak errazteko dinamika praktikoa.",
                                    mota: activeEragilea?.mota || "Orokorra",
                                    urratsak: [
                                      "1. Lantaldearekin erronka adostu eta dinamika aurkeztu.",
                                      "2. T0 hasierako neurketa egin.",
                                      "3. Dinamika espazioan aktibatu.",
                                      "4. T1 neurketa egin.",
                                      "5. T2 neurketa egin 14-21 egunera.",
                                    ],
                                  },
                                }
                              : prev
                          );
                        }
                      }}
                      className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
                        copilotChoice === "berria"
                          ? "bg-euskara text-white shadow-xs"
                          : "text-ink-muted hover:text-ink hover:bg-white/70"
                      }`}
                    >
                      Pilotu berri bat sortu ({copilotResult.pilotu_berria?.izena || "Neurrikoa"})
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsEditingCopilotProposal((v) => !v)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-bold border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                      isEditingCopilotProposal
                        ? "bg-amber-100 text-amber-950 border-amber-300"
                        : "bg-white text-ink border-line hover:bg-paper"
                    }`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>{isEditingCopilotProposal ? "Edizioa itxi" : "Editatu proposamena"}</span>
                  </button>
                </div>
              )}

              {/* Pilotu Berriaren Fitxa (berria bada) */}
              {copilotResult.egoera !== "galderak_behar_dira" &&
                (copilotChoice === "berria" || !copilotResult.bat_dator) &&
                copilotResult.pilotu_berria && (
                  <div className="bg-euskara/5 border border-euskara/25 rounded-xl p-5 text-ink">
                    <div className="flex items-center justify-between gap-2 mb-2 pb-2 border-b border-euskara/25">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-euskara flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-euskara" />
                        Zuretzat diseinatutako pilotu berria
                      </span>
                      <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-md bg-white text-euskara border border-euskara/25">
                        {copilotResult.pilotu_berria.mota || "Pertsonalizatua"}
                      </span>
                    </div>

                    {isEditingCopilotProposal ? (
                      <div className="space-y-3 mt-3">
                        <div>
                          <label className="block text-[10px] font-bold uppercase text-euskara mb-1">
                            Pilotu berriaren izena
                          </label>
                          <input
                            type="text"
                            value={copilotResult.pilotu_berria.izena}
                            onChange={(e) =>
                              setCopilotResult((prev) =>
                                prev && prev.pilotu_berria
                                  ? {
                                      ...prev,
                                      pilotu_berria: { ...prev.pilotu_berria, izena: e.target.value },
                                    }
                                  : prev
                              )
                            }
                            className="w-full bg-white border border-line rounded-lg px-3 py-2 text-xs font-bold text-ink"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold uppercase text-euskara mb-1">
                            Azpititulua (laburpena)
                          </label>
                          <input
                            type="text"
                            value={copilotResult.pilotu_berria.azpititulua}
                            onChange={(e) =>
                              setCopilotResult((prev) =>
                                prev && prev.pilotu_berria
                                  ? {
                                      ...prev,
                                      pilotu_berria: { ...prev.pilotu_berria, azpititulua: e.target.value },
                                    }
                                  : prev
                              )
                            }
                            className="w-full bg-white border border-line rounded-lg px-3 py-2 text-xs text-ink"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold uppercase text-euskara mb-1">
                            Deskribapena
                          </label>
                          <textarea
                            rows={2}
                            value={copilotResult.pilotu_berria.deskribapena}
                            onChange={(e) =>
                              setCopilotResult((prev) =>
                                prev && prev.pilotu_berria
                                  ? {
                                      ...prev,
                                      pilotu_berria: { ...prev.pilotu_berria, deskribapena: e.target.value },
                                    }
                                  : prev
                              )
                            }
                            className="w-full bg-white border border-line rounded-lg px-3 py-2 text-xs text-ink"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold uppercase text-euskara mb-1">
                            Urratsak (bat lerro bakoitzean)
                          </label>
                          <textarea
                            rows={4}
                            value={(copilotResult.pilotu_berria.urratsak || []).join("\n")}
                            onChange={(e) =>
                              setCopilotResult((prev) =>
                                prev && prev.pilotu_berria
                                  ? {
                                      ...prev,
                                      pilotu_berria: {
                                        ...prev.pilotu_berria,
                                        urratsak: e.target.value.split("\n"),
                                      },
                                    }
                                  : prev
                              )
                            }
                            className="w-full bg-white border border-line rounded-lg px-3 py-2 text-xs text-ink"
                          />
                        </div>
                      </div>
                    ) : (
                      <>
                        <h3 className="text-lg font-bold text-ink">{copilotResult.pilotu_berria.izena}</h3>
                        <p className="text-xs text-euskara font-semibold mt-0.5 mb-2">
                          {copilotResult.pilotu_berria.azpititulua}
                        </p>
                        <p className="text-xs text-ink leading-relaxed mb-3">
                          {copilotResult.pilotu_berria.deskribapena}
                        </p>

                        {copilotResult.pilotu_berria.urratsak && copilotResult.pilotu_berria.urratsak.length > 0 && (
                          <div className="bg-white p-3.5 rounded-lg border border-euskara/25 mb-2">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted block mb-1">
                              Esku-hartzearen urratsak:
                            </span>
                            <ul className="space-y-1 text-xs text-ink">
                              {copilotResult.pilotu_berria.urratsak.map((u, idx) => (
                                <li key={idx} className="flex items-start gap-1.5">
                                  <span className="text-euskara font-bold">•</span>
                                  <span>{u}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

              {/* Hipotesi eta Esperimentu Proposamena */}
              {copilotResult.egoera !== "galderak_behar_dira" && (
                <div className="bg-white text-ink rounded-xl p-5 border border-line">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3 pb-2 border-b border-line">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-sea flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-sea" />
                      Proposatutako hipotesi neurgarria
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleImproveCopilotHypothesis}
                        disabled={isImprovingCopilotHypo}
                        className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-sea/10 hover:bg-sea/15 text-sea border border-sea/25 transition cursor-pointer flex items-center gap-1 disabled:opacity-50"
                      >
                        {isImprovingCopilotHypo ? (
                          <>
                            <RotateCcw className="w-3 h-3 animate-spin" />
                            <span>Fintzen...</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3 h-3" />
                            <span>Hobetu erredakzioa Latxarekin</span>
                          </>
                        )}
                      </button>
                      <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-md bg-sand text-ink border border-line">
                        {copilotChoice === "berria" || !copilotResult.bat_dator
                          ? `Pilotu berria: ${copilotResult.pilotu_berria?.izena || "Neurrira"}`
                          : `Dagoen pilotua: ${pilotuak.find((p) => p.id === copilotResult.pilotu_id)?.izena || "Katalogokoa"}`}
                      </span>
                    </div>
                  </div>

                  {copilotHypoExplanation && (
                    <div className="mb-3 px-3 py-2 rounded-lg bg-sea/10 border border-sea/25 text-sea text-xs flex items-center justify-between gap-2">
                      <span>
                        <strong>Latxaren hobekuntza:</strong> {copilotHypoExplanation}
                      </span>
                      <button
                        type="button"
                        onClick={() => setCopilotHypoExplanation(null)}
                        className="text-sea hover:text-sea text-xs font-bold"
                      >
                        ✕
                      </button>
                    </div>
                  )}

                  {isEditingCopilotProposal ? (
                    <div className="space-y-3 mb-4">
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-ink-muted mb-1">
                          Hipotesiaren esaldia
                        </label>
                        <textarea
                          rows={2}
                          value={
                            copilotResult.hipotesia ||
                            `Gure ustez, ${copilotResult.taldea || "lantaldeak"} ${copilotResult.pertsonak || "bezeroekin"} ${copilotResult.gunea || "gunean"} dinamika aktibatuta, euskararen erabilera %${copilotResult.xede_portzentajea || 20} igoko da.`
                          }
                          onChange={(e) =>
                            setCopilotResult((prev) => (prev ? { ...prev, hipotesia: e.target.value } : prev))
                          }
                          className="w-full bg-sea/10 border border-sea/40 rounded-xl p-3 text-sm font-bold text-ink"
                        />
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                        <div>
                          <label className="block text-[10px] text-ink-muted font-bold uppercase mb-1">Nork</label>
                          <input
                            type="text"
                            value={copilotResult.taldea || ""}
                            onChange={(e) =>
                              setCopilotResult((prev) => (prev ? { ...prev, taldea: e.target.value } : prev))
                            }
                            className="w-full bg-paper border border-line rounded-lg px-2.5 py-1.5 font-bold text-ink"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-ink-muted font-bold uppercase mb-1">Norekin</label>
                          <input
                            type="text"
                            value={copilotResult.pertsonak || ""}
                            onChange={(e) =>
                              setCopilotResult((prev) => (prev ? { ...prev, pertsonak: e.target.value } : prev))
                            }
                            className="w-full bg-paper border border-line rounded-lg px-2.5 py-1.5 font-bold text-ink"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-ink-muted font-bold uppercase mb-1">Non (gunea)</label>
                          <input
                            type="text"
                            value={copilotResult.gunea || ""}
                            onChange={(e) =>
                              setCopilotResult((prev) => (prev ? { ...prev, gunea: e.target.value } : prev))
                            }
                            className="w-full bg-paper border border-line rounded-lg px-2.5 py-1.5 font-bold text-ink"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-euskara font-bold uppercase mb-1">
                            Xede-igoera (%)
                          </label>
                          <input
                            type="number"
                            min={5}
                            max={100}
                            value={copilotResult.xede_portzentajea || 20}
                            onChange={(e) =>
                              setCopilotResult((prev) =>
                                prev ? { ...prev, xede_portzentajea: Number(e.target.value) || 20 } : prev
                              )
                            }
                            className="w-full bg-euskara/10 border border-euskara/40 rounded-lg px-2.5 py-1.5 font-black text-euskara"
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="text-sm sm:text-base font-extrabold text-ink mb-4 bg-sea/5 p-3.5 rounded-xl border border-sea/20 leading-relaxed">
                        {copilotResult.hipotesia ||
                          `Gure ustez, ${copilotResult.taldea || "lantaldeak"} ${copilotResult.pertsonak || "bezeroekin"} ${copilotResult.gunea || "gunean"} dinamika aktibatuta, euskararen erabilera %${copilotResult.xede_portzentajea || 20} igoko da.`}
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4 text-xs">
                        <div className="bg-paper p-2.5 rounded-xl border border-line">
                          <span className="block text-[10px] text-ink-muted font-bold uppercase">Nork</span>
                          <span className="font-extrabold text-ink">{copilotResult.taldea || "Lantaldeak"}</span>
                        </div>
                        <div className="bg-paper p-2.5 rounded-xl border border-line">
                          <span className="block text-[10px] text-ink-muted font-bold uppercase">Norekin</span>
                          <span className="font-extrabold text-ink">{copilotResult.pertsonak || "Herritarrekin"}</span>
                        </div>
                        <div className="bg-paper p-2.5 rounded-xl border border-line">
                          <span className="block text-[10px] text-ink-muted font-bold uppercase">Non (gunea)</span>
                          <span className="font-extrabold text-ink">{copilotResult.gunea || "Harrera-gunean"}</span>
                        </div>
                        <div className="bg-euskara/10 p-2.5 rounded-xl border border-euskara/25">
                          <span className="block text-[10px] text-euskara font-bold uppercase">Xede-igoera</span>
                          <span className="font-black text-euskara text-sm">
                            +{copilotResult.xede_portzentajea || 20}%
                          </span>
                        </div>
                      </div>
                    </>
                  )}

                  {copilotResult.behaketa_aholkuak && copilotResult.behaketa_aholkuak.length > 0 && (
                    <div className="mb-4 text-xs text-ink-muted bg-amber-50/60 p-3 rounded-xl border border-amber-200/60">
                      <span className="font-bold text-amber-900 block mb-1"> T0 behaketa egiteko gomendioak:</span>
                      <ul className="list-disc list-inside space-y-0.5 text-[11px] text-amber-950">
                        {copilotResult.behaketa_aholkuak.map((aholkua, i) => (
                          <li key={i}>{aholkua}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-line">
                    <button
                      type="button"
                      onClick={() => setCopilotResult(null)}
                      className="px-4 py-2 rounded-xl text-xs font-semibold text-ink-muted hover:text-ink hover:bg-sand transition cursor-pointer"
                    >
                      Itxi
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsEditingCopilotProposal((v) => !v)}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-sea bg-sea/10 hover:bg-sea/15 border border-sea/25 transition cursor-pointer flex items-center gap-1.5"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>{isEditingCopilotProposal ? "Edizioa amaitu" : "Editatu gorde aurretik"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleApplyCopilotExperiment}
                      disabled={isApplyingCopilot}
                      className="px-5 py-2.5 rounded-xl bg-euskara hover:opacity-95 text-white font-extrabold text-xs shadow-md shadow-xs transition cursor-pointer flex items-center gap-2 disabled:opacity-50"
                    >
                      <Check className="w-4 h-4" />
                      <span>
                        {isApplyingCopilot
                          ? "Esperimentua sortzen..."
                          : copilotChoice === "berria" || !copilotResult.bat_dator
                          ? "Sortu pilotu berria eta hasi T0 neurtzen →"
                          : "Erabili katalogoko pilotua eta hasi T0 neurtzen →"}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Grid of Pilots */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
        {pilotuak.map((pilotu) => {
          const theme = getPilotTheme(pilotu.kolorea, pilotu.ikonoa, pilotu.id);
          const Icon = theme.icon;
          const urratsak: string[] = JSON.parse(pilotu.urratsak_json || "[]");
          const pilotuMaterialak = parsePilotuMaterialak(pilotu.materialak_json);
          const pilotExps = esperimentuak.filter((e) => e.pilotu_id === pilotu.id);
          const activeWithDataCount = pilotExps.filter((e) =>
            neurketak.some((n) => n.esperimentu_id === e.id)
          ).length;
          const completedStats = pilotuEmaitzak.find((r) => r.pilotu.id === pilotu.id);

          return (
            <div
              key={pilotu.id}
              id={`pilot-card-${pilotu.id}`}
              className={`group bg-white rounded-2xl border p-6 sm:p-7 flex flex-col justify-between transition-all ${
                highlightedPilotId === pilotu.id
                  ? "border-euskara ring-2 ring-euskara/40 shadow-md"
                  : `border-line hover:border-sea/40 ${theme.cardBorder}`
              }`}
            >
              <div>
                {/* Card Top: Icon & Badge */}
                <div className="flex items-center justify-between mb-4">
                  <div
                    className={`w-12 h-12 rounded-xl bg-sand border border-line flex items-center justify-center text-sea`}
                  >
                    <Icon className="w-6 h-6" />
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <span
                      className={`px-2.5 py-0.5 text-[11px] font-bold rounded-md border ${theme.badgeColor}`}
                    >
                      {pilotu.mota}
                    </span>
                    <span className="text-[10px] font-bold text-ink-muted bg-paper border border-line px-2 py-0.5 rounded-md tabular-nums">
                      {completedStats
                        ? `${completedStats.esperimentuKopurua} ziklo osatu`
                        : activeWithDataCount > 0
                        ? `${activeWithDataCount} martxan`
                        : "Prest abiatzeko"}
                    </span>
                  </div>
                </div>

                {/* Pilotuaren benetako eragina (ziklo osatuekin bakarrik) */}
                {completedStats && (
                  <div
                    className="mb-3 px-3 py-2 rounded-xl bg-paper border border-line flex items-center justify-between gap-2 text-[11px] tabular-nums"
                    title={completedStats.diff ? `Zalantza-tartea: ${formatAldeaTarteaEu(completedStats.diff)}` : undefined}
                  >
                    <span className="font-semibold text-ink-muted">
                      Eragina ({completedStats.elkarrizketaKopurua} elk.):
                    </span>
                    <span
                      className={`font-bold ${
                        completedStats.eraginPuntu > 0
                          ? "text-euskara"
                          : completedStats.eraginPuntu < 0
                          ? "text-terracotta"
                          : "text-ink"
                      }`}
                    >
                      {completedStats.heterogeneoa
                        ? "Aldakorra (tokiaren arabera)"
                        : `${completedStats.eraginPuntu > 0 ? `+${completedStats.eraginPuntu}` : completedStats.eraginPuntu} puntu · ${completedStats.konfiantza}${
                            currentUser?.role === "admin" && typeof completedStats.konfiantzaPuntuak === "number"
                              ? ` (${completedStats.konfiantzaPuntuak}/100)`
                              : ""
                          }`}
                    </span>
                  </div>
                )}

                {/* Title & Subtitle */}
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-xl font-bold text-ink group-hover:text-euskara transition">
                    {pilotu.izena}
                  </h3>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenEditPilot(pilotu)}
                      className="p-1.5 rounded-lg bg-sand hover:bg-sea/10 text-ink-muted hover:text-sea transition cursor-pointer"
                      title="Editatu pilotua eta PDF materialak"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {currentUser?.role === "admin" && pilotu.id !== "barra-barra-txapak" && (
                      <button
                        type="button"
                        onClick={() => handleDeletePilot(pilotu)}
                        disabled={deletingPilotId === pilotu.id}
                        className="p-1.5 rounded-lg bg-sand hover:bg-terracotta/10 text-ink-muted hover:text-terracotta transition cursor-pointer disabled:opacity-50"
                        title="Ezabatu pilotua"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-xs font-semibold text-ink-muted mt-1 mb-3">
                  {pilotu.azpititulua}
                </p>

                <p className="text-xs sm:text-sm text-ink-muted leading-relaxed mb-4">
                  {pilotu.deskribapena}
                </p>

                {/* Real Example Quote Callout */}
                <div className="bg-paper rounded-2xl p-3.5 border border-line mb-5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted block mb-1">
                    Adibide erreal bat:
                  </span>
                  <p className="text-xs font-semibold text-ink italic">
                    &ldquo;{pilotu.adibidea}&rdquo;
                  </p>
                </div>

                {/* Steps Checklist */}
                <div className="space-y-2 mb-6">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted block mb-1 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-ink-muted" />
                    Urrats azkarrak:
                  </span>
                  {urratsak.slice(0, 3).map((urrats, idx) => (
                    <div key={idx} className="flex items-start gap-2 text-xs text-ink-muted">
                      <CheckCircle className="w-3.5 h-3.5 text-euskara shrink-0 mt-0.5" />
                      <span className="leading-tight">{urrats}</span>
                    </div>
                  ))}
                  {urratsak.length > 3 && (
                    <span className="text-[11px] text-ink-muted font-medium pl-5 block">
                      +{urratsak.length - 3} urrats gehiago...
                    </span>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-2 mt-4 pt-4 border-t border-line">
                <button
                  onClick={() => setSelectedPilot(pilotu)}
                  className={`w-full py-3.5 px-4 rounded-2xl text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md transition cursor-pointer ${theme.buttonColor}`}
                >
                  <span>Aukeratu eta sortu hipotesia</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    setUploadError(null);
                    setShowMaterialsPilot(pilotu);
                    if (pilotuMaterialak.length > 0) {
                      setPreviewMaterialId(pilotuMaterialak[0].id);
                      await ensureMaterialUrl(pilotuMaterialak[0]);
                    } else {
                      setPreviewMaterialId(null);
                    }
                  }}
                  className="w-full py-2.5 px-3 rounded-xl border border-line bg-paper hover:bg-sand text-ink text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Paperclip className="w-3.5 h-3.5 text-euskara" />
                  <span>
                    {pilotuMaterialak.length > 0
                      ? `Materialak eta PDFak (${pilotuMaterialak.length} fitxategi)`
                      : "Ikusi / igo materialak (PDF edo irudiak)"}
                  </span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Zikloa osatu duten hipotesien/pilotuen emaitza bateratuak */}
      <section className="mt-12 bg-white rounded-2xl p-6 sm:p-8 border border-line shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-euskara" />
              <h3 className="font-editorial text-xl font-semibold text-ink">
                Hipotesien emaitzak eta eragina
              </h3>
            </div>
            <p className="text-xs text-ink-muted mt-0.5">
              Ziklo osoa (T0 → T1 → T2) amaitu duten hipotesien emaitza bateratuak bakarrik agertzen dira.
            </p>
          </div>

          {pilotuEmaitzak.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-ink-muted absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={hypoSearch}
                  onChange={(e) => setHypoSearch(e.target.value)}
                  placeholder="Bilatu pilotua..."
                  className="pl-8 pr-3 py-1.5 rounded-xl border border-line text-xs text-ink bg-paper/50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-sea/30 w-44"
                />
              </div>

              <select
                value={hypoSort}
                onChange={(e) =>
                  setHypoSort(e.target.value as "eragina" | "konfiantza" | "esperimentuak")
                }
                className="px-2.5 py-1.5 rounded-xl border border-line text-xs text-ink bg-white"
              >
                <option value="eragina">Ordenatu: eragin handiena</option>
                <option value="konfiantza">Ordenatu: konfiantza handiena</option>
                <option value="esperimentuak">Ordenatu: esperimentu gehien</option>
              </select>
            </div>
          )}
        </div>

        {filteredPilotuEmaitzak.length === 0 ? (
          <p className="text-xs text-ink-muted py-6 text-center bg-paper rounded-xl border border-line">
            {pilotuEmaitzak.length === 0
              ? "Oraindik ez dago ziklo osoa (T0 → T1 → T2) amaitu duen hipotesirik. Ziklo osoak osatzean hemen agertuko dira emaitzak."
              : "Ez dago bilaketa horrekin bat datorren hipotesirik."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-line text-[10px] font-bold uppercase text-ink-muted">
                  <th className="pb-2.5 pr-3">Pilotuaren izena</th>
                  <th className="pb-2.5 px-2 text-right">Esperimentuak</th>
                  <th className="pb-2.5 px-2 text-right">Neurketak</th>
                  <th className="pb-2.5 px-2 text-right">Elkarrizketak</th>
                  <th className="pb-2.5 px-2 text-right">Eragin neurria</th>
                  <th className="pb-2.5 pl-2 text-right">Konfiantza maila</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70 tabular-nums">
                {filteredPilotuEmaitzak.map((row) => (
                  <tr
                    key={row.pilotu.id}
                    onClick={() => handleJumpToPilotCard(row.pilotu.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleJumpToPilotCard(row.pilotu.id);
                      }
                    }}
                    title="Joan hipotesi honen panelera"
                    className="hover:bg-paper/80 cursor-pointer transition-colors group/row"
                  >
                    <td className="py-3 pr-3">
                      <div className="font-bold text-ink group-hover/row:text-sea text-xs sm:text-sm inline-flex items-center gap-1.5">
                        <span>{row.pilotu.izena}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-ink-muted group-hover/row:text-sea group-hover/row:translate-x-0.5 transition-transform" />
                      </div>
                      <div className="text-[11px] text-ink-muted">{row.pilotu.mota}</div>
                    </td>
                    <td className="py-3 px-2 text-right font-bold text-ink">
                      {row.esperimentuKopurua}
                    </td>
                    <td className="py-3 px-2 text-right text-ink-muted font-semibold">
                      {row.neurketaKopurua}
                    </td>
                    <td className="py-3 px-2 text-right text-ink-muted font-semibold">
                      {row.elkarrizketaKopurua}
                    </td>
                    <td
                      className="py-3 px-2 text-right font-extrabold"
                      title={row.diff ? `Zalantza-tartea: ${formatAldeaTarteaEu(row.diff)}` : undefined}
                    >
                      <span
                        className={
                          row.heterogeneoa
                            ? "text-amber-800"
                            : row.eraginPuntu > 0
                            ? "text-euskara"
                            : row.eraginPuntu < 0
                            ? "text-terracotta"
                            : "text-ink"
                        }
                      >
                        {row.heterogeneoa
                          ? "Aldakorra"
                          : `${row.eraginPuntu > 0 ? `+${row.eraginPuntu}` : row.eraginPuntu} puntu`}
                      </span>
                    </td>
                    <td className="py-3 pl-2 text-right">
                      <span
                        title={[
                          row.konfiantzaArrazoia,
                          currentUser?.role === "admin" && row.konfiantzaXehakapena
                            ? row.konfiantzaXehakapena
                            : null,
                          row.diff ? `Zalantza-tartea: ${formatAldeaTarteaEu(row.diff)}` : null,
                        ]
                          .filter(Boolean)
                          .join(" | ")}
                        className={`inline-block px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                          row.konfiantza === "Handia"
                            ? "bg-euskara/10 text-euskara border-euskara/25"
                            : row.konfiantza === "Ertaina"
                            ? "bg-amber-50 text-amber-900 border-amber-200"
                            : "bg-sand text-ink-muted border-line"
                        }`}
                      >
                        {row.konfiantza}
                        {currentUser?.role === "admin" &&
                          typeof row.konfiantzaPuntuak === "number" && (
                            <span className="ml-1 font-mono opacity-80">
                              ({row.konfiantzaPuntuak}/100)
                            </span>
                          )}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* §4 Liburutegia: tokien arteko bateratze estratifikatua (Mantel-Haenszel) */}
      {liburutegiEmaitzak.some(
        (le) =>
          le.t1_t0.estratuak.length > 0 ||
          le.t1_t0.kanpoUtzitakoak.length > 0 ||
          (le.t2_t1 &&
            (le.t2_t1.estratuak.length > 0 || le.t2_t1.kanpoUtzitakoak.length > 0))
      ) && (
        <section className="mt-8 space-y-4">
          <div>
            <h3 className="font-editorial text-xl font-semibold text-ink">
              Tokien arteko emaitza bateratuak
            </h3>
            <p className="text-xs text-ink-muted mt-0.5">
              Pilotu bera hainbat tokitan probatzean, toki bakoitza bere pisuarekin bateratzen da (gutxienez 2 toki baliodun behar dira).
            </p>
          </div>
          <div className="space-y-4">
            {liburutegiEmaitzak.map((le) => {
              const p = pilotuak.find((item) => item.id === le.pilotu_id);
              if (!p) return null;
              return <LiburutegiEmaitzaTxartela key={le.pilotu_id} pilotu={p} emaitza={le} />;
            })}
          </div>
        </section>
      )}

      {/* Metodologia Info Box */}
      <div className="mt-12 bg-paper rounded-2xl p-6 sm:p-8 border border-line flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-white border border-line flex items-center justify-center text-euskara shrink-0">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <h4 className="font-bold text-ink text-base">
              Nola funtzionatzen du hobekuntza-zikloak?
            </h4>
            <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
              1. Hipotesia eta protokoloa definitu → 2. T0 neurtu (gutxienez 4 saio) → 3. Pilotua aktibatu → 4. T1 neurtu (gutxienez 4 saio) → 5. T2 neurtu (jarraipena edo kentzea).
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white text-euskara text-xs font-bold shadow-xs shrink-0">
          <Sparkles className="w-4 h-4 text-euskara" />
          <span>Euskaraz barra-barra • Portaera-aldaketak</span>
        </div>
      </div>

      {/* Mad Libs Modal when pilot is clicked */}
      {selectedPilot && (
        <MadLibsSortzailea
          pilotu={selectedPilot}
          onClose={() => setSelectedPilot(null)}
        />
      )}

      {/* ===================== MODAL: SORTU / EDITATU PILOTUA ===================== */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 sm:p-8 shadow-lg border border-line animate-in fade-in zoom-in-95 my-8 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-line pb-4 mb-5">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 rounded-2xl bg-euskara/10 text-euskara">
                  <PlusCircle className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-bold text-ink text-lg">
                    {editingPilotId
                      ? "Editatu pilotua eta materialak"
                      : "Sortu pilotu berria (errezetak)"}
                  </h3>
                  <p className="text-xs text-ink-muted">
                    {editingPilotId
                      ? "Aldatu pilotuaren izena, deskribapena, urratsak edo erantsi PDF materialak"
                      : "Definitu zure entitaterako esku-hartze berritzaile bat eta igo PDF materialak"}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setShowCreateModal(false);
                  setEditingPilotId(null);
                }}
                className="p-2 rounded-full hover:bg-sand text-ink-muted hover:text-ink transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreatePilotSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-ink uppercase tracking-wider mb-1">
                  Pilotuaren izena *
                </label>
                <input
                  type="text"
                  required
                  value={newIzena}
                  onChange={(e) => setNewIzena(e.target.value)}
                  placeholder="Adib. Barra-barra txapak, Kafe-orduan euskaraz, Lehen hitza telefonoz..."
                  className="w-full px-4 py-2.5 rounded-xl border border-line focus:outline-hidden focus:ring-2 focus:ring-euskara/40 text-sm transition"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-ink uppercase tracking-wider mb-1">
                    Leloa / azpititulua *
                  </label>
                  <input
                    type="text"
                    required
                    value={newAzpititulua}
                    onChange={(e) => setNewAzpititulua(e.target.value)}
                    placeholder="Adib. Langileek txapa eramatea lehen hitza pizteko"
                    className="w-full px-4 py-2.5 rounded-xl border border-line focus:outline-hidden focus:ring-2 focus:ring-euskara/40 text-sm transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-ink uppercase tracking-wider mb-1">
                    Espazioa / mota *
                  </label>
                  <input
                    type="text"
                    required
                    value={newMota}
                    onChange={(e) => setNewMota(e.target.value)}
                    placeholder="Adib. Merkataritza, ikasgela, pasilloak, harrera..."
                    className="w-full px-4 py-2.5 rounded-xl border border-line focus:outline-hidden focus:ring-2 focus:ring-euskara/40 text-sm transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-ink uppercase tracking-wider mb-1">
                  Deskribapena (helburua eta zergatia) *
                </label>
                <textarea
                  required
                  rows={2}
                  value={newDeskribapena}
                  onChange={(e) => setNewDeskribapena(e.target.value)}
                  placeholder="Nola eragiten du portaeran? Zergatik lagunduko du euskararen inertzia apurtzen?"
                  className="w-full px-4 py-2.5 rounded-xl border border-line focus:outline-hidden focus:ring-2 focus:ring-euskara/40 text-sm transition"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-ink uppercase tracking-wider mb-1">
                  Adibide erreal bat
                </label>
                <input
                  type="text"
                  value={newAdibidea}
                  onChange={(e) => setNewAdibidea(e.target.value)}
                  placeholder="Adib. 'Txapa paparrean daramanean, herritarrak segurtasunez Egun on! esaten du'"
                  className="w-full px-4 py-2.5 rounded-xl border border-line focus:outline-hidden focus:ring-2 focus:ring-euskara/40 text-sm transition"
                />
              </div>

              {/* Icon & Color selector */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-ink uppercase tracking-wider mb-1.5">
                    Hautatu ikonoa
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {AVAILABLE_ICONS.map((item) => {
                      const IconComp = item.icon;
                      const isSelected = newIkonoa === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setNewIkonoa(item.id)}
                          className={`p-2 rounded-xl border transition cursor-pointer ${
                            isSelected
                              ? "bg-euskara/10 border-emerald-500 text-euskara ring-2 ring-emerald-500"
                              : "bg-white border-line text-ink-muted hover:bg-paper"
                          }`}
                          title={item.label}
                        >
                          <IconComp className="w-4 h-4" />
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-ink uppercase tracking-wider mb-1.5">
                    Hautatu kolorea
                  </label>
                  <div className="flex items-center gap-2">
                    {AVAILABLE_COLORS.map((col) => (
                      <button
                        key={col.id}
                        type="button"
                        onClick={() => setNewKolorea(col.id)}
                        className={`w-7 h-7 rounded-full ${col.bg} transition cursor-pointer flex items-center justify-center text-white ${
                          newKolorea === col.id ? `ring-3 ${col.ring} scale-110 shadow-md` : "opacity-75 hover:opacity-100"
                        }`}
                      >
                        {newKolorea === col.id && <Check className="w-3.5 h-3.5" />}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Steps inputs */}
              <div>
                <label className="block text-xs font-bold text-ink uppercase tracking-wider mb-1.5">
                  Hobekuntza-urratsak (1etik 5era)
                </label>
                <div className="space-y-1.5">
                  {newUrratsak.map((urrats, idx) => (
                    <input
                      key={idx}
                      type="text"
                      value={urrats}
                      onChange={(e) => {
                        const updated = [...newUrratsak];
                        updated[idx] = e.target.value;
                        setNewUrratsak(updated);
                      }}
                      className="w-full px-3 py-1.5 rounded-lg border border-line text-xs focus:ring-1 focus:ring-euskara/40"
                    />
                  ))}
                </div>
              </div>

              {/* PDF & Materials Upload Section */}
              <div className="p-4 rounded-2xl bg-euskara/5 border border-euskara/25 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <label className="text-xs font-extrabold text-emerald-950 uppercase tracking-wider flex items-center gap-1.5">
                      <Paperclip className="w-4 h-4 text-euskara" />
                      <span>Pilotuaren materialak (PDF / irudiak)</span>
                    </label>
                    <p className="text-[11px] text-ink-muted mt-0.5">
                      Igo pilotu honen txantiloiak, kartelak edo gida praktikoak PDF edo irudi formatuan.
                    </p>
                  </div>

                  <label
                    className={`px-3.5 py-2 rounded-xl bg-euskara hover:opacity-95 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition cursor-pointer shrink-0 self-start sm:self-auto ${
                      isUploadingModalFiles ? "opacity-70 pointer-events-none" : ""
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {isUploadingModalFiles
                        ? uploadProgressText || "PDFa igotzen..."
                        : "+ Igo PDF / irudiak"}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,application/pdf,image/*"
                      multiple
                      disabled={isUploadingModalFiles}
                      onChange={handleModalFileSelect}
                      className="hidden"
                    />
                  </label>
                </div>

                {uploadProgressText && (
                  <div className="p-2.5 rounded-xl bg-euskara/15 border border-euskara/40 text-euskara text-xs font-bold flex items-center gap-2 animate-pulse">
                    <span>⏳ {uploadProgressText}</span>
                  </div>
                )}

                {uploadError && (
                  <div className="p-2.5 rounded-xl bg-terracotta/10 border border-terracotta/25 text-terracotta text-xs font-semibold">
                    {uploadError}
                  </div>
                )}

                {newMaterialak.length > 0 ? (
                  <div className="space-y-2 pt-1">
                    {newMaterialak.map((mat, idx) => (
                      <div
                        key={mat.id}
                        className="flex items-center justify-between gap-2 bg-white p-2.5 rounded-xl border border-euskara/25 shadow-2xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <div className="p-2 rounded-lg bg-euskara/15 text-euskara shrink-0">
                            <FileText className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <input
                              type="text"
                              value={mat.izena}
                              onChange={(e) => {
                                const updated = [...newMaterialak];
                                updated[idx] = { ...mat, izena: e.target.value };
                                setNewMaterialak(updated);
                              }}
                              placeholder="Materialaren izenburua..."
                              className="w-full text-xs font-bold text-ink border-b border-transparent focus:border-emerald-500 focus:outline-hidden bg-transparent"
                            />
                            <p className="text-[10px] text-ink-muted truncate">
                              {mat.fitxategi_izena}{" "}
                              {mat.tamaina ? `• ${formatFileSize(mat.tamaina)}` : ""} • Prest gordetzeko ✓
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setNewMaterialak((prev) => prev.filter((m) => m.id !== mat.id))
                          }
                          className="p-1.5 rounded-lg text-ink-muted hover:text-terracotta hover:bg-terracotta/10 transition cursor-pointer"
                          title="Kendu fitxategi hau"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-ink-muted italic">
                    Ez dago PDF fitxategirik erantsita oraindik. Sakatu &ldquo;+ Igo PDF / irudiak&rdquo; botoia gehitzeko.
                  </p>
                )}
              </div>

              {/* Submit / Cancel Buttons */}
              <div className="pt-4 border-t border-line flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateModal(false);
                    setEditingPilotId(null);
                  }}
                  className="px-4 py-2.5 rounded-xl border border-line text-xs font-bold text-ink-muted hover:bg-paper transition cursor-pointer"
                >
                  Utzi
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingPilot || isUploadingModalFiles}
                  className="px-6 py-2.5 rounded-xl bg-euskara hover:opacity-95 text-white font-bold text-xs sm:text-sm shadow-md shadow-xs flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
                >
                  {isUploadingModalFiles
                    ? "PDFak igotzen..."
                    : isSubmittingPilot
                    ? "Gordetzen..."
                    : editingPilotId
                    ? "Gorde aldaketak"
                    : "Gorde eta argitaratu pilotua"}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================== MODAL: MATERIALAK & TXAPAK PREVIEW ===================== */}
      {showMaterialsPilot && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-3xl w-full p-6 sm:p-8 shadow-lg border border-line animate-in fade-in zoom-in-95 my-8 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-line pb-4 mb-5">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-euskara/10 text-euskara">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-ink text-lg">
                    {showMaterialsPilot.izena} • Esku-hartze materialak
                  </h3>
                  <p className="text-xs text-ink-muted">
                    PDF txantiloiak, inprimatzeko txapak eta gida praktikoak
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowMaterialsPilot(null)}
                className="p-2 rounded-full hover:bg-sand text-ink-muted hover:text-ink transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Direct PDF Upload & Attached Materials List */}
            {(() => {
              const attachedMaterials = parsePilotuMaterialak(showMaterialsPilot.materialak_json);
              const activePreviewMat = attachedMaterials.find((m) => m.id === previewMaterialId);
              const activePreviewUrl = activePreviewMat
                ? resolvedBlobUrls[activePreviewMat.id] || activePreviewMat.data_url
                : "";

              return (
                <div className="mb-6 p-4 sm:p-5 rounded-2xl bg-euskara/10 border border-euskara/25 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-extrabold text-ink flex items-center gap-2">
                        <Paperclip className="w-4 h-4 text-euskara" />
                        <span>Pilotuaren PDF eta dokumentu erantsiak ({attachedMaterials.length})</span>
                      </h4>
                      <p className="text-xs text-ink-muted mt-0.5">
                        Deskargatu, aurreikusi edo igo PDF fitxategi berriak pilotu honetarako.
                      </p>
                    </div>

                    <label className="px-4 py-2.5 rounded-xl bg-euskara hover:opacity-95 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition cursor-pointer shrink-0 self-start sm:self-auto">
                      <Upload className="w-3.5 h-3.5" />
                      <span>
                        {isUploadingDirectMaterial
                          ? uploadProgressText || "Igotzen..."
                          : "+ Igo PDF / material berria"}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,application/pdf,image/*"
                        multiple
                        disabled={isUploadingDirectMaterial}
                        onChange={(e) => handleDirectUploadInMaterialsModal(e, showMaterialsPilot)}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {uploadProgressText && (
                    <div className="p-2.5 rounded-xl bg-euskara/15 border border-euskara/40 text-euskara text-xs font-bold flex items-center gap-2 animate-pulse">
                      <span>⏳ {uploadProgressText}</span>
                    </div>
                  )}

                  {uploadError && (
                    <div className="p-3 rounded-xl bg-terracotta/10 border border-terracotta/25 text-terracotta text-xs font-semibold">
                      {uploadError}
                    </div>
                  )}

                  {attachedMaterials.length > 0 ? (
                    <div className="space-y-2.5">
                      {attachedMaterials.map((mat) => {
                        const isPreviewing = previewMaterialId === mat.id;
                        const directDownloadUrl =
                          resolvedBlobUrls[mat.id] ||
                          (mat.data_url?.startsWith("/api/materialak")
                            ? `${mat.data_url}&download=1`
                            : mat.data_url);
                        const isLargeChunked =
                          !resolvedBlobUrls[mat.id] &&
                          ((mat.chunk_count && mat.chunk_count > 2) ||
                            (mat.tamaina && mat.tamaina > 3500000));

                        return (
                          <div
                            key={mat.id}
                            className="bg-white rounded-xl p-3 border border-euskara/25 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="p-2.5 rounded-xl bg-euskara/15 text-euskara shrink-0">
                                <FileText className="w-5 h-5" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs sm:text-sm font-bold text-ink truncate">
                                  {mat.izena}
                                </p>
                                <p className="text-[11px] text-ink-muted truncate">
                                  {mat.fitxategi_izena}{" "}
                                  {mat.tamaina ? `• ${formatFileSize(mat.tamaina)}` : ""}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={async () => {
                                  if (isPreviewing) {
                                    setPreviewMaterialId(null);
                                  } else {
                                    await ensureMaterialUrl(mat);
                                    setPreviewMaterialId(mat.id);
                                  }
                                }}
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition cursor-pointer ${
                                  isPreviewing
                                    ? "bg-sea text-white border-sea"
                                    : "bg-paper hover:bg-sand text-ink border-line"
                                }`}
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>
                                  {isLoadingPreviewId === mat.id
                                    ? "Kargatzen..."
                                    : isPreviewing
                                    ? "Ezkutatu"
                                    : "Aurreikusi"}
                                </span>
                              </button>

                              {isLargeChunked ? (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const url = await ensureMaterialUrl(mat);
                                    const a = document.createElement("a");
                                    a.href = url;
                                    a.download = mat.fitxategi_izena || `${mat.izena}.pdf`;
                                    document.body.appendChild(a);
                                    a.click();
                                    document.body.removeChild(a);
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-euskara hover:opacity-95 text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs transition cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>
                                    {isLoadingPreviewId === mat.id ? "Deskargatzen..." : "Deskargatu"}
                                  </span>
                                </button>
                              ) : (
                                <a
                                  href={directDownloadUrl}
                                  download={mat.fitxategi_izena || `${mat.izena}.pdf`}
                                  className="px-3 py-1.5 rounded-lg bg-euskara hover:opacity-95 text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs transition"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Deskargatu</span>
                                </a>
                              )}

                              <button
                                type="button"
                                onClick={() =>
                                  handleDeleteDirectMaterial(showMaterialsPilot, mat.id)
                                }
                                disabled={isUploadingDirectMaterial}
                                className="p-1.5 rounded-lg text-ink-muted hover:text-terracotta hover:bg-terracotta/10 transition cursor-pointer"
                                title="Ezabatu PDF hau"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}

                      {/* Inline PDF / Image Preview */}
                      {activePreviewMat && (
                        <div className="mt-3 rounded-2xl overflow-hidden border border-line bg-slate-900">
                          <div className="px-4 py-2 bg-slate-800 text-white text-xs font-bold flex items-center justify-between">
                            <span>  Aurreikuspena: {activePreviewMat.izena}</span>
                            <button
                              type="button"
                              onClick={() => setPreviewMaterialId(null)}
                              className="text-slate-300 hover:text-white text-xs cursor-pointer"
                            >
                              Itxi aurreikuspena ✕
                            </button>
                          </div>
                          {activePreviewMat.mota?.startsWith("image/") ? (
                            <div className="p-4 flex justify-center bg-slate-900">
                              <img
                                src={activePreviewUrl}
                                alt={activePreviewMat.izena}
                                className="max-h-[460px] object-contain rounded-lg"
                              />
                            </div>
                          ) : (
                            <iframe
                              src={activePreviewUrl}
                              title={activePreviewMat.izena}
                              className="w-full h-[460px] bg-white"
                            />
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="bg-white/80 rounded-xl p-3.5 border border-dashed border-euskara/40 text-center">
                      <p className="text-xs font-semibold text-ink-muted">
                        Oraindik ez da PDF fitxategirik igo pilotu honetarako. Goiko{" "}
                        <strong>&ldquo;+ Igo PDF / material berria&rdquo;</strong> botoia sakatuta igo ditzakezu.
                      </p>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Poster / Material Previews based on Pilot */}
            {showMaterialsPilot.id === "barra-barra-txapak" ? (
              <div className="space-y-4">
                {/* Visual Badge Card */}
                <div className="border border-euskara/40 rounded-2xl p-6 bg-gradient-to-br from-emerald-600 via-teal-700 to-slate-900 text-white shadow-xl text-center relative overflow-hidden">
                  <span className="text-[10px] uppercase tracking-widest font-extrabold bg-white/20 px-3 py-1 rounded-full inline-block mb-4 border border-white/20">
                    Entitate eta harrera-guneetako txapa identifikatzailea
                  </span>

                  {/* Circular Badge Graphic */}
                  <div className="w-28 h-28 mx-auto rounded-full bg-white border-4 border-emerald-400 flex flex-col items-center justify-center text-ink shadow-lg p-2 mb-3">
                    <span className="text-[9px] font-black tracking-widest text-euskara uppercase">
                      EUSKARAZ
                    </span>
                    <span className="text-sm font-black tracking-tight text-ink uppercase">
                      BARRA
                    </span>
                    <span className="text-sm font-black tracking-tight text-euskara uppercase">
                      BARRA
                    </span>
                    <BadgeCheck className="w-3.5 h-3.5 text-euskara mt-0.5" />
                  </div>

                  <h4 className="text-xl font-black tracking-tight">
                    &ldquo;Euskaraz barra-barra: hemen lasai hitz egin dezakezu&rdquo;
                  </h4>
                  <p className="text-xs text-emerald-100 mt-2 max-w-md mx-auto">
                    Langilearen paparrean eramateko txapa (38mm / 50mm) eta harrera-gunerako identifikagarria.
                  </p>
                </div>

                {/* 3 Step Protocol for Staff */}
                <div className="border border-line rounded-2xl p-4 bg-paper space-y-2">
                  <h5 className="font-bold text-xs text-ink flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-euskara" />
                    <span>Langileentzako 3 arau sinpleak (protokoloa):</span>
                  </h5>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-xs text-ink">
                    <div className="p-2.5 rounded-xl bg-white border border-line shadow-2xs">
                      <span className="font-bold text-euskara block">1. Txapa bistara</span>
                      <p className="text-[11px] text-ink-muted mt-0.5">Txapa bularrean ikusgai eraman uneoro.</p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white border border-line shadow-2xs">
                      <span className="font-bold text-euskara block">2. Lehen hitza euskaraz</span>
                      <p className="text-[11px] text-ink-muted mt-0.5">&ldquo;Egun on!&rdquo; edo &ldquo;Arratsalde on!&rdquo; beti lehenengo.</p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white border border-line shadow-2xs">
                      <span className="font-bold text-euskara block">3. Eutsi euskarari</span>
                      <p className="text-[11px] text-ink-muted mt-0.5">Elkarrizketak aurrera egin arte, euskaraz mantendu.</p>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="border border-line rounded-2xl p-5 bg-gradient-to-br from-slate-700 via-slate-800 to-slate-900 text-white shadow-lg text-center">
                  <span className="text-[10px] uppercase tracking-widest font-bold bg-white/20 px-3 py-1 rounded-full inline-block mb-3">
                    Esku-hartze txantiloia
                  </span>
                  <h4 className="text-xl font-bold">{showMaterialsPilot.izena}</h4>
                  <p className="text-xs text-slate-300 mt-2 max-w-md mx-auto">
                    {showMaterialsPilot.deskribapena}
                  </p>
                </div>

                <div className="border border-line rounded-2xl p-4 bg-paper">
                  <h5 className="font-bold text-xs text-ink mb-1">
                    Definitutako urratsak:
                  </h5>
                  <div className="space-y-1.5 text-xs text-ink-muted">
                    {JSON.parse(showMaterialsPilot.urratsak_json || "[]").map((u: string, idx: number) => (
                      <p key={idx} className="flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 text-euskara shrink-0" />
                        <span>{u}</span>
                      </p>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Modal Bottom Buttons */}
            <div className="mt-6 pt-4 border-t border-line flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowMaterialsPilot(null)}
                className="px-4 py-2 text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer"
              >
                Itxi
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2.5 rounded-xl border border-line bg-paper hover:bg-sand text-ink font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-ink-muted" />
                  <span>Inprimatu / PDF</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const p = showMaterialsPilot;
                    setShowMaterialsPilot(null);
                    setSelectedPilot(p);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-euskara hover:opacity-95 text-white font-bold text-xs shadow-md shadow-xs flex items-center gap-1.5 transition cursor-pointer"
                >
                  <span>Aukeratu pilotua eta hasi</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DELETE PILOT CONFIRMATION MODAL */}
      {pilotToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-lg border border-line">
            <div className="flex items-start gap-3 mb-4">
              <div className="p-2.5 bg-terracotta/15 text-terracotta rounded-2xl shrink-0">
                <Trash2 className="w-5 h-5 text-terracotta" />
              </div>
              <div>
                <h3 className="font-bold text-ink text-base">
                  Pilotua katalogotik ezabatu?
                </h3>
                <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                  Ziur zaude <strong>&ldquo;{pilotToDelete.izena}&rdquo;</strong> pilotua ezabatu nahi duzula? Lotutako esperimentuak pilotu lehenetsira egokituko dira.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-line">
              <button
                type="button"
                onClick={() => setPilotToDelete(null)}
                className="px-4 py-2 text-xs font-semibold text-ink-muted hover:bg-sand rounded-xl transition cursor-pointer"
              >
                Utzi
              </button>
              <button
                type="button"
                disabled={deletingPilotId === pilotToDelete.id}
                onClick={handleConfirmDeletePilot}
                className="px-5 py-2.5 bg-terracotta hover:opacity-95 text-white font-bold text-xs rounded-xl transition shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deletingPilotId === pilotToDelete.id ? "Ezabatzen..." : "Bai, ezabatu"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
