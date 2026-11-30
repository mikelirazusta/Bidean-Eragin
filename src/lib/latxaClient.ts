import { buildLatxaResult, type LatxaRequestBody } from "./latxaShared";

export interface LatxaApiResult<T = Record<string, unknown>> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function callLatxaApi<T = Record<string, unknown>>(
  payload: LatxaRequestBody
): Promise<LatxaApiResult<T>> {
  const res = await fetch("/api/ai/latxa", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Latxa-Client": "sse-v2",
    },
    body: JSON.stringify(payload),
  });

  const contentType = (res.headers.get("content-type") || "").toLowerCase();

  if (res.ok && contentType.includes("text/event-stream") && res.body) {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let currentEvent = "";
    let rawContent = "";
    let streamError: string | null = null;

    const processLine = (rawLine: string) => {
      const line = rawLine.replace(/\r$/, "");
      if (line === "") {
        currentEvent = "";
        return;
      }
      if (line.startsWith(":")) {
        // SSE keep-alive comment (: ping)
        return;
      }
      if (line.startsWith("event:")) {
        currentEvent = line.slice(6).trim();
        return;
      }
      if (!line.startsWith("data:")) return;

      const dataStr = line.slice(5).trim();
      if (!dataStr || dataStr === "[DONE]") return;

      try {
        const parsed = JSON.parse(dataStr);
        if (currentEvent === "latxa_error") {
          streamError =
            typeof parsed?.error === "string"
              ? parsed.error
              : "Errorea Latxaren zerbitzariarekin konektatzean.";
          return;
        }
        if (currentEvent === "latxa_json") {
          if (typeof parsed?.raw === "string") {
            try {
              const outer = JSON.parse(parsed.raw);
              const msg = outer?.choices?.[0]?.message?.content;
              if (typeof msg === "string") rawContent += msg;
            } catch {
              rawContent += parsed.raw;
            }
          }
          return;
        }
        const delta = parsed?.choices?.[0]?.delta;
        if (delta && typeof delta.content === "string") {
          rawContent += delta.content;
        } else if (typeof parsed?.choices?.[0]?.message?.content === "string") {
          rawContent += parsed.choices[0].message.content;
        }
      } catch {
        // Ignore partial/malformed SSE lines
      }
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        processLine(line);
      }
    }
    if (buffer.trim()) {
      processLine(buffer);
    }

    if (streamError) {
      return { success: false, error: streamError };
    }
    if (!rawContent.trim()) {
      return {
        success: false,
        error: "Latxak ez du erantzunik itzuli (konexioa eten da). Saiatu berriro.",
      };
    }

    const result = buildLatxaResult(payload.ekintza, rawContent, payload.uneko_testua);
    return { success: true, data: result as T };
  }

  // Fallback for JSON or HTML/text error responses (never call bare res.json() on Safari)
  const rawText = await res.text().catch(() => "");
  const trimmed = rawText.trim();

  if (trimmed) {
    try {
      const parsed = JSON.parse(trimmed) as LatxaApiResult<T>;
      if (parsed && typeof parsed === "object") {
        if (res.ok && parsed.success && parsed.data) {
          return parsed;
        }
        return {
          success: false,
          error:
            parsed.error ||
            `Ezin izan da Latxaren erantzuna jaso (HTTP ${res.status}).`,
        };
      }
    } catch {
      // Non-JSON response (e.g. HTML 502/504 page from proxy)
    }
  }

  return {
    success: false,
    error: `Zerbitzariak ez du erantzun baliozkorik itzuli (HTTP ${res.status}). Saiatu berriro segundo batzuk barru.`,
  };
}
