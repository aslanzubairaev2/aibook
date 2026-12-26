import { NextResponse } from "next/server";
import { getUserFromRequest, isOwnerUser } from "@/lib/auth/serverUser";
import { MCP_SERVER_VERSION } from "@/lib/mcp/version";
import { AI_CONFIG } from "@/lib/config";
import { GEMINI_TTS_MODEL, GEMINI_TTS_LITE_MODEL, CARTESIA_MODEL, INWORLD_MODEL, ELEVENLABS_MODEL, OPENAI_TTS_MODEL, getDeepgramTtsModel } from "@/lib/ttsProviders";

export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user || !isOwnerUser(user)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const present = (...keys: string[]) => keys.every(key => Boolean(process.env[key]?.trim()));
  const entry = (name: string, configured: boolean, model: string) => ({
    name, configured, model, health: "not_tested", quota: null
  });
  return NextResponse.json({
    commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local",
    mcp: MCP_SERVER_VERSION,
    integrations: [
      entry("Gemini", present("GEMINI_API_KEY"), AI_CONFIG.model),
      entry("Gemini TTS", present("GEMINI_API_KEY"), `${GEMINI_TTS_LITE_MODEL} / ${GEMINI_TTS_MODEL}`),
      entry("Azure Speech", present("AZURE_SPEECH_KEY", "AZURE_SPEECH_REGION"), "Pronunciation Assessment"),
      entry("Deepgram", present("DEEPGRAM_API_KEY"), getDeepgramTtsModel("de") ?? "German"),
      entry("Cartesia", present("CARTESIA_API_KEY"), CARTESIA_MODEL),
      entry("ElevenLabs", present("ELEVENLABS_API_KEY") || present("ELVENLABS_API_KEY"), ELEVENLABS_MODEL),
      entry("Inworld", present("INWORLD_API_KEY"), INWORLD_MODEL),
      entry("Speechify", present("SPEECHIFY_API_KEY", "SPEECHIFY_VOICE_ID"), "Simba 3.0"),
      entry("OpenAI", present("GPT_API_KEY") || present("OPENAI_API_KEY"), OPENAI_TTS_MODEL),
      entry("Supabase", present("NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"), "Database"),
      entry("YouTube", present("GCP_YOUTUBE_API_KEY"), "Data API"),
      entry("Supadata", present("SUPADATA_API_KEY"), "Transcripts"),
    ],
  }, { headers: { "Cache-Control": "private, no-store" } });
}
