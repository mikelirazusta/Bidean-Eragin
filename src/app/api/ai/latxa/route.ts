import { NextResponse } from "next/server";
import {
  buildLatxaMessages,
  createLatxaProxyResponse,
  verifyWebSession,
  type LatxaRequestBody,
} from "@/lib/latxaShared";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const rawSecret =
      process.env.SESSION_SECRET ||
      process.env.LATXA_API_KEY ||
      "bidean-eragin-bagera-session-key-2026";
    const isAuthed = await verifyWebSession(request, rawSecret);
    if (!isAuthed) {
      return NextResponse.json(
        { success: false, error: "Saioa hasi behar duzu ekintza hau egiteko." },
        { status: 401 }
      );
    }

    const apiUrl = process.env.LATXA_API_URL?.trim();
    const apiKey = process.env.LATXA_API_KEY?.trim();
    const model = process.env.LATXA_MODEL?.trim() || "Latxa3";

    if (!apiUrl || !apiKey) {
      return NextResponse.json(
        {
          success: false,
          error: "Latxaren API gakoa edo helbidea ez dago konfiguratuta zerbitzarian (.env.local).",
        },
        { status: 500 }
      );
    }

    const body = (await request.json()) as LatxaRequestBody;
    const messages = buildLatxaMessages(body);
    const wantsSse = request.headers.get("x-latxa-client") === "sse-v2";

    return createLatxaProxyResponse({
      apiUrl,
      apiKey,
      model,
      messages,
      ekintza: body.ekintza,
      unekoTestua: body.uneko_testua,
      mode: wantsSse ? "sse" : "json",
    });
  } catch (error) {
    console.error("Errorea Latxa deian:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Errore ezezaguna Latxarekin konektatzean.",
      },
      { status: 500 }
    );
  }
}
