# Relay Chat — техническое задание

> Версия ТЗ: 1.0 · Статус: проект требований · Язык: русский
>
> Исходный репозиторий: https://github.com/undef1ned7/chat

## 1. Общие сведения

Relay Chat — самостоятельный full-stack веб-мессенджер для личной и групповой переписки в реальном времени. Цель — создать портфолио-проект уровня Middle / Middle+, демонстрирующий архитектуру, безопасность, работу с асинхронными данными, тестирование и эксплуатацию приложения.

| Параметр | Значение |
|---|---|
| Название | Relay Chat |
| Предлагаемое имя репозитория | `relay-chat` |
| Платформы | Desktop, Tablet, Mobile Web |
| Язык разработки | TypeScript |
| Frontend | Feature-Sliced Design (FSD) |
| Backend | Modular Monolith |
| Интерфейс | Русский и английский |
| Документация | Английский |
| Лицензия | MIT при наличии прав на весь публикуемый код |

Сохранить историю существующего репозитория. Разработка ведётся в отдельных feature-ветках. Запрещено использовать исходный код, секреты, данные и закрытые материалы NurCRM и иных коммерческих проектов.

### 1.1. Исходное состояние

Прототип реализует общий чат через Native WebSocket, ввод имени и рассылку сообщений активным соединениям. Основные файлы: `backend/index.ts`, `backend/types.d.ts`, `frontend/src/App.tsx`, `frontend/src/types.d.ts`, `frontend/src/App.css`.

Необходимо устранить создание сервером ненужного соединения с самим собой, отсутствие обработки ошибок JSON, runtime-валидации, авторизации, персистентности, проверки `readyState`, разделения UI и бизнес-логики, переподключения и документации. Прототип ранее изучен статически; сборка и тесты не запускались.

## 2. Технологический стек

| Область | Технологии |
|---|---|
| Frontend | React, TypeScript, Vite, React Router |
| UI | Tailwind CSS, shadcn/ui, Lucide |
| Состояние | TanStack Query, Zustand |
| Формы и контракты | React Hook Form, Zod |
| Real-time | Socket.IO Client / Server |
| Длинные списки | TanStack Virtual |
| Локализация | i18next |
| Backend | Node.js LTS, NestJS |
| Хранение | PostgreSQL, Prisma |
| Presence и масштабирование | Redis, Redis Pub/Sub (расширенный этап) |
| Авторизация | JWT Access Token, непрозрачный Refresh Token, Argon2id |
| Файлы | S3-совместимое хранилище / MinIO |
| Документация API | OpenAPI / Swagger |
| Логи | Pino |
| Тесты | Vitest, React Testing Library, MSW, Jest, Supertest, Playwright |
| Инфраструктура | Docker, Docker Compose, Nginx, Mailpit (dev) |
| CI/CD | GitHub Actions |
| Инструменты | pnpm Workspaces, ESLint, Prettier, Husky, Commitlint |

Версии зависимостей выбрать и зафиксировать после проверки совместимости. Redis и объектное хранилище подключаются по мере необходимости. Не вводить микросервисы без обоснования.

## 3. Роли и права

| Действие | Guest | User | Group Admin | Group Owner |
|---|---|---|---|---|
| Регистрация и вход | Да | — | — | — |
| Поиск пользователей, личная переписка, создание групп | Нет | Да | Да | Да |
| Чтение и отправка в своей группе | Нет | Да | Да | Да |
| Редактирование / удаление своих сообщений | Нет | Да | Да | Да |
| Управление участниками, редактирование группы | Нет | Нет | Да | Да |
| Модерация чужих сообщений в своей группе | Нет | Нет | Да | Да |
| Назначение администраторов, передача владения, удаление группы | Нет | Нет | Нет | Да |

Роли Admin и Owner действуют только в конкретной группе. Администратор не может изменять права владельца. Любой доступ к переписке проверяется на сервере независимо от интерфейса.

## 4. Дизайн и UX

Современный минималистичный интерфейс с собственной визуальной идентичностью; ориентиры — Telegram, Slack, Discord, Linear.

### 4.1. Дизайн-система

| Токен | Значение |
|---|---|
| Primary | `#6366F1` |
| Primary hover | `#4F46E5` |
| Accent | `#818CF8` |
| Success | `#22C55E` |
| Danger | `#EF4444` |
| Warning | `#F59E0B` |
| Dark | `#111827` |
| Light | `#F8FAFC` |

Шрифт Inter; базовый текст 14–16 px, подписи 12 px; шаг отступов 4 px; радиусы 6/8/12/16 px; анимации 150–250 мс. Цвета и размеры вынести в CSS Variables / design tokens. Темы Light, Dark, System. Цель доступности — WCAG 2.2 AA. Учитывать клавиатуру, focus states, контраст, reduced motion, управление фокусом и семантический HTML.

### 4.2. Основной экран

```text
┌──────────┬──────────────────┬─────────────────────────────┬─────────────────┐
│ Навигация│ Список чатов     │ Заголовок диалога           │ Детали чата     │
│          │ Поиск            ├─────────────────────────────┤ Участники       │
│ Чаты     │ Диалоги          │ История сообщений           │ Вложения        │
│ Контакты │ Unread / Pin     │                             │ Настройки       │
│ Настройки│                  ├─────────────────────────────┤                 │
│ Профиль  │                  │ Typing / Message Composer   │                 │
└──────────┴──────────────────┴─────────────────────────────┴─────────────────┘
```

Правая панель сворачивается. Desktop ≥1280 px — четыре области; Tablet 768–1279 px — две основные области; Mobile 360–767 px — один активный экран с переходом между списком и диалогом. Не допускать горизонтального скролла всей страницы.

Для всех экранов предусмотреть Loading, Empty, Error, Offline и Success states, skeleton при загрузке, понятные сообщения об ошибках, подтверждение разрушительных операций, видимые статусы отправки и повтор действия.

## 5. Маршруты и страницы

| Маршрут | Назначение | Доступ |
|---|---|---|
| `/` | Landing: описание, преимущества, GitHub, вход и demo | Все |
| `/auth/login` | Email, пароль, Remember me, видимость пароля | Guest |
| `/auth/register` | Регистрация | Guest |
| `/auth/forgot-password` | Запрос восстановления | Guest |
| `/auth/reset-password` | Новый пароль | Guest |
| `/app` | Список диалогов | User |
| `/app/chats/:chatId` | Переписка | Участник |
| `/app/contacts` | Контакты и поиск | User |
| `/app/settings` | Настройки | User |
| `/app/settings/profile` | Профиль | User |
| `/app/settings/security` | Сессии и пароль | User |
| `/app/settings/appearance` | Тема и язык | User |
| `/app/settings/privacy` | Конфиденциальность | User |
| `*` | 404 | Все |

Формы блокируют повторную отправку, показывают загрузку и ошибки сервера. После успешного входа — переход в приложение; неавторизованный доступ к закрытому маршруту — переход на login.

## 6. Функциональные требования

Приоритеты: P0 — MVP; P1 — основной релиз v1.0; P2 — расширение v1.1; P3 — вне текущего объёма.

### FR-01. Регистрация и авторизация (P0)

Регистрация по email, username, display name и паролю; подтверждение email; вход по email и паролю; Access Token и Refresh Token; обновление токена; выход из текущей сессии и со всех устройств; восстановление пароля; просмотр и отзыв сессий; защищённые маршруты.

| Поле | Ограничение |
|---|---|
| Display name | 2–50 символов |
| Username | 3–24 латинских букв, цифр и подчёркиваний; уникальный без учёта регистра |
| Email | Корректный, уникальный без учёта регистра, максимум 254 символа |
| Password | 12–128 символов, поддержка пробелов, Unicode, вставки из менеджера паролей |
| Confirm password | Совпадает с паролем |
| Terms | Подтверждение ознакомления с условиями |

Проверять распространённые и скомпрометированные пароли. Токены подтверждения и восстановления одноразовые, с ограниченным сроком жизни, хранятся в виде хеша. Ответ восстановления не должен раскрывать существование аккаунта.

**Приёмка:** корректная регистрация создаёт аккаунт; дубликаты отклоняются; неверный пароль не даёт доступа; 401 при отсутствии авторизации; истёкший Access Token обновляется; выход отзывает сессию и отключает сокет; отозванный Refresh Token не принимается.

### FR-02. Профиль (P0)

Редактирование имени, username, bio (до 200 символов), аватара (JPG/PNG/WebP до 5 МБ), языка, темы и настроек статуса. Удаление аватара; fallback с инициалами. Email не раскрывается другим пользователям.

**Приёмка:** изменения сохраняются после перезагрузки; недопустимые поля и файлы отклоняются; публичный DTO не содержит email и служебных полей.

### FR-03. Поиск, контакты и блокировки (P0/P1)

Поиск по имени и username без учёта регистра; минимум 2 символа, debounce 300 мс, 20 результатов на страницу, cursor pagination. Отменять устаревшие запросы. Начало диалога из профиля, добавление и удаление контактов, блокировка и разблокировка (P1).

Блокировка запрещает новые личные сообщения в обоих направлениях; старая история автоматически не удаляется.

### FR-04. Личные чаты (P0)

Один диалог на пару пользователей, включая конкурентные запросы. Повторное создание возвращает существующий диалог. История, отправка, информация о собеседнике. Закрепление, архивирование и mute (P1) индивидуальны и не меняют настройки второго участника.

### FR-05. Групповые чаты (P1)

Создание, редактирование, аватар, список участников, добавление и удаление, выход, роли, передача владения, приглашение по username или защищённой ссылке.

Название 3–60 символов, описание до 500, аватар до 5 МБ, максимум 200 участников; группы приватные. Владелец перед выходом передаёт владение или удаляет группу. По умолчанию новые участники видят историю только с момента вступления. При повторном вступлении учитывать политику видимости и историю членства.

### FR-06. Отправка сообщений (P0/P1)

Типы TEXT (P0), IMAGE и FILE (P1), SYSTEM (P1), AUDIO (P2). Каждое сообщение имеет server ID, chat ID, sender ID, clientMessageId, sequence, type, content, timestamp и метаданные. Текст до 4000 символов, Unicode, многострочный ввод. Enter — отправка, Shift+Enter — новая строка. Не отправлять пустой текст без вложений. Время отображать в локальном часовом поясе. Sender ID определяется сервером.

Повтор с тем же clientMessageId не создаёт дубликат. Сначала транзакция PostgreSQL, затем ACK и рассылка. Запрещена отправка в чужой чат.

### FR-07. Статусы сообщений (P0/P1)

| Статус | Значение |
|---|---|
| pending | Локальная отправка началась |
| sent | Сервер подтвердил сохранение |
| delivered | Устройство получателя подтвердило получение |
| read | Получатель подтвердил прочтение |
| failed | Ошибка; доступен Retry |

Pending/sent/failed — MVP. Delivered/read — v1.0. Статусы основываются на подтверждениях, а не на наличии соединения. Для групп хранить прогресс каждого участника и агрегировать его для UI.

### FR-08. Optimistic UI и идемпотентность (P0)

1. Клиент генерирует UUID `clientMessageId`.
2. Добавляет временное сообщение в кеш со статусом pending.
3. Отправляет событие на сервер.
4. Сервер валидирует данные и права, сохраняет сообщение транзакционно.
5. Сервер возвращает ACK с постоянным ID и sequence.
6. Клиент согласует ACK и `message:new` с временной записью независимо от порядка получения.
7. При ошибке отображает failed и Retry с тем же clientMessageId.

**Приёмка:** потерянный ACK, повторная отправка и обратный порядок событий не приводят к дублированию. При сбое БД сообщение не получает статус sent.

### FR-09. История и пагинация (P0)

Последние 50 сообщений при открытии, cursor-based пагинация вверх. Сохранять позицию скролла при подгрузке, разделители дат, разделитель непрочитанного, кнопку перехода вниз, skeleton. Для больших списков применять виртуализацию с поддержкой динамической высоты. Сортировка по серверному sequence.

### FR-10. Редактирование (P1)

Только автор может редактировать своё неудалённое сообщение. Сохранить исходный createdAt, выставить editedAt, показать Edited, синхронизировать другие устройства и участников.

### FR-11. Удаление (P1)

Delete for me — скрытие для конкретного пользователя. Delete for everyone — скрытие содержимого для всех; доступно автору и администраторам своей группы для модерации. Корректно обновлять историю, поиск, цитаты, уведомления, кеш и доступ к вложениям.

### FR-12. Ответы (P1)

Хранить `replyToId`; отображать цитату и переход к оригиналу при наличии доступа. Для недоступного или удалённого оригинала — Message unavailable. Запретить ссылаться на чужой диалог.

### FR-13. Реакции (P2)

Базовый набор 👍 ❤️ 😂 🔥 😮 😢 🎉. Одна активная реакция пользователя на сообщение; добавление, замена, удаление. Счётчики синхронизируются real-time.

### FR-14. Вложения (P1/P2)

| Тип | Форматы | Лимит |
|---|---|---:|
| Изображения | JPG, PNG, WebP, GIF | 10 МБ |
| Документы | PDF, TXT, DOCX, XLSX | 25 МБ |
| Аудио (P2) | MP3, OGG, WAV | 25 МБ |

Максимум 5 вложений в сообщении. Кнопка, drag & drop, вставка изображения из буфера; preview, прогресс, отмена, повтор и ошибки. Загрузка HTTP, через Socket.IO передаются только IDs готовых файлов. Приватный bucket, авторизованный download или краткосрочная подписанная ссылка. Проверять владельца временного файла и членство в чате; удалять неиспользованные временные объекты через 24 часа. Проверять реальные сигнатуры, MIME, размер, блокировать исполняемые файлы и активный HTML/SVG; для публичного сервиса — антивирусная проверка.

### FR-15. Presence (P1)

Online — хотя бы одно активное соединение, Offline — ни одного, Last Seen — последнее время активности, DND — пользовательская настройка уведомлений. Heartbeat, учёт всех устройств и вкладок. Соблюдать настройки приватности. Отключение одной вкладки не означает Offline.

### FR-16. Typing Indicator (P1)

Показывать индикатор другим участникам, ограничить частоту событий. Скрывать после 3 секунд бездействия, отправки или выхода. Не хранить typing в PostgreSQL.

### FR-17. Непрочитанные сообщения (P1)

Счётчик на чат и общий счётчик. Синхронизировать read cursor между устройствами. Не отмечать автоматически прочитанными сообщения в фоновой вкладке. Считать только доступные пользователю сообщения с учётом его собственных отправок и скрытий.

### FR-18. Поиск сообщений (P1)

Поиск внутри чата, фильтр по отправителю и дате, пагинация, фрагмент текста и переход к оригиналу. PostgreSQL FTS с конфигурацией для RU/EN. Исключать недоступные и скрытые сообщения.

### FR-19. Уведомления (P1/P2)

Внутренние, звуковые и браузерные уведомления с разрешения пользователя. Mute чата, глобальное отключение, скрытие текста. Web Push для закрытого приложения (P2) — Service Worker и управление подписками.

### FR-20. Настройки (P0/P1)

Profile, Appearance (Light/Dark/System), Language (RU/EN), Notifications, Security, Privacy, Account (выход, удаление аккаунта). Конфиденциальность и уведомления хранить серверно, внешний вид допускается кешировать локально. Удаление аккаунта отзывает все сессии; политику удаления персональных данных, сохранения истории для собеседников и сроки хранения задокументировать до релиза.

## 7. Архитектура системы

```mermaid
flowchart TD
  W[React / TypeScript / FSD] -->|HTTPS / WSS| N[Nginx]
  N --> R[REST Controllers]
  N --> S[Socket.IO Gateway]
  R --> B[NestJS Application Services]
  S --> B
  B --> P[(PostgreSQL)]
  B --> D[(Redis)]
  B --> O[(S3 / MinIO)]
```

REST используется для чтения данных и управления ресурсами; Socket.IO — для событий, real-time мутаций и подтверждений. Бизнес-сервисы общие для обоих транспортов. Modular Monolith, без обязательных микросервисов.

### 7.1. Монорепозиторий

```text
relay-chat/
├── apps/
│   ├── web/
│   └── api/
├── packages/
│   ├── contracts/
│   ├── eslint-config/
│   └── tsconfig/
├── infrastructure/
│   ├── nginx/
│   └── docker/
├── docs/
│   ├── architecture.md
│   ├── api.md
│   ├── websocket.md
│   ├── database.md
│   ├── security.md
│   └── adr/
├── .github/workflows/
├── .husky/
├── .env.example
├── .gitignore
├── docker-compose.yml
├── pnpm-workspace.yaml
├── pnpm-lock.yaml
├── package.json
├── README.md
├── AGENTS.md
├── CONTRIBUTING.md
├── CHANGELOG.md
└── LICENSE
```

`packages/contracts` содержит общие DTO, типы событий и runtime-схемы; не содержит бизнес-логики, Prisma, React или NestJS.

## 8. Frontend

### 8.1. FSD

```text
apps/web/src/
├── app/
│   ├── providers/ (query, theme, socket)
│   ├── router/ (routes, protected-route)
│   ├── styles/
│   └── app.tsx
├── pages/
│   ├── landing/ login/ register/
│   ├── messenger/ contacts/ settings/ not-found/
├── widgets/
│   ├── app-sidebar/ chat-sidebar/ chat-header/
│   ├── message-list/ message-composer/ chat-details/
├── features/
│   ├── auth/ send-message/ edit-message/ delete-message/
│   ├── reply-message/ react-message/ upload-attachment/
│   ├── create-direct-chat/ create-group/ manage-members/
│   ├── search-users/ search-messages/ update-profile/ change-theme/
├── entities/
│   ├── user/ chat/ message/ attachment/ session/
└── shared/
    ├── api/ (http-client, query-client, socket-client)
    ├── config/ ui/ lib/ hooks/ locales/ assets/ types/
```

Слои: app → pages → widgets → features → entities → shared. Импорты направлены вниз; независимые slices одного слоя не импортируют друг друга без явно обоснованного исключения. Public API через `index.ts`; сегменты `ui`, `model`, `api`, `lib`, `config` создавать только по необходимости. Не создавать пустые абстракции.

### 8.2. Управление состоянием

| Данные | Инструмент |
|---|---|
| Чаты, сообщения, профиль, поиск | TanStack Query |
| Активный диалог | React Router |
| Панели, модальные окна, тема, сокет-статус, черновики | Zustand / локальное состояние |
| Формы | React Hook Form |
| Локальный UI | useState / useReducer |

Не дублировать серверный кеш в Zustand. При выходе очищать приватный кеш, черновики и отключать сокет.

### 8.3. HTTP-клиент

Единый base URL, Access Token, нормализация ошибок, отмена запросов, single-flight refresh при конкурентных 401, один контролируемый повтор исходного запроса. При невозможности обновления — завершение сессии. Не повторять бесконечно запросы, которые получили 401. Координировать refresh между вкладками, чтобы легитимная конкуренция не воспринималась как кража токена.

### 8.4. Socket.IO-клиент

Одно логическое соединение на авторизованную вкладку, централизованные обработчики и cleanup. Не создавать соединения в каждом компоненте. Состояния:

```ts
type ConnectionStatus = 'idle' | 'connecting' | 'connected' |
  'reconnecting' | 'disconnected' | 'error';
```

Отображать состояние связи; восстановить авторизацию и подписки после reconnect; обновить историю, список чатов и непрочитанные, исключить дубли. Сохранять черновик при временном отключении сети.

## 9. Backend

```text
apps/api/
├── src/
│   ├── modules/
│   │   ├── auth/ (dto, guards, strategies, controller, service, module)
│   │   ├── users/ sessions/ contacts/ chats/ messages/
│   │   ├── reactions/ attachments/ presence/ notifications/
│   │   ├── realtime/ (gateway, ws-auth.guard, socket-session.service)
│   │   └── health/
│   ├── common/ (decorators, filters, guards, interceptors, pipes, exceptions)
│   ├── infrastructure/ (database, redis, storage, mail)
│   ├── config/
│   ├── app.module.ts
│   └── main.ts
├── prisma/ (schema.prisma, migrations, seed.ts)
├── test/
├── Dockerfile
└── package.json
```

| Слой | Назначение |
|---|---|
| Controller | HTTP, валидация входа, ответы |
| Gateway | Socket.IO, события, ACK |
| Service | Бизнес-логика и транзакции |
| Data Access | Prisma и запросы; Repository только при реальной необходимости |
| Contracts / DTO | Типизация и runtime-валидация |
| Guard | Аутентификация, авторизация |
| Filter / Interceptor | Ошибки, логи и наблюдаемость |

Модули отвечают за соответствующие домены: Auth — токены и восстановление; Users — профиль и поиск; Sessions — отзыв; Contacts — контакты и блокировки; Chats — членство и роли; Messages — история и мутации; Reactions — реакции; Attachments — файлы; Presence — активность; Notifications — уведомления; Realtime — соединения; Database/Redis/Storage/Mail — инфраструктура; Health — готовность.

## 10. База данных

PostgreSQL — источник истины. UUID для идентификаторов, TIMESTAMPTZ для времени, BIGINT для sequence. В API значения BIGINT сериализовать строками. Все таблицы имеют первичные ключи (для таблиц связей допустимы составные ключи), внешние ключи и обоснованные правила удаления.

```mermaid
erDiagram
  USERS ||--o{ SESSIONS : owns
  USERS ||--o{ CHAT_MEMBERS : participates
  CHATS ||--o{ CHAT_MEMBERS : contains
  CHATS ||--o{ MESSAGES : contains
  USERS ||--o{ MESSAGES : sends
  MESSAGES ||--o{ ATTACHMENTS : has
  MESSAGES ||--o{ REACTIONS : has
  USERS ||--o{ REACTIONS : adds
```

### 10.1. `users`

| Поле | Тип / ограничение |
|---|---|
| id | UUID PK |
| email | VARCHAR(254), UNIQUE, NOT NULL |
| username | VARCHAR(24), UNIQUE, NOT NULL |
| display_name | VARCHAR(50), NOT NULL |
| password_hash | TEXT, NOT NULL |
| avatar_key | TEXT, NULL |
| bio | VARCHAR(200), NULL |
| email_verified_at | TIMESTAMPTZ, NULL |
| last_seen_at | TIMESTAMPTZ, NULL |
| created_at, updated_at | TIMESTAMPTZ, NOT NULL |
| deleted_at | TIMESTAMPTZ, NULL |

Уникальность email и username без учёта регистра на уровне БД.

### 10.2. `sessions`

| Поле | Тип / ограничение |
|---|---|
| id | UUID PK |
| user_id | UUID FK → users |
| refresh_token_hash | TEXT, NOT NULL |
| token_family_id | UUID, NOT NULL |
| user_agent | TEXT, NULL |
| ip_address | INET, NULL |
| expires_at, created_at | TIMESTAMPTZ, NOT NULL |
| last_used_at, revoked_at | TIMESTAMPTZ, NULL |

Хранить только хеш refresh token, предусмотреть ротацию и обнаружение повторного использования отозванного токена.

### 10.3. `chats`

| Поле | Тип / ограничение |
|---|---|
| id | UUID PK |
| type | ENUM DIRECT / GROUP |
| direct_key | TEXT UNIQUE, NULL для групп |
| title | VARCHAR(60), NULL для DIRECT |
| description | VARCHAR(500), NULL |
| avatar_key | TEXT, NULL |
| owner_id | UUID FK, NULL для DIRECT |
| last_message_id | UUID, NULL |
| last_message_seq | BIGINT DEFAULT 0 |
| created_at, updated_at | TIMESTAMPTZ, NOT NULL |
| deleted_at | TIMESTAMPTZ, NULL |

`direct_key` — стабильная комбинация отсортированных ID двух пользователей. Уникальное ограничение предотвращает дубли при конкурентном создании.

### 10.4. `chat_members`

| Поле | Тип / ограничение |
|---|---|
| id | UUID PK |
| chat_id, user_id | UUID FK |
| role | ENUM OWNER / ADMIN / MEMBER |
| joined_at, created_at | TIMESTAMPTZ |
| left_at | TIMESTAMPTZ, NULL |
| visible_from_seq | BIGINT |
| last_read_seq, last_delivered_seq | BIGINT |
| is_pinned, is_archived | BOOLEAN |
| muted_until | TIMESTAMPTZ, NULL |

Уникальность `(chat_id, user_id)` для текущего членства. При необходимости хранить историю периодов членства отдельно. Read/delivered cursors изменяются монотонно и не могут выходить за границы доступной истории.

### 10.5. `messages`

| Поле | Тип / ограничение |
|---|---|
| id | UUID PK |
| chat_id, sender_id | UUID FK |
| client_message_id | UUID |
| sequence | BIGINT |
| type | ENUM TEXT / IMAGE / FILE / AUDIO / SYSTEM |
| content | TEXT, NULL |
| reply_to_id | UUID FK, NULL |
| created_at, updated_at | TIMESTAMPTZ |
| edited_at, deleted_at | TIMESTAMPTZ, NULL |
| deleted_by | UUID FK, NULL |

```sql
UNIQUE (chat_id, sequence)
UNIQUE (chat_id, sender_id, client_message_id)
```

Sequence назначает сервер монотонно внутри чата. Счётчик обновляется атомарно в одной транзакции с созданием сообщения; корректно обработать конкурентные повторы одного clientMessageId и откат транзакции. ACK только после commit.

### 10.6. `attachments`

| Поле | Тип / ограничение |
|---|---|
| id | UUID PK |
| message_id | UUID FK, NULL до привязки |
| uploaded_by | UUID FK |
| storage_key, original_name | TEXT |
| mime_type | VARCHAR(100) |
| size | BIGINT |
| width, height | INTEGER, NULL |
| status | ENUM PENDING / READY / REJECTED |
| created_at | TIMESTAMPTZ |

### 10.7. Дополнительные таблицы

| Таблица | Поля |
|---|---|
| reactions | id, message_id, user_id, emoji |
| contacts | user_id, contact_id, created_at |
| blocked_users | blocker_id, blocked_id, created_at |
| message_visibility | user_id, message_id, hidden_at |
| pinned_messages | chat_id, message_id, pinned_by |
| user_settings | user_id, theme, language, privacy |
| notifications | user_id, type, payload, read_at |
| email_verification_tokens | user_id, token_hash, expires_at |
| password_reset_tokens | user_id, token_hash, expires_at |
| group_invites | chat_id, token_hash, expires_at, created_by |

Уникальные пары для реакций `(message_id,user_id)`, контактов, блокировок и скрытых сообщений. Не допускать ссылок на ресурсы чужого чата.

### 10.8. Индексы

```sql
-- Уникальный индекс (chat_id, sequence) также пригоден для обратной сортировки.
CREATE INDEX idx_messages_sender ON messages (sender_id);
CREATE INDEX idx_members_user ON chat_members (user_id, chat_id);
CREATE INDEX idx_sessions_user ON sessions (user_id, expires_at);
CREATE INDEX idx_chats_updated ON chats (updated_at DESC);
CREATE INDEX idx_attachments_message ON attachments (message_id);
```

Дополнительные индексы определять по EXPLAIN ANALYZE; исключить дубли индексов UNIQUE. Добавить FTS-индекс при реализации поиска.

## 11. REST API

Префикс `/api/v1`. OpenAPI `/api/docs` в development; в production явно определить политику доступа. Все закрытые endpoints требуют авторизации; действия над чатом проверяют членство и роль. Все параметры и тела запросов валидируются.

### 11.1. Authentication

| Метод | Endpoint | Назначение |
|---|---|---|
| POST | `/auth/register` | Регистрация |
| POST | `/auth/login` | Вход |
| POST | `/auth/refresh` | Обновление токена |
| POST | `/auth/logout` | Выход |
| POST | `/auth/logout-all` | Выход со всех устройств |
| POST | `/auth/verify-email` | Подтверждение email |
| POST | `/auth/resend-verification` | Повтор письма |
| POST | `/auth/forgot-password` | Восстановление |
| POST | `/auth/reset-password` | Новый пароль |
| PATCH | `/auth/password` | Смена пароля |

Пример регистрации:

```json
{
  "email": "user@example.com",
  "username": "bayel",
  "displayName": "Bayel",
  "password": "example-long-password"
}
```

Успешный ответ 201:

```json
{
  "data": {
    "id": "019abc12-1234-7000-8000-123456789abc",
    "username": "bayel",
    "displayName": "Bayel",
    "emailVerified": false
  }
}
```

### 11.2. Users, Sessions, Contacts

| Метод | Endpoint | Назначение |
|---|---|---|
| GET | `/users/me` | Текущий пользователь |
| PATCH | `/users/me` | Обновление профиля |
| DELETE | `/users/me` | Удаление аккаунта |
| GET | `/users/search` | Поиск |
| GET | `/users/:userId` | Публичный профиль |
| POST | `/users/me/avatar` | Загрузка аватара |
| DELETE | `/users/me/avatar` | Удаление аватара |
| GET | `/sessions` | Активные сессии |
| DELETE | `/sessions/:sessionId` | Отзыв сессии |
| GET | `/contacts` | Контакты |
| POST | `/contacts/:userId` | Добавление |
| DELETE | `/contacts/:userId` | Удаление |
| GET | `/blocked-users` | Список блокировок |
| POST | `/blocked-users/:userId` | Блокировка |
| DELETE | `/blocked-users/:userId` | Разблокировка |

### 11.3. Chats

| Метод | Endpoint | Назначение |
|---|---|---|
| GET | `/chats` | Список диалогов |
| POST | `/chats/direct` | Создание личного чата |
| POST | `/chats/group` | Создание группы |
| GET | `/chats/:chatId` | Детали |
| PATCH | `/chats/:chatId` | Редактирование группы |
| DELETE | `/chats/:chatId` | Удаление группы |
| PATCH | `/chats/:chatId/preferences` | Pin, Archive, Mute |
| POST | `/chats/:chatId/leave` | Выход |
| GET | `/chats/:chatId/members` | Участники |
| POST | `/chats/:chatId/members` | Добавление |
| DELETE | `/chats/:chatId/members/:userId` | Удаление |
| PATCH | `/chats/:chatId/members/:userId` | Роль |
| POST | `/chats/:chatId/transfer-ownership` | Передача владения |

Пример создания группы:

```json
{
  "title": "Frontend Team",
  "description": "Team discussions",
  "memberIds": ["019abc12-1234-7000-8000-123456789abc"]
}
```

### 11.4. Messages

| Метод | Endpoint | Назначение |
|---|---|---|
| GET | `/chats/:chatId/messages` | История |
| POST | `/chats/:chatId/messages` | HTTP-отправка |
| GET | `/chats/:chatId/messages/search` | Поиск |
| GET | `/chats/:chatId/messages/sync` | Синхронизация |
| GET | `/chats/:chatId/messages/:messageId` | Одно сообщение |
| PATCH | `/chats/:chatId/messages/:messageId` | Редактирование |
| DELETE | `/chats/:chatId/messages/:messageId` | Удаление |
| POST | `/chats/:chatId/read` | Прочтение |
| PUT | `/chats/:chatId/messages/:messageId/reaction` | Реакция |
| DELETE | `/chats/:chatId/messages/:messageId/reaction` | Удаление реакции |

HTTP и Socket.IO используют общую идемпотентную бизнес-логику. История: `limit` (по умолчанию 50), непрозрачный `cursor`; порядок по sequence. Синхронизация должна учитывать редактирования и удаления, а не только новые сообщения. В MVP допускается повторное получение актуального состояния и инвалидирование устаревшего кеша.

### 11.5. Attachments

| Метод | Endpoint | Назначение |
|---|---|---|
| POST | `/attachments` | Загрузка |
| GET | `/attachments/:id` | Метаданные |
| GET | `/attachments/:id/download` | Авторизованное скачивание |
| DELETE | `/attachments/:id` | Удаление временного файла |

Контракты приглашений, настроек, уведомлений и закрепления сообщений детализировать при реализации соответствующего FR; OpenAPI является актуальным источником схем HTTP.

### 11.6. Стандарт ответа

```json
{"data":{"id":"resource-id"}}
```

```json
{"data":[],"meta":{"nextCursor":"opaque-cursor","hasMore":true,"limit":50}}
```

```json
{
  "error": {
    "code": "CHAT_ACCESS_DENIED",
    "message": "You do not have access to this chat",
    "requestId": "request-uuid",
    "details": []
  }
}
```

| HTTP | Значение |
|---:|---|
| 200 | Успех |
| 201 | Создано |
| 204 | Успех без тела |
| 400 | Некорректный запрос |
| 401 | Не авторизован |
| 403 | Недостаточно прав |
| 404 | Не найдено |
| 409 | Конфликт |
| 413 | Превышен размер |
| 415 | Неподдерживаемый тип |
| 422 | Ошибка валидации |
| 429 | Rate limit |
| 500 | Внутренняя ошибка |

Для приватных ресурсов допустимо 404 вместо 403, чтобы не раскрывать их существование.

## 12. Socket.IO API

### 12.1. Соединение и комнаты

Авторизация handshake по Access Token и действующей сессии, проверка Origin. Сервер формирует `user:{userId}` и `chat:{chatId}`; присоединение только после проверки прав. Членство в Socket.IO room не заменяет авторизацию каждой операции. При отзыве членства немедленно исключать пользователя из комнаты и прекратить доставку новых данных. События списка чатов доставляются всем авторизованным устройствам пользователя, даже если чат не открыт.

### 12.2. Client → Server

| Событие | Назначение |
|---|---|
| `chat:join`, `chat:leave` | Подписка / отписка |
| `message:send` | Отправка |
| `message:edit`, `message:delete` | Мутации |
| `message:delivered`, `message:read` | Подтверждения |
| `reaction:set`, `reaction:remove` | Реакции |
| `typing:start`, `typing:stop` | Ввод текста |

### 12.3. Server → Client

| Событие | Назначение |
|---|---|
| `message:new` | Новое сообщение |
| `message:updated`, `message:deleted` | Изменение / удаление |
| `message:receipt` | Статусы |
| `reaction:updated` | Реакции |
| `chat:created`, `chat:updated`, `chat:deleted` | Диалоги |
| `chat:unread` | Непрочитанные |
| `chat:member-added`, `chat:member-removed` | Членство |
| `presence:updated` | Присутствие |
| `typing:updated` | Ввод |
| `session:revoked` | Отзыв сессии |
| `notification:new` | Уведомление |

### 12.4. Контракт отправки

```ts
interface SendMessagePayload {
  chatId: string;
  clientMessageId: string;
  type: 'TEXT' | 'IMAGE' | 'FILE' | 'AUDIO';
  content?: string;
  attachmentIds?: string[];
  replyToId?: string;
}
```

Sender ID определяется сервером. Пример ACK:

```json
{
  "ok": true,
  "data": {
    "id": "server-message-uuid",
    "clientMessageId": "client-generated-uuid",
    "chatId": "chat-uuid",
    "senderId": "user-uuid",
    "sequence": "1542",
    "type": "TEXT",
    "content": "Hello!",
    "createdAt": "2026-12-06T07:00:00.000Z"
  }
}
```

```json
{"ok":false,"error":{"code":"MESSAGE_VALIDATION_FAILED","message":"Message exceeds maximum length"}}
```

```ts
interface ClientToServerEvents {
  'message:send': (payload: SendMessagePayload, ack: (response: SendMessageResponse) => void) => void;
  'typing:start': (payload: {chatId: string}) => void;
  'typing:stop': (payload: {chatId: string}) => void;
}
interface ServerToClientEvents {
  'message:new': (message: MessageDto) => void;
  'message:updated': (message: MessageDto) => void;
  'presence:updated': (payload: PresenceDto) => void;
}
```

Это пример интерфейсов; полный набор DTO, ACK, ошибок и схем валидации находится в `packages/contracts`.

### 12.5. Жизненный цикл

```mermaid
sequenceDiagram
  participant C as Sender
  participant S as Server
  participant D as PostgreSQL
  participant R as Receiver
  C->>S: message:send (clientMessageId)
  S->>S: Validate session, membership, payload
  S->>D: Transaction: persist message
  D-->>S: Commit
  S-->>C: ACK (sent)
  S-->>R: message:new
  R->>S: message:delivered
  S-->>C: message:receipt (delivered)
  R->>S: message:read
  S-->>C: message:receipt (read)
```

Если ACK потерян, повтор с тем же clientMessageId возвращает сохранённый результат. Нельзя обещать гарантированную доставку только за счёт Socket.IO.

### 12.6. Reconnection

Exponential backoff + jitter: базовые задержки 1, 2, 4, 8, 16 секунд, затем максимум 30 секунд. После восстановления обновить авторизацию и подписки, список чатов, историю активного диалога, unread и receipts. Учитывать изменения, удаления, реакции и отзыв прав за период отключения; инвалидировать потенциально устаревшие страницы кеша. Расширение: долговечный журнал событий с отдельным cursor. Дедупликация по server ID / clientMessageId, сортировка по sequence.

## 13. Безопасность

### 13.1. Сессии

| Параметр | Значение |
|---|---|
| Access Token | JWT, 15 минут, память клиента |
| Refresh Token | Криптографически случайный непрозрачный, 7 дней |
| Remember me | До 30 дней |
| Хранение refresh | HttpOnly Secure Cookie; подходящий SameSite |
| Пароли | Argon2id |
| Ротация refresh | Обязательная; хеш в БД |

Запрещено хранить refresh token в localStorage. Защита cookie-запросов от CSRF, проверка Origin. Предпочтительно один origin для web и API. При истечении access token — повторная авторизация, при отзыве сессии — немедленное отключение сокетов. Смена пароля и сброс пароля должны отзывать применимые сессии. Не возвращать секреты и password_hash в DTO.

```mermaid
sequenceDiagram
  participant C as Frontend
  participant S as Backend
  C->>S: POST /auth/login
  S-->>C: Access Token + HttpOnly Cookie
  C->>S: Authorized request
  S-->>C: 401 (expired)
  C->>S: POST /auth/refresh + Cookie
  S-->>C: New Access + rotated Refresh
  C->>S: Retry original request once
```

### 13.2. Rate limits (начальные цели)

| Операция | Лимит |
|---|---|
| Login | 5 неудачных попыток / 15 минут |
| Регистрация | 5 / час с IP |
| Восстановление пароля | 3 / час |
| REST API | 120 / минуту |
| Отправка сообщений | 60 / минуту |
| Поиск пользователей | 30 / минуту |
| Typing | 2 / секунду |
| Загрузка файлов | 10 / минуту |
| Создание групп | 10 / час |

Лимиты учитывать по пользователю, IP и операции; уточнять по тестам. Ограничить количество соединений и размеры socket payload.

### 13.3. Модель угроз

| Угроза | Защита |
|---|---|
| XSS | Текстовое отображение ввода, CSP; без небезопасного dangerouslySetInnerHTML |
| SQL injection | Параметризованные Prisma-запросы |
| CSRF | Origin, SameSite, CSRF token |
| Brute force | Rate limit, контролируемые задержки |
| IDOR / BOLA | Проверка прав каждого ресурса |
| Token theft / hijacking | Короткие токены, безопасные cookie, ротация, отзыв |
| WebSocket hijacking | Origin и handshake auth |
| Spoofing | Sender ID из сессии |
| File attacks | MIME, сигнатуры, размеры, приватное хранилище, антивирус |
| DoS | Лимиты запросов, событий, соединений и размеров |
| Secret leakage | Env, secret scanning, отсутствие секретов в клиентской сборке |

HTTPS и WSS обязательны в production. E2EE вне текущего объёма; сервер технически имеет доступ к сообщениям. Не позиционировать сервис как end-to-end encrypted. Логи не содержат текст приватных сообщений, пароли, токены и лишние персональные данные.

## 14. Нефункциональные требования

### 14.1. Производительность (цели, не измеренные результаты)

| Метрика | Цель |
|---|---|
| LCP | ≤ 2.5 s |
| INP | ≤ 200 ms |
| CLS | ≤ 0.1 |
| REST API p95 | ≤ 300 ms |
| Message ACK p95 | ≤ 500 ms |
| Optimistic UI | ≤ 100 ms |
| История | 50 сообщений / страница |
| Одновременные соединения | 500 |
| Нагрузка | 20 сообщений / секунду |

Ориентир тестового backend-окружения: 4 vCPU, 8 GB RAM с учётом PostgreSQL и Redis; контролируемая сеть, фиксированная методика, опубликованные результаты. Core Web Vitals проверять с описанием устройства, сети и сценария.

### 14.2. Frontend optimization

Route-level code splitting, lazy loading, виртуализация, кеширование, debounce, отмена устаревших запросов, оптимизация аватаров, анализ бандла и ререндеров, сохранение позиции скролла. Мемоизация только после обоснования/профилирования.

### 14.3. Надёжность

При временной потере сети сохраняется введённый текст, UI не зависает. При сбое БД — контролируемая ошибка и отсутствие ложного ACK. При недоступности Redis — документированный режим деградации; история хранится в PostgreSQL. Не обещать доставку несохранённых сообщений. Для production обеспечить backup и проверяемое восстановление.

### 14.4. Качество

Strict TypeScript; ESLint и Prettier; `any` только с обоснованием; минимальное дублирование; конфигурация env; документация модулей и ADR. Не допускать секретов и коммерческого кода. Доступность: клавиатура, видимый focus, контраст, ARIA по необходимости, модальные окна, reduced motion; цвет не единственный способ передачи статуса.

## 15. Тестирование

### 15.1. Unit

Frontend (Vitest + RTL + MSW): формы, валидация, форматирование времени, optimistic updates, дедупликация, ошибки, темы, состояние сокета и обработка reconnect. Backend (Jest): авторизация, хеши, ротация токенов, права, группы, сообщения, идемпотентность, вложения.

### 15.2. Integration

| ID | Сценарий | Ожидаемый результат |
|---|---|---|
| INT-01 | Регистрация | Запись в PostgreSQL |
| INT-02 | Login | Сессия создана |
| INT-03 | Refresh | Старый токен отозван |
| INT-04 | Создание DIRECT | Один диалог |
| INT-05 | Отправка | Сообщение сохранено |
| INT-06 | Повтор отправки | Нет дубликата |
| INT-07 | Чужой чат | Доступ запрещён |
| INT-08 | Удаление участника | Доступ отозван |
| INT-09 | Редактирование чужого сообщения | Запрещено |
| INT-10 | Запрещённый файл | Отклонён |
| INT-11 | Невалидное socket-событие | Контролируемая ошибка |
| INT-12 | Отзыв сессии | Сокет отключён |
| INT-13 | Блокировка | Новые личные сообщения запрещены |
| INT-14 | Конкурентное создание чата | Нет дубликатов |
| INT-15 | Сбой БД | Нет ACK об успехе |

### 15.3. E2E (Playwright)

- [ ] Регистрация и вход.
- [ ] Поиск пользователя и создание диалога.
- [ ] Real-time обмен между двумя независимыми браузерными контекстами.
- [ ] История после перезагрузки.
- [ ] Редактирование и удаление.
- [ ] Группа и участники.
- [ ] Отправка изображения.
- [ ] Потеря сети и восстановление.
- [ ] Синхронизация unread.
- [ ] Logout и закрытые маршруты.
- [ ] Мобильный viewport.
- [ ] Запрет доступа к чужой переписке.

### 15.4. Нагрузка и покрытие

Artillery с поддержкой Socket.IO либо собственный socket.io-client runner: 500 соединений, 20 сообщений/с, массовый reconnect, длительные соединения, рост памяти. Зафиксировать конфигурацию и результаты.

| Область | Цель покрытия |
|---|---:|
| Критическая бизнес-логика backend | 85% |
| Auth / Authorization | 90% |
| Frontend business logic | 80% |
| Общее | 70% |

Покрытие не заменяет проверки безопасности и целостности данных.

## 16. Docker и инфраструктура

| Сервис | Назначение |
|---|---|
| nginx | Reverse proxy, TLS, WebSocket upgrade |
| web | Статическая production-сборка (может обслуживаться nginx) |
| api | NestJS :3000 |
| postgres | PostgreSQL :5432 |
| redis | Redis :6379 |
| minio | S3-совместимое хранилище |
| mailpit | Тестовые письма в development |

В production БД, Redis и объектное хранилище не имеют публичных портов без обоснования. Persistent volumes, health checks, корректное завершение процесса. Миграции выполняются контролируемым шагом развёртывания.

### 16.1. `.env.example`

```dotenv
NODE_ENV=development
APP_NAME=Relay Chat
APP_PORT=3000
APP_URL=http://localhost:5173
DATABASE_URL=postgresql://relay:dev_password@postgres:5432/relay
REDIS_URL=redis://redis:6379
JWT_ACCESS_SECRET=
JWT_ACCESS_TTL=15m
REFRESH_TOKEN_TTL=7d
CORS_ORIGINS=http://localhost:5173
S3_ENDPOINT=http://minio:9000
S3_BUCKET=relay-attachments
S3_ACCESS_KEY=
S3_SECRET_KEY=
SMTP_HOST=mailpit
SMTP_PORT=1025
SMTP_FROM=no-reply@example.com
MAX_MESSAGE_LENGTH=4000
MAX_UPLOAD_SIZE_MB=25
VITE_API_URL=http://localhost:3000/api/v1
VITE_SOCKET_URL=http://localhost:3000
```

Примеры только для dev; заполнить обязательные секреты локально, не коммитить `.env`. Для запуска вне Docker заменить внутренние DNS-имена сервисов на соответствующие адреса. `VITE_*` публичны. Production использует HTTPS и уникальные секреты; startup validation обязательных env.

### 16.2. Целевые команды

```bash
git clone https://github.com/undef1ned7/relay-chat.git
cd relay-chat
cp .env.example .env
# Заполнить обязательные параметры согласно README.
docker compose up --build
pnpm db:migrate:deploy
pnpm db:seed
```

Локальная разработка:

```bash
pnpm install --frozen-lockfile
pnpm dev
```

URL после предполагаемого переименования и команды являются требованиями будущей версии, а не уже работающими скриптами. README должен объяснить порядок запуска инфраструктуры, миграций и приложений, включая способ выполнения команд внутри контейнера.

### 16.3. Health checks

`GET /health/live` — жив ли процесс; `GET /health/ready` — готовность и доступность обязательных зависимостей.

## 17. CI/CD и Git

GitHub Actions для PR и main: checkout → установка из lockfile → lint/format → typecheck → unit → integration (PostgreSQL/Redis) → build → E2E → Docker build/security scan → deploy. Production deploy только после обязательных проверок и авторизации. Использовать GitHub secrets; не печатать их в логах. Dependabot или аналог.

GitHub Flow: `main`, короткоживущие feature-ветки, например `feat/auth`, `feat/direct-chats`, `feat/realtime-messaging`, `fix/message-duplication`. Не переписывать историю. При необходимости переименовать существующую default-ветку отдельно.

```text
feat(auth): implement user registration
feat(chat): add direct conversations
feat(messages): implement optimistic updates
fix(socket): prevent duplicated listeners
fix(auth): handle concurrent token refresh
refactor(api): extract message service
test(messages): cover idempotent message creation
docs(readme): add project architecture
chore(ci): configure github actions
```

PR содержит задачу, изменения, способ проверки, результаты тестов, скриншоты для UI. Исключить временные файлы, node_modules, секреты и несвязанные изменения.

## 18. Логирование и мониторинг

Структурированные JSON-логи с requestId, event, durationMs, минимально необходимыми идентификаторами; без содержимого сообщений и секретов.

```json
{"level":"info","timestamp":"2026-12-06T07:00:00.000Z","requestId":"request-uuid","event":"message.created","userId":"user-uuid","chatId":"chat-uuid","durationMs":42}
```

Метрики: HTTP duration/error rate, active connections, messages/s, ACK latency, reconnect rate, DB query duration, memory, event loop lag. MVP — Pino и health checks; расширение — Prometheus/Grafana/Sentry. Резервное копирование PostgreSQL и проверка восстановления для публичного production.

## 19. Roadmap

### Sprint 0 — Project Setup

- [ ] Сохранить прототип и создать feature-ветку.
- [ ] Настроить pnpm Monorepo.
- [ ] Инициализировать React + TypeScript.
- [ ] Инициализировать NestJS.
- [ ] Настроить FSD.
- [ ] Создать shared contracts.
- [ ] Настроить ESLint и Prettier.
- [ ] Настроить Docker Compose.
- [ ] Подключить PostgreSQL и Prisma.
- [ ] Создать базовый CI pipeline.

### Sprint 1 — Authentication

- [ ] Модели User и Session.
- [ ] Регистрация.
- [ ] Авторизация.
- [ ] Подтверждение email.
- [ ] Access / Refresh Token.
- [ ] Ротация токенов.
- [ ] Защищённые маршруты.
- [ ] Выход и управление сессиями.
- [ ] Восстановление пароля.
- [ ] Тестирование Auth.

### Sprint 2 — Messenger UI

- [ ] Дизайн-система.
- [ ] App Layout.
- [ ] Sidebar.
- [ ] Chat List.
- [ ] Chat Workspace.
- [ ] Message Bubble.
- [ ] Message Composer.
- [ ] Адаптивность.
- [ ] Light и Dark Theme.
- [ ] Поиск пользователей.

### Sprint 3 — Core Messaging

- [ ] Модели Chat и Message.
- [ ] Личные чаты.
- [ ] Socket.IO.
- [ ] WebSocket auth.
- [ ] Хранение сообщений.
- [ ] Cursor pagination.
- [ ] Optimistic UI.
- [ ] Idempotency.
- [ ] Reconnect/sync.
- [ ] Тестирование отправки.

### Sprint 4 — Advanced Messaging

- [ ] Редактирование.
- [ ] Удаление.
- [ ] Ответы.
- [ ] Реакции (P2, допускается перенос в v1.1).
- [ ] Read / Delivered.
- [ ] Typing.
- [ ] Online / Offline.
- [ ] Unread counter.
- [ ] Pin / Archive.
- [ ] Поиск сообщений.

### Sprint 5 — Groups & Files

- [ ] Создание групп.
- [ ] Управление участниками.
- [ ] Owner / Admin roles.
- [ ] Приглашения.
- [ ] MinIO / S3.
- [ ] Аватары.
- [ ] Вложения.
- [ ] Preview / Download.
- [ ] Drag & Drop.
- [ ] Контроль доступа к файлам.

### Sprint 6 — Quality & Release

- [ ] Аудит безопасности.
- [ ] Rate limiting.
- [ ] Локализация.
- [ ] Accessibility.
- [ ] Integration tests.
- [ ] Playwright E2E.
- [ ] Нагрузочное тестирование.
- [ ] Деплой.
- [ ] README.
- [ ] Публичная демоверсия.

## 20. Границы релизов

| Релиз | Объём |
|---|---|
| MVP v0.1 (P0) | Auth, профиль, личные чаты, real-time, PostgreSQL, история, adaptive UI, optimistic UI, reconnect, deduplication, базовые тесты/безопасность, Docker |
| v1.0 (P1) | Группы, typing/presence, receipts, unread, редактирование/удаление, ответы, вложения, поиск, настройки, тесты и публичный деплой |
| v1.1 (P2) | Реакции, Redis Pub/Sub между инстансами, Web Push, PWA, аудио, расширенный мониторинг |
| Будущее (P3) | Голосовые/видеозвонки, E2EE при отдельном проектировании |

Не начинать одновременно все возможности. Сначала завершить полный рабочий цикл личной переписки. Обязательные функции и безопасность не откладывать ради дизайна.

## 21. Документация GitHub

README на английском, только фактически реализованные возможности. Секции:

```markdown
# Relay Chat
## Overview
## Live Demo
## Screenshots
## Features
## Tech Stack
## Architecture
## Database Design
## Real-time Messaging
## Getting Started
## Environment Variables
## Running with Docker
## Running Tests
## API Documentation
## Security
## Roadmap
## Contributing
## License
```

Добавить реальные скриншоты, Mermaid-диаграммы, запуск, проверенные инженерные решения и ссылку на работающую demo. Описание репозитория после реализации: `A real-time messaging platform built with React, TypeScript, NestJS, PostgreSQL and Socket.IO.` Topics: react, typescript, nestjs, postgresql, socket-io, redis, real-time-chat, feature-sliced-design, docker (только применимые).

### 21.1. ADR

| Документ | Решение |
|---|---|
| ADR-001 | Modular Monolith vs Microservices |
| ADR-002 | Socket.IO vs Native WebSocket |
| ADR-003 | PostgreSQL |
| ADR-004 | TanStack Query vs Zustand responsibilities |
| ADR-005 | FSD |
| ADR-006 | JWT and sessions |
| ADR-007 | Optimistic UI and idempotency |
| ADR-008 | Cursor pagination |
| ADR-009 | S3 storage |
| ADR-010 | Reconnection and synchronization |

Каждый ADR: контекст, альтернативы, решение, последствия. Документировать фактически принятые решения, а не формальные объяснения задним числом.

## 22. Демоверсия

Отдельное окружение с вымышленными данными. Seed: Alex Morgan (`alex_demo`), Sarah Chen (`sarah_demo`), Daniel Kim (`daniel_demo`), несколько личных чатов, две группы, история, аватары, unread, тестовые вложения и реакции после их реализации. Демонстрационные сессии изолированы; посетители не получают доступ к данным предыдущих посетителей через общий аккаунт. Предусмотреть возможность открыть две независимые сессии одного demo-пространства для проверки real-time. Никаких данных NurCRM.

## 23. Критерии окончательной приёмки v1.0

- [ ] Регистрация и авторизация корректны.
- [ ] Личные и групповые диалоги работают.
- [ ] Real-time обмен работает.
- [ ] История сохраняется после перезагрузки.
- [ ] Редактирование и удаление синхронизируются.
- [ ] Вложения доступны только авторизованным участникам.
- [ ] После reconnect восстанавливаются пропущенные данные.
- [ ] Повторная отправка не создаёт дубликаты.
- [ ] Выход/удаление участника отзывает доступ.
- [ ] Нет доступа к чужим приватным чатам.
- [ ] Секреты отсутствуют в репозитории и клиентской сборке.
- [ ] Runtime-валидация и rate limiting реализованы.
- [ ] Desktop/Mobile работают корректно.
- [ ] Light/Dark темы реализованы.
- [ ] Frontend и backend собираются.
- [ ] Unit, integration, E2E проходят.
- [ ] CI проходит без ошибок.
- [ ] Docker Compose запускает приложение.
- [ ] Восстановление БД из backup проверено.
- [ ] README актуален.
- [ ] REST API описан OpenAPI.
- [ ] Socket.IO protocol документирован.
- [ ] Безопасная публичная демонстрационная версия доступна.

## 24. Definition of Done

Задача соответствует ТЗ, проходит lint/typecheck/tests/build, учитывает Loading/Error/Empty и не ломает существующие сценарии. UI проверен на адаптивность и доступность. Изменения API сопровождаются обновлением contracts и документации. Непроверенная функция не считается готовой. Все ограничения и непройденные проверки явно указаны в PR.

## 25. Инструкция для Codex / AGENTS.md

Следующий блок предназначен для отдельного `AGENTS.md` в корне репозитория:

```markdown
# Relay Chat — Engineering Guidelines

## Project Overview
Relay Chat is a production-oriented real-time messaging application built with
React, TypeScript, NestJS, PostgreSQL, Prisma and Socket.IO.

## Architecture
- Use pnpm workspaces, frontend Feature-Sliced Design and a backend modular monolith.
- Keep business logic inside application services.
- Share API and socket contracts between applications.
- Avoid unnecessary abstractions and microservices.

## Coding Standards
- Enable strict TypeScript. Avoid any unless explicitly justified.
- Use descriptive names and focused components.
- Follow existing conventions. Document non-obvious decisions.
- Use TanStack Query for server state; do not duplicate it in Zustand.
- Validate all external input at runtime.
- Do not add unnecessary comments or dependencies.

## Security
- Never expose secrets or commercial source code.
- Never store refresh tokens in localStorage.
- Validate HTTP and WebSocket payloads.
- Verify authorization for every protected resource and mutation.
- Never trust client-provided sender identifiers.
- Never log passwords, tokens or private messages.

## Messaging
- Persist messages before acknowledging success.
- Use clientMessageId for idempotency and prevent duplicates.
- Support optimistic UI, retry, reconnect and data synchronization.
- Use cursor-based pagination and enforce chat membership.

## Testing
- Write unit tests for business logic and integration tests for critical API flows.
- Test real-time communication between independent users.
- Add Playwright tests for main user flows.
- Run lint, typecheck, tests and build. Report failed or unrun checks.

## Git Workflow
- Follow Conventional Commits. Keep changes focused.
- Do not modify unrelated files or rewrite existing Git history.
- Do not fabricate commits or contribution activity.
- Do not push or deploy without authorization.

## Task Execution
1. Inspect the existing implementation.
2. Identify dependencies and affected modules.
3. Explain the implementation approach.
4. Implement the feature.
5. Add or update tests.
6. Run relevant checks.
7. Update documentation.
8. Summarize changes and remaining limitations.

Never implement unrelated features without a reason.
Never claim that untested functionality is working.
```

## 26. Ожидаемый результат

Самостоятельный full-stack проект, демонстрирующий React, TypeScript, FSD, TanStack Query, Zustand, REST/Socket.IO, NestJS/DI, PostgreSQL/транзакции/индексы, безопасность, производительность, reconnect/retry/deduplication, автоматизированные тесты, Docker, CI/CD, README/OpenAPI/ADR. Публичное портфолио не раскрывает исходники коммерческих проектов.

## 27. Первые задачи

1. Сохранить текущую версию чата.
2. Создать `feat/relay-foundation`.
3. Настроить Monorepo.
4. Инициализировать NestJS.
5. Подключить PostgreSQL и Prisma.
6. Создать общие TypeScript-контракты.
7. Настроить Docker Compose.
8. Реализовать регистрацию и авторизацию.
9. Подготовить React + FSD.
10. Реализовать личные диалоги.

## Примечания к ТЗ

Название, стек, дизайн, лимиты и показатели — предложенные проектные решения, не подтверждённые результаты. Конкретные версии библиотек, доступность бренда, совместимость и нагрузочные показатели проверяются при реализации. Микросервисы, Kubernetes, Kafka, ИИ, видеозвонки и E2EE не входят в обязательный объём. ТЗ не изменяет репозиторий и не утверждает, что новые функции уже реализованы.
