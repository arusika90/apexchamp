-- ApexChamp: начальная схема.
-- Правило: каждая таблица чемпионата несёт championship_id (сама или через родителя),
-- по нему сервер ограничивает доступ. Комментарии — по-русски, имена — по-английски.

-- ---------- Люди и вход ----------

create table users (
  id          uuid primary key,
  email       text not null,
  name        text not null,
  locale      text not null default 'ru',
  created_at  timestamptz not null default now()
);
-- почта без учёта регистра
create unique index users_email_key on users (lower(email));

-- Одноразовая ссылка для входа. Храним только хэш токена.
create table login_tokens (
  id          uuid primary key,
  user_id     uuid not null references users (id) on delete cascade,
  token_hash  text not null unique,
  expires_at  timestamptz not null,
  used_at     timestamptz,
  created_at  timestamptz not null default now()
);

create table sessions (
  id          uuid primary key,
  user_id     uuid not null references users (id) on delete cascade,
  token_hash  text not null unique,
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now()
);

create table platform_admins (
  user_id     uuid primary key references users (id) on delete cascade,
  created_at  timestamptz not null default now()
);

-- ---------- Чемпионат ----------

create table championships (
  id             uuid primary key,
  slug           text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name           text not null,
  short_code     text check (char_length(short_code) <= 3),
  about          text,
  contact        text,
  -- этап: настройка → приём работ → судейство → итоги опубликованы
  stage          text not null default 'setup' check (stage in ('setup', 'submission', 'judging', 'published')),
  submit_until   timestamptz,
  judging_until  timestamptz,
  announce_at    timestamptz,
  -- тариф и доступ (ведёт владелец платформы)
  plan           text not null default 'trial' check (plan in ('trial', 'judging', 'full')),
  access_status  text not null default 'draft' check (access_status in ('draft', 'trial', 'active', 'paused', 'expired')),
  access_until   date,
  -- оформление: тема, цвета; логотип — файл
  theme          jsonb not null default '{}'::jsonb,
  logo_file_id   uuid,
  -- языки: основной и подключённые сверх двух языков платформы
  default_locale text not null default 'ru',
  locales        text[] not null default '{ru,en}',
  -- правила мест и Гран-при
  tie_rule       text not null default 'shift' check (tie_rule in ('shift', 'share')),
  grand_prix_min_contenders int not null default 3 check (grand_prix_min_contenders >= 1),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- Пороги мест по категориям мастеров. Значения по умолчанию ставит сервер при создании чемпионата.
create table division_thresholds (
  championship_id uuid not null references championships (id) on delete cascade,
  division        text not null check (division in ('junior', 'master', 'expert')),
  place           smallint not null check (place between 1 and 3),
  min_percent     numeric(5, 2) not null check (min_percent between 0 and 100),
  primary key (championship_id, division, place)
);

-- ---------- Роли внутри чемпионата ----------
-- Общие поля приглашения: когда отправили, сколько раз, когда человек впервые вошёл.

create table organizers (
  id               uuid primary key,
  championship_id  uuid not null references championships (id) on delete cascade,
  user_id          uuid not null references users (id),
  invited_at       timestamptz not null default now(),
  invite_resent    int not null default 0,
  confirmed_at     timestamptz,
  unique (championship_id, user_id)
);

create table judges (
  id               uuid primary key,
  championship_id  uuid not null references championships (id) on delete cascade,
  user_id          uuid not null references users (id),
  country          text,
  invited_at       timestamptz not null default now(),
  invite_resent    int not null default 0,
  confirmed_at     timestamptz,
  unique (championship_id, user_id)
);

create table participants (
  id               uuid primary key,
  championship_id  uuid not null references championships (id) on delete cascade,
  user_id          uuid not null references users (id),
  instagram        text,
  country          text,
  division         text check (division in ('junior', 'master', 'expert')),
  free_entry       boolean not null default false,
  paid_at          timestamptz,
  organizer_note   text,               -- видит только организатор
  consent_at       timestamptz,        -- согласие на обработку данных и публикацию фото
  invited_at       timestamptz not null default now(),
  invite_resent    int not null default 0,
  confirmed_at     timestamptz,
  unique (championship_id, user_id)
);

-- ---------- Номинации и критерии ----------

-- Направление: наращивание ресниц, ламинирование, брови. Гран-при считается внутри направления.
create table disciplines (
  id               uuid primary key,
  championship_id  uuid not null references championships (id) on delete cascade,
  name             text not null,
  sort             int not null default 0
);

create table nominations (
  id               uuid primary key,
  championship_id  uuid not null references championships (id) on delete cascade,
  discipline_id    uuid not null references disciplines (id),
  name             text not null,
  code_prefix      text not null,      -- из него собирается номер работы: «LM-», «ВК-»
  penalty_max      numeric(6, 2) not null default 0 check (penalty_max >= 0),
  penalty_hint     text,
  sort             int not null default 0
);

create table criteria (
  id             uuid primary key,
  nomination_id  uuid not null references nominations (id) on delete cascade,
  group_name     text,
  name           text not null,
  hint           text,
  max_points     numeric(6, 2) not null check (max_points > 0),
  sort           int not null default 0
);

-- Ракурсы фото, которые сдаёт участник
create table nomination_angles (
  id             uuid primary key,
  nomination_id  uuid not null references nominations (id) on delete cascade,
  name           text not null,
  hint           text,
  sort           int not null default 0
);

create table nomination_judges (
  nomination_id  uuid not null references nominations (id) on delete cascade,
  judge_id       uuid not null references judges (id) on delete cascade,
  primary key (nomination_id, judge_id)
);

-- ---------- Работы ----------

create table files (
  id           uuid primary key,
  storage_key  text not null unique,   -- путь в объектном хранилище
  mime         text not null,
  size_bytes   bigint not null,
  width        int,
  height       int,
  uploaded_by  uuid references users (id),
  created_at   timestamptz not null default now()
);

alter table championships add constraint championships_logo_fk foreign key (logo_file_id) references files (id);

create table entries (
  id               uuid primary key,
  championship_id  uuid not null references championships (id) on delete cascade,
  nomination_id    uuid not null references nominations (id),
  participant_id   uuid not null references participants (id),
  code             text not null,      -- номер работы, под которым её видят судьи и публика
  division         text not null check (division in ('junior', 'master', 'expert')),
  status           text not null default 'draft' check (status in ('draft', 'submitted', 'withdrawn')),
  submitted_at     timestamptz,
  -- место, назначенное оргкомитетом вручную; null — считать по правилу
  manual_place     smallint check (manual_place between 0 and 3),
  manual_place_by  uuid references users (id),
  created_at       timestamptz not null default now(),
  unique (championship_id, code)
);
create index entries_nomination_idx on entries (nomination_id);
create index entries_participant_idx on entries (participant_id);

create table entry_photos (
  id          uuid primary key,
  entry_id    uuid not null references entries (id) on delete cascade,
  angle_id    uuid not null references nomination_angles (id),
  file_id     uuid not null references files (id),
  created_at  timestamptz not null default now(),
  unique (entry_id, angle_id)
);

-- ---------- Судейство ----------

-- Ведомость: один судья оценивает одну работу.
create table score_sheets (
  id            uuid primary key,
  entry_id      uuid not null references entries (id) on delete cascade,
  judge_id      uuid not null references judges (id),
  -- черновик → отправлена; recused — судья взял отвод
  status        text not null default 'draft' check (status in ('draft', 'submitted', 'recused')),
  penalty       numeric(6, 2) not null default 0 check (penalty >= 0),
  comment       text,
  submitted_at  timestamptz,
  updated_at    timestamptz not null default now(),
  unique (entry_id, judge_id)
);
create index score_sheets_judge_idx on score_sheets (judge_id);

create table scores (
  sheet_id      uuid not null references score_sheets (id) on delete cascade,
  criterion_id  uuid not null references criteria (id),
  points        numeric(6, 2) not null check (points >= 0),
  primary key (sheet_id, criterion_id)
);

-- Журнал правок оценок: кто, когда, что было и что стало.
create table score_changes (
  id            uuid primary key,
  sheet_id      uuid not null references score_sheets (id) on delete cascade,
  criterion_id  uuid references criteria (id),   -- null — правка штрафа или комментария
  field         text not null check (field in ('points', 'penalty', 'comment', 'status')),
  old_value     text,
  new_value     text,
  changed_by    uuid not null references users (id),
  changed_at    timestamptz not null default now()
);

-- Спец-приз: судья или организатор отмечает работу
create table special_prizes (
  id               uuid primary key,
  championship_id  uuid not null references championships (id) on delete cascade,
  entry_id         uuid not null references entries (id) on delete cascade,
  judge_id         uuid references judges (id),   -- null — приз от организатора
  title            text,
  created_at       timestamptz not null default now()
);

-- ---------- Итоги ----------

-- Снимок итогов на момент публикации: опубликованные места не меняются задним числом.
create table result_snapshots (
  id               uuid primary key,
  championship_id  uuid not null references championships (id) on delete cascade,
  entry_id         uuid not null references entries (id) on delete cascade,
  percent          numeric(6, 3),
  place            smallint,
  grand_prix       boolean not null default false,
  published_at     timestamptz not null default now(),
  published_by     uuid references users (id)
);
create index result_snapshots_championship_idx on result_snapshots (championship_id, published_at);

-- ---------- Переводы и журнал ----------

-- Переводы того, что ввёл организатор: названия номинаций, критериев, ракурсов.
create table content_translations (
  championship_id  uuid not null references championships (id) on delete cascade,
  entity           text not null check (entity in ('championship', 'discipline', 'nomination', 'criterion', 'angle')),
  entity_id        uuid not null,
  field            text not null,
  locale           text not null,
  value            text not null,
  primary key (entity, entity_id, field, locale)
);

-- Журнал действий: смена этапа, публикация, вход «как организатор», удаление.
create table audit_log (
  id               uuid primary key,
  championship_id  uuid references championships (id) on delete set null,
  actor_user_id    uuid references users (id),
  action           text not null,
  entity           text,
  entity_id        uuid,
  data             jsonb not null default '{}'::jsonb,
  created_at       timestamptz not null default now()
);
create index audit_log_championship_idx on audit_log (championship_id, created_at);
