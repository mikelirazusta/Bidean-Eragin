import crypto from "crypto";
import { NextResponse } from "next/server";
import db, { User, syncDbFromCloud, syncDbToCloud } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/auth";

const RESET_TTL_MS = 30 * 60 * 1000; // 30 minutu
const MAX_RESET_ATTEMPTS = 5;

interface StoredResetRecord {
  hash: string;
  exp: number;
  attempts: number;
}

function getServerRecoverySecret(): string | null {
  const raw = (
    process.env.PASSWORD_RESET_SECRET ||
    process.env.ADMIN_RESET_KEY ||
    ""
  ).trim();
  return raw.length >= 6 ? raw : null;
}

function timingSafeMatch(aStr: string, bStr: string): boolean {
  const a = Buffer.from(aStr, "utf-8");
  const b = Buffer.from(bStr, "utf-8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function getResetKey(userId: string): string {
  return `__pw_reset_${userId}`;
}

export async function POST(request: Request) {
  try {
    await syncDbFromCloud();
    const body = await request.json();
    const action = String(body?.action || "").trim();
    const cleanEmail = String(body?.email || "").trim().toLowerCase();

    if (!cleanEmail || !cleanEmail.includes("@")) {
      return NextResponse.json(
        { success: false, error: "Sartu helbide elektroniko baliozko bat." },
        { status: 400 }
      );
    }

    const user = db
      .prepare("SELECT * FROM users WHERE LOWER(email) = ?")
      .get(cleanEmail) as User | undefined;

    if (action === "request") {
      const resendKey = (process.env.RESEND_API_KEY || "").trim();
      const hasRecoveryKey = Boolean(getServerRecoverySecret());

      if (!resendKey) {
        return NextResponse.json({
          success: true,
          mode: "manual",
          hasRecoveryKey,
          message: hasRecoveryKey
            ? "Sartu berreskuratze-kodea eta pasahitz berria."
            : "Posta elektroniko bidezko bidalketa automatikoa ez dago aktibatuta oraindik. Entitate bat bazara, jarri harremanetan Bagerarekin (aktibazioa@bagera.eus) pasahitza berritzeko; administratzailea bazara, ezarri PASSWORD_RESET_SECRET Netlifyn.",
        });
      }

      if (!user) {
        // Erabiltzaile-zerrenda ez agerian uzteko, erantzun bera itzuli
        return NextResponse.json({
          success: true,
          mode: "email",
          hasRecoveryKey,
          message:
            "Helbide hori sisteman badago, 6 digituko berreskuratze-kodea bidali dugu posta elektronikora (30 minutuz baliozkoa).",
        });
      }

      const code = String(crypto.randomInt(100000, 1000000));
      const record: StoredResetRecord = {
        hash: hashPassword(code),
        exp: Date.now() + RESET_TTL_MS,
        attempts: 0,
      };
      const resetKey = getResetKey(user.id);
      const nowIso = new Date().toISOString();

      db.prepare(`
        INSERT INTO ui_texts (key, value, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
      `).run(resetKey, JSON.stringify(record), nowIso);
      await syncDbToCloud();

      const fromEmail =
        (process.env.EMAIL_FROM || "").trim() || "Bidean Eragin <onboarding@resend.dev>";

      const mailRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${resendKey}`,
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [user.email],
          subject: "Bidean Eragin — Pasahitza berreskuratzeko kodea",
          html: `
            <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 480px; margin: 0 auto; color: #1c1917;">
              <h2 style="color: #0d5c63;">Pasahitza berreskuratzea</h2>
              <p>Kaixo ${user.name || ""},</p>
              <p>Bidean Eragin plataformako pasahitza berritzeko kodea eskatu duzu. Erabili 6 digituko kode hau (30 minutuz baliozkoa):</p>
              <div style="font-size: 28px; font-weight: 800; letter-spacing: 6px; padding: 16px; background: #f5f2eb; border-radius: 12px; text-align: center; color: #0d5c63;">
                ${code}
              </div>
              <p style="font-size: 13px; color: #78716c; margin-top: 16px;">Zuk eskatu ez baduzu, ez ikusi egin mezu honi; zure pasahitza ez da aldatuko.</p>
            </div>
          `,
        }),
      });

      if (!mailRes.ok) {
        const errText = await mailRes.text().catch(() => "");
        console.error("Resend posta-errorea:", mailRes.status, errText);
        return NextResponse.json(
          {
            success: false,
            error:
              "Ezin izan da berreskuratze-mezua bidali posta elektronikora. Egiaztatu RESEND_API_KEY / EMAIL_FROM konfigurazioa.",
          },
          { status: 502 }
        );
      }

      return NextResponse.json({
        success: true,
        mode: "email",
        hasRecoveryKey,
        message:
          "6 digituko berreskuratze-kodea bidali dugu zure posta elektronikora (30 minutuz baliozkoa).",
      });
    }

    if (action === "confirm") {
      const code = String(body?.code || "").trim();
      const newPassword = String(body?.newPassword || "").trim();

      if (!code) {
        return NextResponse.json(
          { success: false, error: "Sartu berreskuratze-kodea." },
          { status: 400 }
        );
      }
      if (newPassword.length < 4) {
        return NextResponse.json(
          { success: false, error: "Pasahitz berriak gutxienez 4 karaktere izan behar ditu." },
          { status: 400 }
        );
      }
      if (!user) {
        return NextResponse.json(
          { success: false, error: "Kodea edo helbide elektronikoa ez da zuzena." },
          { status: 400 }
        );
      }

      let authorized = false;
      let usedEmailToken = false;

      // 1. Egiaztatu zerbitzariko berreskuratze-gakoa (PASSWORD_RESET_SECRET / ADMIN_RESET_KEY)
      const serverSecret = getServerRecoverySecret();
      if (serverSecret && timingSafeMatch(code, serverSecret)) {
        authorized = true;
      }

      // 2. Egiaztatu posta elektronikoz bidalitako 6 digituko kodea
      const resetKey = getResetKey(user.id);
      if (!authorized) {
        const row = db
          .prepare("SELECT value FROM ui_texts WHERE key = ?")
          .get(resetKey) as { value: string } | undefined;

        if (row?.value) {
          try {
            const parsed = JSON.parse(row.value) as StoredResetRecord;
            if (parsed.exp < Date.now()) {
              db.prepare("DELETE FROM ui_texts WHERE key = ?").run(resetKey);
              await syncDbToCloud();
              return NextResponse.json(
                {
                  success: false,
                  error: "Berreskuratze-kodea iraungi da. Eskatu kode berri bat.",
                },
                { status: 400 }
              );
            }
            if ((parsed.attempts || 0) >= MAX_RESET_ATTEMPTS) {
              db.prepare("DELETE FROM ui_texts WHERE key = ?").run(resetKey);
              await syncDbToCloud();
              return NextResponse.json(
                {
                  success: false,
                  error: "Saiakera gehiegi egin dira. Eskatu kode berri bat.",
                },
                { status: 429 }
              );
            }
            if (verifyPassword(code, parsed.hash)) {
              authorized = true;
              usedEmailToken = true;
            } else {
              const updated: StoredResetRecord = {
                ...parsed,
                attempts: (parsed.attempts || 0) + 1,
              };
              db.prepare("UPDATE ui_texts SET value = ?, updated_at = ? WHERE key = ?").run(
                JSON.stringify(updated),
                new Date().toISOString(),
                resetKey
              );
              await syncDbToCloud();
            }
          } catch {
            // Invalid stored JSON
          }
        }
      }

      if (!authorized) {
        return NextResponse.json(
          { success: false, error: "Berreskuratze-kodea ez da zuzena." },
          { status: 400 }
        );
      }

      db.prepare("UPDATE users SET password = ? WHERE id = ?").run(
        hashPassword(newPassword),
        user.id
      );
      if (usedEmailToken) {
        db.prepare("DELETE FROM ui_texts WHERE key = ?").run(resetKey);
      }
      await syncDbToCloud();

      return NextResponse.json({
        success: true,
        message: "Pasahitza ondo eguneratu da! Orain saioa has dezakezu pasahitz berriarekin.",
      });
    }

    return NextResponse.json(
      { success: false, error: "Ekintza baliogabea." },
      { status: 400 }
    );
  } catch (error) {
    console.error("Errorea pasahitza berreskuratzean:", error);
    return NextResponse.json(
      { success: false, error: "Errorea gertatu da pasahitza berreskuratzean." },
      { status: 500 }
    );
  }
}
