import { NextResponse } from "next/server";
import { getUserFromRequest, isOwnerUser } from "@/lib/auth/serverUser";
import { MCP_SERVER_VERSION } from "@/lib/mcp/version";
import { ownerStatus, probeGemini, NOT_TESTED, type Health } from "@/lib/integrations/status";
import { checkSpeechService, speechConfig } from "@/lib/assessments/azureSpeech";
import { AI_CONFIG } from "@/lib/config";
import { GEMINI_TTS_MODEL, GEMINI_TTS_LITE_MODEL, CARTESIA_MODEL, INWORLD_MODEL, ELEVENLABS_MODEL, OPENAI_TTS_MODEL, getDeepgramTtsModel } from "@/lib/ttsProviders";

export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const user = await getUserFromRequest(req);
  const result = await ownerStatus(Boolean(user && isOwnerUser(user)), readStatus);
  return NextResponse.json(result.body, { status: result.status, headers: { "Cache-Control": "private, no-store" } });
}

async function readStatus() {
  const present = (...keys: string[]) => keys.every(key => Boolean(process.env[key]?.trim()));
  const [gemini, azure] = await Promise.all([
    probeGemini(process.env.GEMINI_API_KEY),
    speechConfig() ? checkSpeechService().then(result => ({
      health: result.ok ? "confirmed" as const : "failed" as const,
      error: result.ok ? null : "Azure не принял запрос токена. Проверьте ключ, регион и доступность."
    })) : Promise.resolve(NOT_TESTED),
  ]);
  const entry = (name: string, configured: boolean, model: string, check: Health = NOT_TESTED) => ({
    name, configured, model, ...check, quota: null
  });
  return {
    commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local",
    mcp: MCP_SERVER_VERSION,
    integrations: [
      entry("Gemini API", present("GEMINI_API_KEY"), AI_CONFIG.model, gemini),
      entry("Gemini Live / перевод", present("GEMINI_API_KEY"), "gemini-3.8-live / gemini-4-live-translate"),
      entry("Gemini ASR", present("GEMINI_API_KEY"), "gemini-3.5-transcribe"),
      entry("Gemini TTS", present("GEMINI_API_KEY"), `${GEMINI_TTS_LITE_MODEL} / ${GEMINI_TTS_MODEL}`),
      entry("Azure Speech", Boolean(speechConfig()), "Pronunciation Assessment", azure),
      entry("Deepgram TTS", present("DEEPGRAM_API_KEY"), getDeepgramTtsModel("de") ?? "German"),
      entry("Deepgram ASR (кандидат)", present("DEEPGRAM_API_KEY"), "Nova-3"),
      entry("Cartesia", present("CARTESIA_API_KEY"), CARTESIA_MODEL),
      entry("ElevenLabs", present("ELEVENLABS_API_KEY") || present("ELVENLABS_API_KEY"), ELEVENLABS_MODEL),
      entry("Inworld", present("INWORLD_API_KEY"), INWORLD_MODEL),
      entry("Speechify", present("SPEECHIFY_API_KEY", "SPEECHIFY_VOICE_ID"), "Simba 3.0 / 3.5"),
      entry("OpenAI", present("GPT_API_KEY") || present("OPENAI_API_KEY"), OPENAI_TTS_MODEL),
      entry("Supabase", present("NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"), "Database"),
      entry("YouTube", present("GCP_YOUTUBE_API_KEY"), "Data API"),
      entry("Supadata", present("SUPADATA_API_KEY"), "Transcripts"),
    ],
  };
}
