# Дизайн и проверка интерфейса AI Book

AI Book использует существующий тёплый тёмный интерфейс с золотым акцентом. Новые экраны и карточки должны выглядеть частью приложения, а не отдельным сайтом. Не добавлять новый UI-фреймворк, собственную палитру или шрифты без согласованного редизайна.

## Источники стилей

- `app/layout.tsx` импортирует реальные стили из `styles/globals.css`, `styles/reader.css`, `styles/panel.css`, `styles/modal.css`, `styles/videos.css`, `styles/assessment.css`. Файл `app/globals.css` — пустая заглушка совместимости; не использовать его для проверки UI.
- `styles/globals.css`: токены фона `--bg-primary`, `--bg-secondary`, `--bg-elevated`, `--bg-card`, текста `--surface`, `--surface-dim`, `--text-primary`, акцент `--accent`, `--accent-bright`, границы `--border` / `--border-strong`, состояния `--green`, `--red`, радиусы `--radius-sm/md/lg/xl`, шрифты `--font-ui` / `--font-reading`.
- Домашний экран: `screen home-screen`, `today-plan`, `today-plan-row`, `today-plan-icon`, `today-plan-text`, `today-plan-name`, `today-plan-note`; см. `components/home/TodayPlan.tsx` и `HomeDashboard.tsx`.
- Вопросы и ответы: `asm-input`, `asm-option`, `asm-btn`, `asm-btn-primary`, `asm-feedback`, `asm-progress`; фактические определения находятся в `styles/assessment.css`.
- Настройки: `settings-list`, `setting-row`, `setting-row-main`, `setting-row-label`, `setting-row-value`, `voice-sample-btn` в `styles/globals.css`.
- Для иконок использовать имеющийся Lucide, не эмодзи; у декоративных иконок `aria-hidden`, у безтекстовых кнопок осмысленный `aria-label`. Добавлять scoped CSS только там, где общие классы не решают задачу.

## Обязательная проверка перед main

1. Убедиться, что классы реально определены и загружены через `app/layout.tsx`. Не использовать нативные серые кнопки, поля или неподдерживаемые utility-классы.
2. Открыть изменённый интерфейс в реальном браузере с тестовыми данными. Снять скриншоты полного окружения на desktop (например 1280×900) и mobile (360×800); проверить основной сценарий, пустое состояние, загрузку, ошибку и обратную связь. На телефоне интерактивная область не меньше 44px.
3. Проверить computed styles ключевых элементов (background, color, border, radius, font, min-height), отсутствие горизонтального переполнения, читаемость, видимый клавиатурный фокус, semantic labels и работу клавиатуры. Сравнить новую карточку с соседними существующими. Не ограничиваться TS-тестом или HTTP 200.
4. Проверить `npm test`, `npx tsc --noEmit`, сборку и требуемые для изменений проверки; указать, если конкретная проверка блокируется. Не использовать реальные учебные записи для тестов, не менять пользовательскую базу.
5. Зафиксировать результаты и ограничения в handoff. Не отправлять в main не проверенный в браузере UI.
