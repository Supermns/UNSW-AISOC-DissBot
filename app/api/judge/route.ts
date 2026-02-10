import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";

type Turn = { role: "user" | "assistant"; text: string; ts?: number };

// Zod schema for the judge output (what your client expects)
const JudgeSchema = z.object({
  score: z.coerce.number().int().min(0).max(10),
  verdict: z.string().min(1).max(180),
  best_line: z.string().max(140),
  tip: z.string().max(140),
});

function extractJsonString(raw: string): string {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenced?.[1]) return fenced[1].trim();

  const first = raw.indexOf("{");
  const last = raw.lastIndexOf("}");
  if (first !== -1 && last !== -1 && last > first) {
    return raw.slice(first, last + 1).trim();
  }

  return raw.trim();
}

function toCleanString(value: unknown, max = 180): string {
  if (value == null) return "";
  if (typeof value === "string") return value.slice(0, max);
  try {
    return JSON.stringify(value).slice(0, max);
  } catch {
    return String(value).slice(0, max);
  }
}

function normalizeJudgePayload(value: unknown) {
  const obj = (value && typeof value === "object") ? (value as Record<string, unknown>) : {};

  const scoreRaw = obj.score ?? obj.rating ?? obj.grade;
  const score = typeof scoreRaw === "number" || typeof scoreRaw === "string"
    ? Number(scoreRaw)
    : 0;

  const verdictRaw = obj.verdict ?? obj.feedback ?? obj.message ?? obj.summary;
  const bestLineRaw = obj.best_line ?? obj.bestLine ?? obj.best ?? obj.highlight;
  const tipRaw = obj.tip ?? obj.suggestion ?? obj.advice;

  return {
    score: Number.isFinite(score) ? Math.max(0, Math.min(10, Math.round(score))) : 0,
    verdict: toCleanString(verdictRaw, 180) || "Judge response was malformed. Try again.",
    best_line: toCleanString(bestLineRaw, 140),
    tip: toCleanString(tipRaw, 140),
  };
}

export async function POST(req: Request) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "Missing GEMINI_API_KEY in server env" },
        { status: 500 }
      );
    }

    const body = await req.json();
    const turns: Turn[] = Array.isArray(body?.turns) ? body.turns : [];
    if (turns.length < 2) {
      return NextResponse.json({ error: "Need at least 2 turns" }, { status: 400 });
    }

    // Trim + sanitize
    const trimmed = turns.slice(-12).map((t) => ({
      role: t.role,
      text: String(t.text ?? "").slice(0, 500),
    }));

    const transcript = trimmed
      .map((t) => `${t.role.toUpperCase()}: ${t.text}`)
      .join("\n");

    const rubric = `
You are judging how well the USER "dissed" the AI in a playful, PG-13 way.

Score 1–10 (integer):
- 1–3: weak/generic, not targeted, low creativity
- 4–6: decent, relevant, some cleverness
- 7–8: strong, original, punchy, well-timed
- 9–10: elite, hilarious, creative, clean (no slurs/threats)

Return short, fun feedback. Do NOT encourage hate, slurs, threats, or harassment.
`.trim();

    const prompt = `${rubric}

Return ONLY valid JSON with keys:
{"score": 1-10, "verdict": "string", "best_line": "string", "tip": "string"}
If unsure, set best_line/tip to empty strings.

Conversation (most recent turns):
${transcript}
`;

    // Gemini client
    const ai = new GoogleGenAI({ apiKey });

    // IMPORTANT: structured output config per Gemini docs:
    // responseMimeType: "application/json"
    // responseJsonSchema: <JSON Schema>
    // :contentReference[oaicite:2]{index=2}
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash", // can choose model
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseJsonSchema: zodToJsonSchema(JudgeSchema as any),
        // Optional: reduce randomness
        temperature: 0.2,
      },
    });

    // Gemini returns JSON as a string in response.text (per docs examples) :contentReference[oaicite:3]{index=3}
    const raw = response.text?.trim();
    if (!raw) throw new Error("Empty judge response");

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(extractJsonString(raw));
    } catch {
      throw new Error("Judge returned non-JSON output");
    }

    const normalized = normalizeJudgePayload(parsedJson);
    const validated = JudgeSchema.safeParse(normalized);
    if (!validated.success) {
      console.warn("Judge schema parse failed:", validated.error.flatten());
      return NextResponse.json(
        {
          score: 0,
          verdict: "Judge response was malformed. Try again.",
          best_line: "",
          tip: "",
        },
        { status: 200 }
      );
    }

    return NextResponse.json(validated.data);
  } catch (err: any) {
    console.error("Judge error:", err);
    return NextResponse.json(
      { error: err?.message || "Judge failed" },
      { status: 500 }
    );
  }
}
