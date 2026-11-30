import {
  buildLatxaMessages,
  createLatxaProxyResponse,
  verifyWebSession,
  type LatxaRequestBody,
} from "../../src/lib/latxaShared.ts";

function getEnv(name: string): string | undefined {
  const g = globalThis as {
    Netlify?: { env?: { get(key: string): string | undefined } };
    Deno?: { env?: { get(key: string): string | undefined } };
    process?: { env?: Record<string, string | undefined> };
  };
  return g.Netlify?.env?.get(name) ?? g.Deno?.env?.get(name) ?? g.process?.env?.[name];
}

function jsonError(error: string, status: number): Response {
  return new Response(JSON.stringify({ success: false, error }), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

export default async function handler(request: Request): Promise<Response> {
  if (request.method !== "POST") {
    return jsonError("POST metodoa behar da.", 405);
  }

  try {
    const rawSecret =
      getEnv("SESSION_SECRET") ||
      getEnv("LATXA_API_KEY") ||
      "bidean-eragin-bagera-session-key-2026";
    const isAuthed = await verifyWebSession(request, rawSecret);
    if (!isAuthed) {
      return jsonError("Saioa hasi behar duzu ekintza hau egiteko.", 401);
    }

    const apiUrl = getEnv("LATXA_API_URL")?.trim();
    const apiKey = getEnv("LATXA_API_KEY")?.trim();
    const model = getEnv("LATXA_MODEL")?.trim() || "Latxa3";

    if (!apiUrl || !apiKey) {
      return jsonError(
        "Latxaren API gakoa edo helbidea ez dago konfiguratuta zerbitzarian (Netlify Environment Variables).",
        500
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
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Errore ezezaguna Latxarekin konektatzean.",
      500
    );
  }
}

export const config = {
  path: "/api/ai/latxa",
};
