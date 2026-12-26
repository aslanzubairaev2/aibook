# Handoff: TTS и надежность интеграций

- Агент: Codex
- Ветка: `chore/tts-reliability`
- Статус: ready-for-review

## Сделано
- Автоматический выбор Gemini Flash-Lite для короткого текста и Flash для длинного; явный выбор модели сохраняется. Preview 3.1 исключена из fallback, сохранена только историческая идентичность кеша; старый выбор 3.1 автоматически заменяется. Assessment сохраняет основной Flash.
- Deepgram German Flux Moritz (`/v2/speak`) и Aura Julius (`/v1/speak`) доступны отдельным выбором, Cartesia Sonic 3.6. Старые записи не удаляются, ключ кеша различает модели. ElevenLabs оставлен недорогой default, новые доступны через каталог; Inworld TTS-2 уже актуален.
- Новая миграция `20261226130000_sync_tts_models.sql`, не применена; JSONB колонка пользовательских настроек.
- Панель настроек и защищенный API owner-only: конфигурация, SHA, MCP, модели; Azure проверка токена и Gemini список моделей с таймаутом 6с, остальные честно не проверены, ошибки очищены от исходного ответа. Нет платных тестов и ключей в ответе, квоты неизвестны. Тест авторизации не запускает provider callback у гостя.
- Исправлено описание FSRS в MCP/документации.

## Проверки
- `npm test` 631/631 passed, `npx tsc --noEmit` passed после обновления проверки. Ранее build passed (до финального расширения панели), повтор на объединенном commit нужен.
- `npm run lint` failed: 74 errors/35 warnings в существующем коде, включая прежние SettingsView effects; новых ошибок в добавленных файлах не выявлено этой проверкой (до второго commit).
- Реальные платные вызовы не делались. Preview URL не создавался. Проверить UI и качество озвучки отдельно. Документация: Google deprecations, Deepgram Flux batch and voice catalog, Cartesia Sonic 3.6; версия 3.1 earliest retirement 30 января 2027.

### Follow-up
- Gemini Settings now has a localized, explicit Auto option first, including if catalogue request fails; legacy 3.1 selection displays Auto and uses the same resolved model for server/browser cache keys. Explicit saved models remain visible even if the provider catalogue omits them. Assessment multi-speaker Flash remains untouched.
- Deepgram official batch v2 [API reference](https://developers.deepgram.com/reference/speak/v-2/audio/generate) and [migration guide](https://developers.deepgram.com/docs/migrating-from-azure-to-deepgram) confirm the existing binary raw PCM request: linear16, sample_rate=24000, container=none; no callback. German Moritz model is [documented](https://developers.deepgram.com/docs/flux-tts/voices).
- ElevenLabs dynamic catalogue includes eligible account models, including [v4/v4 Turbo](https://elevenlabs.io/docs/overview/models), without hardcoding availability. Flash v2.5 stays default because provider documents its 50% lower API character price.
- Speechify [host retirement Jan 19](https://docs.speechify.ai/build/changelog/2026/10/17): use api.speechify.ai, same keys and response format. Retired simba-multilingual moves to Simba 3.5 (already billed as 3.5 since Nov 21); retain cheaper Simba 3.0 for German and its five other supported languages, since [3.5 costs more](https://docs.speechify.ai/build/changelog/2026/11/9).
