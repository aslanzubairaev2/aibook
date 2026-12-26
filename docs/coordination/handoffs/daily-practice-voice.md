# Handoff: голосовой ввод в персональной практике

- Агент: Codex
- Ветка: `feature/daily-practice-voice`
- База: production `68c9134b7325321ecc740e457d46fd5c37423ecd`
- Статус: ready-for-review

## Что изменено

- Микрофон рядом с полем ответа (44px, тёмно-золотая дизайн-система), поддерживает существующий быстрый выбор и текст. Нажатие явно запускает Web Speech через уже используемый `lib/speech/recognition.ts` с языком de-DE, без передачи ожидаемого ответа. Нажать ещё раз — остановить; сессия ограничена 25 сек. Текст распознавания редактируется; пользователь сам нажимает «Проверить», автоматически ничего не отправляется.
- Неизменённый подтверждённый транскрипт сохраняется как `voice`; отредактированный или введённый руками как `written`; `quick` остаётся отдельной категорией. Подтверждённый voice учитывается как самостоятельный текстовый ответ, **не как оценка произношения**. При подсказке исход остаётся assisted. Ошибки разрешения, сети, тишины, микрофона и отсутствие поддержки не расходуют задание и не записывают ошибку ученика.
- Только дополнительная транзакционная миграция `20261226132000_daily_practice_voice.sql`: расширяет существующий CHECK response_mode, не меняет строки, ключи, RLS/grants, другие ограничения или план. Без миграции voice-ответы будут отклонены БД; применять её перед развертыванием новой версии.

## SQL проверка (read-only после применения)

~~~sql
select conname, pg_get_constraintdef(oid) as definition
from pg_constraint
where conrelid='public.daily_practice_attempts'::regclass
  and conname='daily_practice_attempts_response_mode_check';
select response_mode,count(*) from public.daily_practice_attempts group by response_mode order by response_mode;
select relrowsecurity from pg_class where oid='public.daily_practice_attempts'::regclass;
~~~

Ожидается CHECK с written, quick, voice; старые значения и количество не меняются, voice появится только после подтверждённого голосового ответа. RLS остаётся true.

## Проверки

- 10/10 focused test pass: классификация voice vs edited/written vs quick, ошибки распознавания, корректное расписание самостоятельных ответов.
- Real Edge / actual HomeDashboard component tree, CSS всех шести файлов из layout; mocked SpeechRecognition constructor и API, 1280×900 и 360×800. Проверены: нет автостарта; de-DE без expected-answer hints; permission denied и no-speech не делают POST; low-confidence текст можно исправить (POST written); неизменённый распознанный текст только с подтверждением (POST voice); quick и text остались рабочими; отсутствие overflow во всех проверенных состояниях. Визуально проверены скриншоты listening, recognized и correction. Независимый ASR браузера с реальным голосом и качеством распознавания не проверялся, пользовательская БД не использовалась.
- Full test / tsc / build и миграция на изолированной тестовой PostgreSQL проверяются отдельно. Production migration не применялась.
