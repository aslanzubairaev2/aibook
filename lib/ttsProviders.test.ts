import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildGeminiSpeechPrompt,
  buildGeminiSpeechStyle,
  geminiSpeechStyleVersion,
  geminiTtsCacheKey,
  isVerbatimGeminiTtsModel,
  getElevenLabsLanguageCode,
  getGeminiTtsLanguageCode,
  getLanguageName,
  isPromptDirectedTts,
  teacherInstructions,
  getAvailableTtsProviders,
  getBcp47Locale,
  getSpeechifyLocale,
  getSpeechifyModel,
  getStaticTtsVoices,
  isCartesiaTtsSupported,
  isCartesiaVoiceId,
  isInworldTtsSupported,
  isValidVoiceRef,
  supportsVoiceChoice,
  isOpenAiTtsSupported,
  isSpeechifyTtsSupported,
  getTtsProviderLabel,
  getTtsProviderChain,
  getInworldAuthorizationHeader,
  normalizeOpenAiVoice,
  normalizeTtsProvider,
} from "./ttsProviders.ts";

test("picks Simba 3.0 for the languages it covers", () => {
  // Simba 3.2 is English-only, so the German deck must not be routed to it.
  for (const lang of ["de", "de-DE", "en", "es", "fr", "it", "pt"]) {
    assert.equal(getSpeechifyModel(lang), "simba-3.0", lang);
  }
});

test("falls to Simba 3.5 outside the lower-cost Simba 3.0 set", () => {
  for (const lang of ["ru", "ja", "pl", "tr", "zh"]) {
    assert.equal(getSpeechifyModel(lang), "simba-3.5", lang);
  }
});

test("expands a bare language code into the locale Speechify wants", () => {
  assert.equal(getSpeechifyLocale("de"), "de-DE");
  assert.equal(getSpeechifyLocale("DE"), "de-DE");
  assert.equal(getSpeechifyLocale("pt"), "pt-BR");
});

test("keeps a caller's explicit locale rather than flattening it", () => {
  // "de-AT" would otherwise become "de-DE" and lose the Austrian voice.
  assert.equal(getSpeechifyLocale("de-AT"), "de-AT");
  assert.equal(getSpeechifyLocale("es-MX"), "es-MX");
});

test("reports no support for a language with no locale mapping", () => {
  assert.equal(getSpeechifyLocale("xx"), null);
  assert.equal(isSpeechifyTtsSupported("xx"), false);
  assert.equal(isSpeechifyTtsSupported("de"), true);
});

test("offers every voice that can speak German, best first and browser last", () => {
  assert.deepEqual(
    getAvailableTtsProviders("de"),
    ["gemini", "inworld", "elevenlabs", "cartesia", "deepgram", "speechify", "local"],
  );

  // Polish has a locale for the paid voices but no Deepgram model.
  assert.deepEqual(
    getAvailableTtsProviders("pl"),
    ["gemini", "inworld", "elevenlabs", "cartesia", "speechify", "local"],
  );

  // Greek is outside Sonic's language list but ElevenLabs and Speechify have it.
  assert.deepEqual(
    getAvailableTtsProviders("el"),
    ["gemini", "inworld", "elevenlabs", "speechify", "local"],
  );

  // A language nobody maps leaves just the browser behind Gemini. OpenAI used
  // to fill this gap (it reads the language off the text) but is deliberately
  // no longer offered.
  assert.deepEqual(getAvailableTtsProviders("xx"), ["gemini", "local"]);
});

test("labels the new providers", () => {
  assert.equal(getTtsProviderLabel("speechify"), "Speechify Simba");
  assert.equal(getTtsProviderLabel("inworld"), "Inworld TTS");
  assert.equal(getTtsProviderLabel("openai"), "OpenAI GPT-4o");
  assert.equal(getTtsProviderLabel("cartesia"), "Cartesia Sonic");
});

test("Sonic 2 speaks its own list of languages and no others", () => {
  for (const lang of ["de", "ru", "ja", "pl", "sv"]) {
    assert.equal(isCartesiaTtsSupported(lang), true, lang);
  }
  // Greek, Hebrew and the rest are outside Sonic 2's list.
  for (const lang of ["el", "he", "uk", "xx"]) {
    assert.equal(isCartesiaTtsSupported(lang), false, lang);
  }
});

test("offers a male cast for the engines whose voices are fixed", () => {
  assert.equal(supportsVoiceChoice("gemini"), true);
  assert.equal(supportsVoiceChoice("elevenlabs"), true);
  // Deepgram picks its voice from the language, so there is nothing to choose.
  assert.equal(supportsVoiceChoice("deepgram"), false);
  assert.equal(supportsVoiceChoice("local"), false);

  // The fixed casts are known up front; the account-held ones are fetched.
  assert.ok((getStaticTtsVoices("gemini") ?? []).some((v) => v.id === "Algenib"));
  assert.ok((getStaticTtsVoices("openai") ?? []).every((v) => v.id === v.id.toLowerCase()));
  assert.equal(getStaticTtsVoices("cartesia"), null);
  assert.equal(getStaticTtsVoices("elevenlabs"), null);
});

test("only forwards a voice reference that looks like one", () => {
  assert.equal(isValidVoiceRef("Algenib"), true);
  assert.equal(isValidVoiceRef("a5136bf9-224c-4d76-b823-52bd5efcffcc"), true);
  assert.equal(isValidVoiceRef("CwhRBWXzGAHq8TQ4Fs17"), true);
  // Anything that could steer the upstream request is not a voice.
  assert.equal(isValidVoiceRef("../../etc/passwd"), false);
  assert.equal(isValidVoiceRef('{"model":"x"}'), false);
  assert.equal(isValidVoiceRef(""), false);
});

test("tells a Cartesia voice id from a voice name", () => {
  assert.equal(isCartesiaVoiceId("a0e99841-438c-4a64-b679-ae501e7d6091"), true);
  // The library shows names; those need looking up before they can be used.
  assert.equal(isCartesiaVoiceId("Jameson"), false);
  assert.equal(isCartesiaVoiceId(""), false);
});

test("GPT-4o needs no locale, so it speaks every language", () => {
  for (const lang of ["de", "ru", "zh", "xx"]) {
    assert.equal(isOpenAiTtsSupported(lang), true, lang);
  }
});

test("takes an OpenAI voice in the casing the playground shows it", () => {
  // The playground lists "Ash"; the API accepts only "ash" and 400s otherwise.
  assert.equal(normalizeOpenAiVoice("Ash"), "ash");
  assert.equal(normalizeOpenAiVoice(" ALLOY "), "alloy");
  assert.equal(normalizeOpenAiVoice("onyx"), "onyx");
  // Not a voice at all: leave it be, so OpenAI's own message explains it.
  assert.equal(normalizeOpenAiVoice("Matthias"), "Matthias");
});

test("accepts the names a learner might type for GPT-4o", () => {
  for (const alias of ["openai", "gpt", "gpt-4o", "GPT_4o", " OpenAI "]) {
    assert.equal(normalizeTtsProvider(alias), "openai", alias);
  }
});

test("Inworld takes the same locale tags, since one voice covers many languages", () => {
  assert.equal(isInworldTtsSupported("de"), true);
  assert.equal(isInworldTtsSupported("ru"), true);
  assert.equal(isInworldTtsSupported("xx"), false);
  assert.equal(getBcp47Locale("de"), "de-DE");
});

test("builds the automatic Gemini fallback chain in preference order", () => {
  assert.deepEqual(
    getTtsProviderChain(undefined, "de"),
    ["gemini", "inworld", "elevenlabs", "cartesia", "speechify"],
  );
  // With no locale mapping, nothing else can answer for Gemini any more —
  // OpenAI used to fill this gap but is deliberately excluded.
  assert.deepEqual(getTtsProviderChain("gemini", "xx"), ["gemini"]);
  assert.deepEqual(getTtsProviderChain("speechify", "de"), ["speechify"]);
  // OpenAI is no longer an available provider at all, so an explicit request
  // for it resolves to the browser voice rather than being honoured.
  assert.deepEqual(getTtsProviderChain("openai", "de"), ["local"]);
  assert.deepEqual(getTtsProviderChain("cartesia", "de"), ["cartesia"]);
});

test("normalizes a missing provider to Gemini", () => {
  assert.equal(getTtsProviderChain(undefined, "de")[0], "gemini");
});

test("accepts both supported Inworld key shapes", () => {
  assert.equal(getInworldAuthorizationHeader("abc123"), "Basic abc123");
  assert.equal(getInworldAuthorizationHeader(" Basic abc123 "), "Basic abc123");
});

// ─── Telling the engine what to do ───────────────────────────────────────────
//
// Two failures these guard against, both seen in a real session: the German
// "so" read aloud as English, because nothing said which language it was; and
// the German "lacht" answered with laughter rather than with the word, because
// nothing said it was a word to pronounce rather than a meaning to perform.

test("the Gemini prompt names the language and ends with the text to speak", () => {
  const prompt = buildGeminiSpeechPrompt("lacht", "de");

  assert.match(prompt, /in German/);
  // Direction first, text last: everything after the colon is what gets said,
  // so the word has to be the tail of the prompt and nothing may follow it.
  assert.ok(prompt.endsWith(": lacht"), prompt);
});

test("the Gemini prompt forbids acting the word out", () => {
  const prompt = buildGeminiSpeechPrompt("lacht", "de");

  assert.match(prompt, /without acting it out/);
  assert.match(prompt, /sound effects/);
});

test("a verbatim-transcript model is sent the word and nothing else", () => {
  // Gemini 3.8 speaks whatever it is given: the prose direction the older
  // models obeyed came back as a fifteen-second reading of the instruction.
  assert.equal(buildGeminiSpeechPrompt("berühmt", "de", "gemini-3.8-flash-tts"), "berühmt");
  assert.equal(buildGeminiSpeechPrompt("die", "de", "gemini-3.8-flash-lite-tts"), "die");
  // The older models still get their direction.
  assert.ok(buildGeminiSpeechPrompt("lacht", "de", "gemini-3.1-flash-tts-preview").endsWith(": lacht"));
});

test("a verbatim-transcript model is told the language in its style annotation", () => {
  // It takes no language code: without this a lone "so" is read as English.
  const style = buildGeminiSpeechStyle("de-AT");
  assert.match(style ?? "", /Native German speaker/);
  assert.match(style ?? "", /standard German pronunciation/);
  assert.match(style ?? "", /no laughter or sound effects/);
  // No name, no claim: the model guesses rather than being told something wrong.
  assert.equal(buildGeminiSpeechStyle("xx"), null);
});

test("only Gemini 3.8 and later read their input verbatim", () => {
  assert.equal(isVerbatimGeminiTtsModel("gemini-3.8-flash-tts"), true);
  assert.equal(isVerbatimGeminiTtsModel("gemini-3.8-flash-lite-tts"), true);
  assert.equal(isVerbatimGeminiTtsModel("gemini-4.0-flash-tts"), true);
  assert.equal(isVerbatimGeminiTtsModel("gemini-3.1-flash-tts-preview"), false);
  assert.equal(isVerbatimGeminiTtsModel("gemini-2.5-pro-preview-tts"), false);
  assert.equal(isVerbatimGeminiTtsModel("not-a-gemini-id"), false);
});

test("every Gemini model keeps its recordings apart from every other", () => {
  // The un-prefixed key holds everything the 3.1 preview ever recorded; it
  // must stay that model's, whatever the default model becomes.
  assert.equal(geminiTtsCacheKey("gemini-3.1-flash-tts-preview", "Algenib"), "Algenib:s3");
  assert.equal(geminiTtsCacheKey("gemini-3.8-flash-tts", "Algenib"), "gemini-3.8-flash-tts:Algenib:t2");
  assert.equal(
    geminiTtsCacheKey("gemini-2.5-flash-preview-tts", "Charon"),
    "gemini-2.5-flash-preview-tts:Charon:s3",
  );
  assert.notEqual(geminiSpeechStyleVersion("gemini-3.8-flash-tts"), geminiSpeechStyleVersion("gemini-3.1-flash-tts-preview"));
});

test("a language with no name still gets a usable prompt", () => {
  const prompt = buildGeminiSpeechPrompt("lacht", "xx");

  assert.doesNotMatch(prompt, /\bin null\b|\bin undefined\b/);
  assert.ok(prompt.endsWith(": lacht"), prompt);
});

test("the spoken instructions name the language and rule out sound effects", () => {
  const german = teacherInstructions("de");

  assert.match(german, /The text is German/);
  assert.match(german, /German pronunciation/);
  assert.match(german, /laughter/);
  assert.match(german, /never performed/);
});

test("instructions for an unnamed language fall back to the text's own", () => {
  const unknown = teacherInstructions("xx");

  assert.doesNotMatch(unknown, /\bnull\b|\bundefined\b/);
  assert.match(unknown, /in the language of the text/);
  // The no-acting direction is not conditional on knowing the language.
  assert.match(unknown, /laughter/);
});

test("a language name is only claimed for languages we have one for", () => {
  assert.equal(getLanguageName("de"), "German");
  assert.equal(getLanguageName("de-AT"), "German");
  assert.equal(getLanguageName("xx"), null);
});

test("Gemini receives a supported structured locale for short German words", () => {
  assert.equal(getGeminiTtsLanguageCode("de"), "de-DE");
  assert.equal(getGeminiTtsLanguageCode("de-AT"), "de-DE");
  assert.equal(getGeminiTtsLanguageCode("zh"), "cmn-CN");
  assert.equal(getGeminiTtsLanguageCode("sv"), null);
});

test("ElevenLabs is told the language only by the models that accept one", () => {
  // Sending language_code to a model that does not take it is a 400, not a hint.
  assert.equal(getElevenLabsLanguageCode("eleven_flash_v2_5", "de"), "de");
  assert.equal(getElevenLabsLanguageCode("eleven_turbo_v2_5", "de-AT"), "de");
  assert.equal(getElevenLabsLanguageCode("eleven_multilingual_v2", "de"), null);
  assert.equal(getElevenLabsLanguageCode("eleven_flash_v2_5", "xx"), null);
});

test("only the engines that take direction expire on a style change", () => {
  assert.equal(isPromptDirectedTts("gemini"), true);
  assert.equal(isPromptDirectedTts("openai"), true);
  // The rest are configured in fields, and make the same sound as before.
  assert.equal(isPromptDirectedTts("deepgram"), false);
  assert.equal(isPromptDirectedTts("cartesia"), false);
  assert.equal(isPromptDirectedTts("elevenlabs"), false);
});


test("automatic Gemini routing and Deepgram model isolation", async () => {
  const { getGeminiTtsSetting, resolveGeminiTtsModel, GEMINI_TTS_MODEL, GEMINI_TTS_LITE_MODEL, GEMINI_TTS_FALLBACK_MODELS, getDeepgramTtsModel, getDeepgramTtsEndpoint } = await import("./ttsProviders.ts");
  assert.equal(getGeminiTtsSetting(undefined), "auto");
  assert.equal(getGeminiTtsSetting("gemini-3.1-flash-tts-preview"), "auto");
  assert.equal(getGeminiTtsSetting(GEMINI_TTS_MODEL), GEMINI_TTS_MODEL);
  assert.equal(resolveGeminiTtsModel("ihrem Bruder", "auto"), GEMINI_TTS_LITE_MODEL);
  assert.equal(resolveGeminiTtsModel("ihrem Bruder"), GEMINI_TTS_LITE_MODEL);
  assert.equal(resolveGeminiTtsModel("Ein langer Text. ".repeat(20)), GEMINI_TTS_MODEL);
  assert.equal(resolveGeminiTtsModel("Hallo", GEMINI_TTS_MODEL), GEMINI_TTS_MODEL);
  assert.equal(resolveGeminiTtsModel("Hallo", "gemini-3.1-flash-tts-preview"), GEMINI_TTS_LITE_MODEL);
  assert.deepEqual(GEMINI_TTS_FALLBACK_MODELS, [GEMINI_TTS_LITE_MODEL]);
  assert.equal(getDeepgramTtsModel("de-DE"), "flux-moritz-de");
  assert.equal(getDeepgramTtsModel("de-DE", "aura-2-julius-de"), "aura-2-julius-de");
  assert.match(getDeepgramTtsEndpoint("flux-moritz-de"), /v2\/speak$/);
  assert.match(getDeepgramTtsEndpoint("aura-2-julius-de"), /v1\/speak$/);
});
