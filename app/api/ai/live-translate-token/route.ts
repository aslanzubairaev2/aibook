import { NextResponse } from "next/server";
import { GoogleGenAI, Modality } from "@google/genai";
import { getApiKeyForRequest } from "@/lib/ai/serverAuth";
import { LIVE_TRANSLATE_MODEL } from "@/lib/ai/liveModels";
import { LIVE_TRANSLATE_REALTIME_INPUT } from "@/lib/ai/liveTranslateConfig";

export const dynamic = "force-dynamic";

/** Issues a single-use, short-lived token for the browser's direct Live API socket. */
export async function GET(req: Request) {
  // No usable key is a different problem from Google refusing the token, and the
  // fix differs (sign in / add a key in Settings vs. the model or the key's
  // access) — so say which one it is rather than one blanket "unavailable".
  let apiKey: string;
  try {
    apiKey = await getApiKeyForRequest(req);
  } catch (error) {
    console.warn("Live translate: no API key for request:", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: "Нет доступа к Gemini: войдите в аккаунт владельца или укажите свой ключ Gemini в Настройках" },
      { status: 401 },
    );
  }

  try {
    const client = new GoogleGenAI({ apiKey });
    const token = await client.authTokens.create({
      config: {
        uses: 1,
        expireTime: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
        newSessionExpireTime: new Date(Date.now() + 60 * 1000).toISOString(),
        liveConnectConstraints: {
          model: LIVE_TRANSLATE_MODEL,
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            translationConfig: { targetLanguageCode: "ru", echoTargetLanguage: true },
            realtimeInputConfig: LIVE_TRANSLATE_REALTIME_INPUT,
          },
        },
      },
    });
    return NextResponse.json({ token: token.name, model: LIVE_TRANSLATE_MODEL });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.warn("Live translate token unavailable:", reason);
    return NextResponse.json(
      { error: `Gemini не выдал токен для ${LIVE_TRANSLATE_MODEL}: ${reason.slice(0, 160)}` },
      { status: 503 },
    );
  }
}
