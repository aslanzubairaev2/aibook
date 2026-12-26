# Handoff: Персональная практика после урока
- Автор: Codex
- Ветка: `feature/daily-personal-practice`
- Статус: ready-for-review (требуется совместная проверка)
## Изменения
- На главной странице: «Что повторить сегодня» максимум 4 темы × 2 коротких задания, без раскрытия правильного ответа до проверки или запроса подсказки. В старой очереди ничего не удалено, её можно раскрыть.
- `submit_daily_lesson` (MCP): client_key, lesson_day, time_zone, observations[] — только enum focus и числа independent_errors, independent_correct, assisted, corrections, technical. Повторный ключ идемпотентен; не записывать тесты агента, не хранить стенограммы. `get_daily_practice` возвращает темы, каталог и состояние.
- Новые варианты по фиксированному проверенному каталогу A1; краткие пропуски/сочетания проверяются сервером без LLM, смазанные окончания не приравниваются к правильным. Помощь не считается самостоятельным успехом. Расписание: завтра, после устойчивых самостоятельных ответов через 3/7/14 дней. Новый урок с ошибками возвращает тему сразу.
- Учёт ранее наблюдавшихся ошибок в поддерживаемых грамматических, местоименных, глагольных и предлоговых тренажёрах из training_events; тестовые/технические/исправленные события исключаются. Это MVP ограниченного грамматического каталога, не общий автогенератор для любого слова и не оценка произношения. FSRS и прочие тренажёры сохранены.
- SQL 20261226131000_daily_personal_practice: две пользовательские таблицы, RLS включён, только серверные операции. Никаких production-записей или деплоя.
## Проверки
- unit: план, лимиты, исключение тестовых данных, повторения и каталог.
- полный lint/build/typecheck и MCP registry: см. интеграционную проверку корневого агента; Windows node_modules базовой рабочей копии не содержит ts-fsrs. Не выдавать непроверенное за пройденное.
## Preview
Не создан. Миграция должна быть применена только после отдельного решения пользователя.


## Follow-up verification
- Optional quick choice for possessives, case government, reflexives, personal pronouns, prepositions and sein-past; checked distractors use fixed pronoun or inflection sets; other groups retain written practice. The server validates choices and stores response_mode separately. Recognition can never advance the independent-production schedule. No answer index in plan.
- Evidence priority decays over 30 days; newer same-day lesson/error after completing a focus resets the next-day review. A new focus can fill a not-yet-attempted group immediately. Four groups/eight tasks/day remain the hard cap; completed or started groups are stable and cannot be displaced. Refresh after feedback or reload to fetch newer lessons. If already at cap, the remaining task comes tomorrow.
- Teacher observations select a focus from the checked catalogue, not arbitrary generated exercises or exact drill IDs. Variants rotate by date. This is a bounded initial integration, not all modules or a full learner-model or speech assessment.
- Focused tests: 7/7 passed, including recognition accounting and late evidence reset. No live database migration applied.