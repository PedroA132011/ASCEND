-- ============================================================================
-- ASCEND // MIGRAÇÃO INICIAL COMPLETA E SEGURA PARA SUPABASE
-- ============================================================================

create extension if not exists pgcrypto;

-- Schema privado para funções internas, triggers e controle de rate limit
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ============================================================================
-- 1. FUNÇÕES UTILITÁRIAS E TRIGGERS INTERNOS
-- ============================================================================

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function private.normalize_handle(raw_handle text, fallback text default '@jogador')
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  cleaned text;
begin
  cleaned := lower(trim(coalesce(raw_handle, '')));
  cleaned := translate(
    cleaned,
    'áàâãäéèêëíìîïóòôõöúùûüçñýÿ',
    'aaaaaeeeeiiiiooooouuuucnyy'
  );
  cleaned := regexp_replace(cleaned, '^@+', '');
  cleaned := regexp_replace(cleaned, '[^a-z0-9_]+', '_', 'g');
  cleaned := regexp_replace(cleaned, '^_+|_+$', '', 'g');
  cleaned := left(cleaned, 24);
  if cleaned = '' then
    return fallback;
  end if;
  return '@' || cleaned;
end;
$$;

create or replace function private.valid_day_array(arr text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(bool_and(elem ~ '^\d{4}-\d{2}-\d{2}$'), true)
  from unnest(coalesce(arr, '{}'::text[])) as elem;
$$;

create or replace function private.valid_weekdays(arr smallint[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_length(arr, 1), 0) between 1 and 7
    and coalesce(bool_and(d between 0 and 6), false)
  from unnest(coalesce(arr, '{}'::smallint[])) as d;
$$;

create or replace function private.guard_user_id_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id <> old.id or new.user_id <> old.user_id or new.created_at <> old.created_at then
    raise exception 'Campos imutáveis (id, user_id, created_at) não podem ser alterados.';
  end if;
  return new;
end;
$$;

create or replace function private.habit_streak(p_days smallint[], p_since date, p_logs text[])
returns integer
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_count integer := 0;
  v_i integer;
  v_d date;
  v_key text;
  v_dow smallint;
begin
  for v_i in 0..369 loop
    v_d := current_date - v_i;
    if v_d < p_since then
      exit;
    end if;
    v_dow := extract(dow from v_d)::smallint;
    if not (v_dow = any(coalesce(p_days, '{}'::smallint[]))) then
      continue;
    end if;
    v_key := to_char(v_d, 'YYYY-MM-DD');
    if v_key = any(coalesce(p_logs, '{}'::text[])) then
      v_count := v_count + 1;
    elsif v_i > 0 then
      exit;
    end if;
  end loop;
  return v_count;
end;
$$;

-- ============================================================================
-- 2. TABELA DE RATE LIMIT PARA EDGE FUNCTION (PRIVADA)
-- ============================================================================

create table if not exists private.login_attempts (
  attempt_key text primary key,
  failures integer not null default 0,
  window_started_at timestamptz not null default now(),
  locked_until timestamptz
);

revoke all on private.login_attempts from public, anon, authenticated;

-- ============================================================================
-- 3. TABELAS DE PERFIL E SNAPSHOT PÚBLICO
-- ============================================================================

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(trim(display_name)) between 2 and 42),
  username text not null check (username ~ '^@[a-z0-9_]{2,24}$'),
  avatar_path text not null default '' check (char_length(avatar_path) <= 300),
  accent_hue text not null default '#37ceff' check (accent_hue ~ '^#[0-9a-fA-F]{6}$'),
  equipped_title text not null default 'Iniciante' check (char_length(trim(equipped_title)) between 1 and 48),
  alerts boolean not null default true,
  reminder text not null default '' check (reminder = '' or reminder ~ '^\d{2}:\d{2}$'),
  motion boolean not null default true,
  onboarding_completed boolean not null default true,
  first_seen_at date not null default current_date,
  privacy jsonb not null default '{
    "hideFromPublicRankings": false,
    "hideFromDirectory": false,
    "showXpProgress": true,
    "showAchievements": true,
    "showTitles": true,
    "showStats": true,
    "allowFriendRequests": true
  }'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists profiles_username_lower_uidx
  on public.profiles (lower(username));

create unique index if not exists profiles_display_name_lower_uidx
  on public.profiles (lower(display_name));

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

create table if not exists public.player_public_snapshots (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  display_name text not null,
  username text not null,
  avatar_path text not null default '',
  accent_hue text not null default '#37ceff',
  total_xp integer not null default 0 check (total_xp >= 0),
  weekly_xp integer not null default 0 check (weekly_xp >= 0),
  monthly_xp integer not null default 0 check (monthly_xp >= 0),
  level integer not null default 1 check (level >= 1),
  rank text not null default 'E' check (rank in ('S', 'A', 'B', 'C', 'D', 'E')),
  equipped_title text not null default 'Iniciante',
  titles text[] not null default array['Iniciante']::text[],
  achievements jsonb not null default '[]'::jsonb,
  stats jsonb not null default '{
    "missionsCompleted": 0,
    "focusMinutes": 0,
    "longestStreak": 0,
    "activeDays": 0
  }'::jsonb,
  member_since date not null default current_date,
  hide_from_directory boolean not null default false,
  hide_from_public_rankings boolean not null default false,
  show_xp_progress boolean not null default true,
  show_achievements boolean not null default true,
  show_titles boolean not null default true,
  show_stats boolean not null default true,
  allow_friend_requests boolean not null default true,
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- 4. TABELAS OPERACIONAIS DO JOGADOR
-- ============================================================================

create table if not exists public.missions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  client_id text check (client_id is null or char_length(client_id) <= 80),
  name text not null check (char_length(trim(name)) between 1 and 80),
  category text not null default 'Pessoal' check (char_length(category) between 1 and 40),
  difficulty text not null default 'Fácil' check (char_length(difficulty) between 1 and 40),
  period text not null default 'Diária' check (period in ('Diária', 'Semanal')),
  deadline date not null default current_date,
  xp integer not null default 50 check (xp between 0 and 5000),
  points integer not null default 0 check (points between 0 and 20),
  repeat boolean not null default false,
  icon text not null default 'target' check (char_length(icon) between 1 and 30),
  logs text[] not null default '{}'::text[]
    check (coalesce(array_length(logs, 1), 0) <= 3650 and private.valid_day_array(logs)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists missions_user_id_idx on public.missions (user_id);
create unique index if not exists missions_user_client_uidx
  on public.missions (user_id, client_id) where client_id is not null;

drop trigger if exists trg_missions_updated_at on public.missions;
create trigger trg_missions_updated_at
  before update on public.missions
  for each row execute function private.set_updated_at();

drop trigger if exists trg_missions_immutable on public.missions;
create trigger trg_missions_immutable
  before update on public.missions
  for each row execute function private.guard_user_id_immutable();

create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  client_id text check (client_id is null or char_length(client_id) <= 80),
  name text not null check (char_length(trim(name)) between 1 and 80),
  description text not null default '' check (char_length(description) <= 400),
  deadline date not null default current_date,
  links text[] not null default '{}'::text[] check (coalesce(array_length(links, 1), 0) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists goals_user_id_idx on public.goals (user_id);
create unique index if not exists goals_user_client_uidx
  on public.goals (user_id, client_id) where client_id is not null;

drop trigger if exists trg_goals_updated_at on public.goals;
create trigger trg_goals_updated_at
  before update on public.goals
  for each row execute function private.set_updated_at();

drop trigger if exists trg_goals_immutable on public.goals;
create trigger trg_goals_immutable
  before update on public.goals
  for each row execute function private.guard_user_id_immutable();

create table if not exists public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  client_id text check (client_id is null or char_length(client_id) <= 80),
  name text not null check (char_length(trim(name)) between 1 and 80),
  time text not null default '07:00' check (time ~ '^\d{2}:\d{2}$'),
  days smallint[] not null default array[0, 1, 2, 3, 4, 5, 6]::smallint[]
    check (private.valid_weekdays(days)),
  since date not null default current_date,
  logs text[] not null default '{}'::text[]
    check (coalesce(array_length(logs, 1), 0) <= 3650 and private.valid_day_array(logs)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists habits_user_id_idx on public.habits (user_id);
create unique index if not exists habits_user_client_uidx
  on public.habits (user_id, client_id) where client_id is not null;

drop trigger if exists trg_habits_updated_at on public.habits;
create trigger trg_habits_updated_at
  before update on public.habits
  for each row execute function private.set_updated_at();

drop trigger if exists trg_habits_immutable on public.habits;
create trigger trg_habits_immutable
  before update on public.habits
  for each row execute function private.guard_user_id_immutable();

create table if not exists public.rewards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  client_id text check (client_id is null or char_length(client_id) <= 80),
  name text not null check (char_length(trim(name)) between 1 and 80),
  description text not null default '' check (char_length(description) <= 300),
  cost integer not null default 1 check (cost between 1 and 999),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists rewards_user_id_idx on public.rewards (user_id);
create unique index if not exists rewards_user_client_uidx
  on public.rewards (user_id, client_id) where client_id is not null;

drop trigger if exists trg_rewards_updated_at on public.rewards;
create trigger trg_rewards_updated_at
  before update on public.rewards
  for each row execute function private.set_updated_at();

drop trigger if exists trg_rewards_immutable on public.rewards;
create trigger trg_rewards_immutable
  before update on public.rewards
  for each row execute function private.guard_user_id_immutable();

create table if not exists public.reward_redemptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  client_id text check (client_id is null or char_length(client_id) <= 80),
  name text not null check (char_length(trim(name)) between 1 and 80),
  cost integer not null check (cost between 1 and 999),
  date date not null default current_date,
  created_at timestamptz not null default now()
);

create index if not exists reward_redemptions_user_id_idx on public.reward_redemptions (user_id);
create unique index if not exists reward_redemptions_user_client_uidx
  on public.reward_redemptions (user_id, client_id) where client_id is not null;

create table if not exists public.focus_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  client_id text check (client_id is null or char_length(client_id) <= 80),
  category text not null default 'Produtividade' check (char_length(category) between 1 and 40),
  mode text not null default 'Cronômetro' check (mode in ('Cronômetro', 'Contagem regressiva', 'Pomodoro')),
  seconds integer not null check (seconds between 1 and 86400),
  date date not null default current_date,
  created_at timestamptz not null default now()
);

create index if not exists focus_logs_user_date_idx on public.focus_logs (user_id, date desc);
create unique index if not exists focus_logs_user_client_uidx
  on public.focus_logs (user_id, client_id) where client_id is not null;

create table if not exists public.attribute_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  code text not null check (code in ('STR', 'INT', 'END', 'AGI', 'MAG')),
  date date not null default current_date,
  created_at timestamptz not null default now()
);

create index if not exists attribute_events_user_id_idx on public.attribute_events (user_id);

create table if not exists public.achievement_unlocks (
  user_id uuid not null references public.profiles(id) on delete cascade,
  achievement_id text not null check (achievement_id in ('a1', 'a2', 'a3', 'a4')),
  unlocked_at date not null default current_date,
  primary key (user_id, achievement_id)
);

create table if not exists public.system_notices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  client_id text check (client_id is null or char_length(client_id) <= 80),
  title text not null check (char_length(trim(title)) between 1 and 160),
  detail text check (detail is null or char_length(detail) <= 240),
  notice_group text not null default 'Sistema' check (notice_group in ('Missões', 'Conquistas', 'Lembretes', 'Progressão', 'Comunidade', 'Sistema')),
  xp integer check (xp is null or xp >= 0),
  points integer check (points is null or points >= 0),
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists system_notices_user_created_idx
  on public.system_notices (user_id, created_at desc);
create unique index if not exists system_notices_user_client_uidx
  on public.system_notices (user_id, client_id) where client_id is not null;

drop trigger if exists trg_system_notices_immutable on public.system_notices;
create trigger trg_system_notices_immutable
  before update on public.system_notices
  for each row execute function private.guard_user_id_immutable();

-- ============================================================================
-- 5. COMUNIDADE: AMIZADES, BLOQUEIOS, DENÚNCIAS E CHAT
-- ============================================================================

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  message text check (message is null or char_length(message) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (requester_id <> addressee_id)
);

create unique index if not exists friendships_pair_uidx
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index if not exists friendships_requester_idx on public.friendships (requester_id);
create index if not exists friendships_addressee_idx on public.friendships (addressee_id);

drop trigger if exists trg_friendships_updated_at on public.friendships;
create trigger trg_friendships_updated_at
  before update on public.friendships
  for each row execute function private.set_updated_at();

create table if not exists public.user_blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create index if not exists user_blocks_blocked_idx on public.user_blocks (blocked_id);

create table if not exists public.community_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reported_user_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (char_length(trim(reason)) between 3 and 120),
  details text not null default '' check (char_length(details) <= 320),
  created_at timestamptz not null default now(),
  check (reporter_id <> reported_user_id)
);

create index if not exists community_reports_reporter_idx on public.community_reports (reporter_id);
create index if not exists community_reports_reported_idx on public.community_reports (reported_user_id);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  channel_id text not null check (
    channel_id = 'geral'
    or channel_id ~ '^dm:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  client_id text check (client_id is null or char_length(client_id) <= 80),
  text text not null check (char_length(trim(text)) between 1 and 400),
  created_at timestamptz not null default now()
);

create index if not exists chat_messages_channel_created_idx
  on public.chat_messages (channel_id, created_at desc);
create index if not exists chat_messages_sender_idx on public.chat_messages (sender_id);
create unique index if not exists chat_messages_sender_client_uidx
  on public.chat_messages (sender_id, client_id);

create table if not exists public.chat_channel_clears (
  user_id uuid not null references public.profiles(id) on delete cascade,
  channel_id text not null check (char_length(channel_id) between 1 and 100),
  cleared_before timestamptz not null default now(),
  primary key (user_id, channel_id)
);

-- ============================================================================
-- 6. FUNÇÕES AUXILIARES DE SEGURANÇA PARA RLS (SEM EXPOSIÇÃO NA DATA API)
-- ============================================================================

create or replace function private.is_blocked_between(u1 uuid, u2 uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = u1 and b.blocked_id = u2)
       or (b.blocker_id = u2 and b.blocked_id = u1)
  );
$$;

create or replace function private.allows_friend_requests(p_target_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select s.allow_friend_requests
     from public.player_public_snapshots s
     where s.user_id = p_target_id),
    false
  );
$$;

create or replace function private.can_access_dm_channel(p_channel_id text, p_viewer_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  parts text[];
  u1 uuid;
  u2 uuid;
begin
  if p_viewer_id is null or p_channel_id is null then
    return false;
  end if;

  if p_channel_id !~ '^dm:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;

  parts := string_to_array(substring(p_channel_id from 4), '|');
  u1 := parts[1]::uuid;
  u2 := parts[2]::uuid;

  if u1 >= u2 or (p_viewer_id <> u1 and p_viewer_id <> u2) then
    return false;
  end if;

  if not exists (select 1 from public.profiles where id = u1)
     or not exists (select 1 from public.profiles where id = u2) then
    return false;
  end if;

  if private.is_blocked_between(u1, u2) then
    return false;
  end if;

  return exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and least(f.requester_id, f.addressee_id) = u1
      and greatest(f.requester_id, f.addressee_id) = u2
  );
end;
$$;

create or replace function private.can_view_avatar(p_owner_folder text, p_viewer_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  owner_uuid uuid;
  snap public.player_public_snapshots%rowtype;
begin
  if p_viewer_id is null or p_owner_folder is null then
    return false;
  end if;

  if p_owner_folder !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    return false;
  end if;

  owner_uuid := p_owner_folder::uuid;
  if owner_uuid = p_viewer_id then
    return true;
  end if;

  if private.is_blocked_between(owner_uuid, p_viewer_id) then
    return false;
  end if;

  select * into snap from public.player_public_snapshots where user_id = owner_uuid;
  if not found then
    return false;
  end if;

  if not (snap.hide_from_directory and snap.hide_from_public_rankings) then
    return true;
  end if;

  return exists (
    select 1 from public.friendships f
    where f.status in ('pending', 'accepted')
      and least(f.requester_id, f.addressee_id) = least(owner_uuid, p_viewer_id)
      and greatest(f.requester_id, f.addressee_id) = greatest(owner_uuid, p_viewer_id)
  );
end;
$$;

-- Concede EXECUTE mínimo apenas para helpers avaliados diretamente em políticas RLS
grant usage on schema private to authenticated;
grant execute on function private.is_blocked_between(uuid, uuid) to authenticated;
grant execute on function private.allows_friend_requests(uuid) to authenticated;
grant execute on function private.can_access_dm_channel(text, uuid) to authenticated;
grant execute on function private.can_view_avatar(text, uuid) to authenticated;

-- ============================================================================
-- 7. PROTEÇÃO DE PROGRESSÃO, INTEGRIDADE E SNAPSHOT NO SERVIDOR
-- ============================================================================

create or replace function private.guard_mission_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  allow_rpc boolean := current_setting('app.allow_progression_rpc', true) = 'on';
begin
  if tg_op = 'INSERT' then
    if not allow_rpc then
      new.logs := '{}'::text[];
    else
      select coalesce(array_agg(distinct d order by d), '{}'::text[])
      into new.logs
      from unnest(coalesce(new.logs, '{}'::text[])) as d
      where d ~ '^\d{4}-\d{2}-\d{2}$';
      if not new.repeat and coalesce(array_length(new.logs, 1), 0) > 1 then
        new.logs := array[new.logs[1]];
      end if;
    end if;
    return new;
  end if;

  if not allow_rpc then
    if new.logs is distinct from old.logs then
      raise exception 'Conclusões de missão devem ser registradas pela operação do servidor.';
    end if;
    if coalesce(array_length(old.logs, 1), 0) > 0 then
      if new.xp > old.xp or new.points > old.points or new.period <> old.period or new.repeat <> old.repeat then
        raise exception 'Não é permitido aumentar recompensas ou mudar recorrência de missão já concluída.';
      end if;
    end if;
  else
    select coalesce(array_agg(distinct d order by d), '{}'::text[])
    into new.logs
    from unnest(coalesce(new.logs, '{}'::text[])) as d
    where d ~ '^\d{4}-\d{2}-\d{2}$';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_missions_guard_write on public.missions;
create trigger trg_missions_guard_write
  before insert or update on public.missions
  for each row execute function private.guard_mission_write();

create or replace function private.guard_habit_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  allow_rpc boolean := current_setting('app.allow_progression_rpc', true) = 'on';
begin
  if tg_op = 'INSERT' then
    if not allow_rpc then
      new.logs := '{}'::text[];
    else
      select coalesce(array_agg(distinct d order by d), '{}'::text[])
      into new.logs
      from unnest(coalesce(new.logs, '{}'::text[])) as d
      where d ~ '^\d{4}-\d{2}-\d{2}$';
    end if;
    return new;
  end if;

  if not allow_rpc and new.logs is distinct from old.logs then
    raise exception 'Registros de hábito devem ser atualizados pela operação do servidor.';
  end if;

  select coalesce(array_agg(distinct d order by d), '{}'::text[])
  into new.logs
  from unnest(coalesce(new.logs, '{}'::text[])) as d
  where d ~ '^\d{4}-\d{2}-\d{2}$';

  return new;
end;
$$;

drop trigger if exists trg_habits_guard_write on public.habits;
create trigger trg_habits_guard_write
  before insert or update on public.habits
  for each row execute function private.guard_habit_write();

create or replace function private.guard_focus_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  allow_rpc boolean := current_setting('app.allow_progression_rpc', true) = 'on';
begin
  if not allow_rpc then
    if new.date < (current_date - 1) or new.date > (current_date + 1) then
      raise exception 'Data da sessão de foco fora da janela permitida.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_focus_guard_insert on public.focus_logs;
create trigger trg_focus_guard_insert
  before insert on public.focus_logs
  for each row execute function private.guard_focus_insert();

create or replace function private.guard_friendship_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := (select auth.uid());
begin
  if new.id <> old.id
     or new.requester_id <> old.requester_id
     or new.addressee_id <> old.addressee_id
     or new.created_at <> old.created_at then
    raise exception 'Identificadores da amizade não podem ser alterados.';
  end if;

  if old.status <> 'pending' or new.status not in ('accepted', 'declined') then
    raise exception 'Transição de status de amizade inválida.';
  end if;

  if caller_id is not null and caller_id <> old.addressee_id then
    raise exception 'Apenas o destinatário pode aceitar ou recusar a solicitação.';
  end if;

  if private.is_blocked_between(old.requester_id, old.addressee_id) then
    raise exception 'Operação bloqueada entre estes jogadores.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_friendships_guard_update on public.friendships;
create trigger trg_friendships_guard_update
  before update on public.friendships
  for each row execute function private.guard_friendship_update();

create or replace function private.guard_profile_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  allowed_titles text[];
begin
  if new.id <> old.id
     or new.created_at <> old.created_at
     or (
       current_setting('app.allow_progression_rpc', true) <> 'on'
       and new.first_seen_at <> old.first_seen_at
     ) then
    raise exception 'Campos de identidade imutáveis não podem ser alterados.';
  end if;

  select array_cat(
    array['Iniciante']::text[],
    coalesce(array_agg(
      case au.achievement_id
        when 'a1' then 'Desperto'
        when 'a2' then 'Caçador disciplinado'
        when 'a3' then 'Mente inabalável'
        when 'a4' then 'Guardião do ritual'
      end
    ), '{}'::text[])
  )
  into allowed_titles
  from public.achievement_unlocks au
  where au.user_id = new.id;

  if not (new.equipped_title = any(allowed_titles)) then
    raise exception 'Título ainda não desbloqueado pelo jogador.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_profiles_guard_update on public.profiles;
create trigger trg_profiles_guard_update
  before update on public.profiles
  for each row execute function private.guard_profile_update();

create or replace function private.recompute_player_snapshot(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  prof public.profiles%rowtype;
  v_total_xp integer := 0;
  v_weekly_xp integer := 0;
  v_monthly_xp integer := 0;
  v_level integer := 1;
  v_rank text := 'E';
  v_missions_completed integer := 0;
  v_focus_minutes integer := 0;
  v_active_days integer := 0;
  v_longest_streak integer := 0;
  v_week_start text;
  v_month_start text;
  v_today text;
  v_achievements jsonb := '[]'::jsonb;
  v_titles text[] := array['Iniciante']::text[];
  v_priv jsonb;
begin
  select * into prof from public.profiles where id = p_user_id;
  if not found then
    return;
  end if;

  v_today := to_char(current_date, 'YYYY-MM-DD');
  v_week_start := to_char(date_trunc('week', current_date)::date, 'YYYY-MM-DD');
  v_month_start := to_char(date_trunc('month', current_date)::date, 'YYYY-MM-DD');

  select
    coalesce(sum(m.xp * coalesce(array_length(m.logs, 1), 0)), 0),
    coalesce(sum(coalesce(array_length(m.logs, 1), 0)), 0),
    coalesce(sum(
      m.xp * (
        select count(*) from unnest(m.logs) d
        where d >= v_week_start and d <= v_today
      )
    ), 0),
    coalesce(sum(
      m.xp * (
        select count(*) from unnest(m.logs) d
        where d >= v_month_start and d <= v_today
      )
    ), 0)
  into v_total_xp, v_missions_completed, v_weekly_xp, v_monthly_xp
  from public.missions m
  where m.user_id = p_user_id;

  v_level := 1 + floor(greatest(0, v_total_xp) / 500.0)::integer;
  v_rank := case
    when v_level >= 21 then 'S'
    when v_level >= 15 then 'A'
    when v_level >= 10 then 'B'
    when v_level >= 6 then 'C'
    when v_level >= 3 then 'D'
    else 'E'
  end;

  select coalesce(round(sum(seconds) / 60.0), 0)::integer
  into v_focus_minutes
  from public.focus_logs
  where user_id = p_user_id;

  select count(distinct d)::integer
  into v_active_days
  from (
    select unnest(m.logs) as d from public.missions m where m.user_id = p_user_id
    union
    select unnest(h.logs) as d from public.habits h where h.user_id = p_user_id
    union
    select to_char(f.date, 'YYYY-MM-DD') as d from public.focus_logs f where f.user_id = p_user_id
  ) all_days;

  select coalesce(max(private.habit_streak(h.days, h.since, h.logs)), 0)::integer
  into v_longest_streak
  from public.habits h
  where h.user_id = p_user_id;

  select
    coalesce(jsonb_agg(
      jsonb_build_object(
        'id', au.achievement_id,
        'name', case au.achievement_id
          when 'a1' then 'Primeiro despertar'
          when 'a2' then 'Trinca de missões'
          when 'a3' then 'Mente inabalável'
          when 'a4' then 'Ritual de evolução'
        end,
        'description', case au.achievement_id
          when 'a1' then 'Conclua sua primeira missão.'
          when 'a2' then 'Conclua três missões diárias no mesmo dia.'
          when 'a3' then 'Acumule pelo menos 10 horas de foco.'
          when 'a4' then 'Alcance sete conclusões seguidas em um hábito.'
        end,
        'title', case au.achievement_id
          when 'a1' then 'Desperto'
          when 'a2' then 'Caçador disciplinado'
          when 'a3' then 'Mente inabalável'
          when 'a4' then 'Guardião do ritual'
        end,
        'unlockedAt', to_char(au.unlocked_at, 'YYYY-MM-DD')
      ) order by au.unlocked_at, au.achievement_id
    ), '[]'::jsonb),
    array(
      select distinct t from unnest(
        array_cat(
          array[prof.equipped_title]::text[],
          coalesce(array_agg(
            case au.achievement_id
              when 'a1' then 'Desperto'
              when 'a2' then 'Caçador disciplinado'
              when 'a3' then 'Mente inabalável'
              when 'a4' then 'Guardião do ritual'
            end
          ), '{}'::text[])
        )
      ) as t
    )
  into v_achievements, v_titles
  from public.achievement_unlocks au
  where au.user_id = p_user_id;

  v_priv := coalesce(prof.privacy, '{}'::jsonb);

  insert into public.player_public_snapshots (
    user_id, display_name, username, avatar_path, accent_hue,
    total_xp, weekly_xp, monthly_xp, level, rank,
    equipped_title, titles, achievements, stats, member_since,
    hide_from_directory, hide_from_public_rankings,
    show_xp_progress, show_achievements, show_titles, show_stats, allow_friend_requests,
    updated_at
  )
  values (
    prof.id, prof.display_name, prof.username, prof.avatar_path, prof.accent_hue,
    v_total_xp, v_weekly_xp, v_monthly_xp, v_level, v_rank,
    prof.equipped_title, v_titles, v_achievements,
    jsonb_build_object(
      'missionsCompleted', v_missions_completed,
      'focusMinutes', v_focus_minutes,
      'longestStreak', v_longest_streak,
      'activeDays', v_active_days,
      'memberSince', to_char(prof.first_seen_at, 'YYYY-MM-DD')
    ),
    prof.first_seen_at,
    coalesce((v_priv ->> 'hideFromDirectory')::boolean, false),
    coalesce((v_priv ->> 'hideFromPublicRankings')::boolean, false),
    coalesce((v_priv ->> 'showXpProgress')::boolean, true),
    coalesce((v_priv ->> 'showAchievements')::boolean, true),
    coalesce((v_priv ->> 'showTitles')::boolean, true),
    coalesce((v_priv ->> 'showStats')::boolean, true),
    coalesce((v_priv ->> 'allowFriendRequests')::boolean, true),
    now()
  )
  on conflict (user_id) do update set
    display_name = excluded.display_name,
    username = excluded.username,
    avatar_path = excluded.avatar_path,
    accent_hue = excluded.accent_hue,
    total_xp = excluded.total_xp,
    weekly_xp = excluded.weekly_xp,
    monthly_xp = excluded.monthly_xp,
    level = excluded.level,
    rank = excluded.rank,
    equipped_title = excluded.equipped_title,
    titles = excluded.titles,
    achievements = excluded.achievements,
    stats = excluded.stats,
    member_since = excluded.member_since,
    hide_from_directory = excluded.hide_from_directory,
    hide_from_public_rankings = excluded.hide_from_public_rankings,
    show_xp_progress = excluded.show_xp_progress,
    show_achievements = excluded.show_achievements,
    show_titles = excluded.show_titles,
    show_stats = excluded.show_stats,
    allow_friend_requests = excluded.allow_friend_requests,
    updated_at = now();
end;
$$;

create or replace function private.on_snapshot_source_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_user_id uuid;
begin
  if tg_table_name = 'profiles' then
    target_user_id := coalesce(new.id, old.id);
  else
    target_user_id := coalesce(new.user_id, old.user_id);
  end if;

  if target_user_id is not null then
    perform private.recompute_player_snapshot(target_user_id);
  end if;
  return null;
end;
$$;

drop trigger if exists trg_profiles_snapshot_sync on public.profiles;
create trigger trg_profiles_snapshot_sync
  after insert or update of display_name, username, avatar_path, accent_hue, equipped_title, privacy, first_seen_at
  on public.profiles
  for each row execute function private.on_snapshot_source_change();

drop trigger if exists trg_missions_snapshot_sync on public.missions;
create trigger trg_missions_snapshot_sync
  after insert or update or delete on public.missions
  for each row execute function private.on_snapshot_source_change();

drop trigger if exists trg_habits_snapshot_sync on public.habits;
create trigger trg_habits_snapshot_sync
  after insert or update or delete on public.habits
  for each row execute function private.on_snapshot_source_change();

drop trigger if exists trg_focus_snapshot_sync on public.focus_logs;
create trigger trg_focus_snapshot_sync
  after insert or delete on public.focus_logs
  for each row execute function private.on_snapshot_source_change();

drop trigger if exists trg_achievements_snapshot_sync on public.achievement_unlocks;
create trigger trg_achievements_snapshot_sync
  after insert or delete on public.achievement_unlocks
  for each row execute function private.on_snapshot_source_change();

-- ============================================================================
-- 8. PROVISIONAMENTO DE PERFIL NO CADASTRO (AUTH TRIGGER)
-- ============================================================================

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  raw_name text;
  raw_handle text;
  final_name text;
  final_handle text;
  suffix text;
  palette text[] := array['#37ceff', '#49e7bf', '#7b9cff', '#b388ff', '#38bdf8'];
  chosen_color text;
begin
  suffix := substr(replace(new.id::text, '-', ''), 1, 6);
  raw_name := trim(coalesce(new.raw_user_meta_data ->> 'display_name', ''));
  raw_handle := coalesce(new.raw_user_meta_data ->> 'username', '');

  final_name := case
    when char_length(raw_name) >= 2 then left(regexp_replace(raw_name, '\s+', ' ', 'g'), 42)
    else 'Jogador ' || suffix
  end;

  final_handle := private.normalize_handle(
    case when raw_handle <> '' then raw_handle else final_name end,
    '@jogador_' || suffix
  );

  chosen_color := palette[1 + (('x' || substr(replace(new.id::text, '-', ''), 1, 8))::bit(32)::bigint % 5)::integer];

  insert into public.profiles (id, display_name, username, accent_hue, first_seen_at)
  values (new.id, final_name, final_handle, chosen_color, current_date);

  insert into public.system_notices (user_id, client_id, title, detail, notice_group)
  values (
    new.id,
    'welcome-' || new.id::text,
    'Terminal sincronizado iniciado.',
    'Seus dados são salvos com segurança na nuvem e sincronizados entre dispositivos.',
    'Sistema'
  )
  on conflict (user_id, client_id) where client_id is not null do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ============================================================================
-- 9. OPERAÇÕES ATÔMICAS DE PROGRESSÃO E MIGRAÇÃO (RPCs CONTROLADAS)
-- ============================================================================

-- 9.1 Concluir ou desfazer conclusão de missão com bloqueio de linha
create or replace function public.toggle_mission_completion(
  p_mission_id uuid,
  p_date date default current_date
)
returns public.missions
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := (select auth.uid());
  v_mission public.missions%rowtype;
  v_week_start text;
  v_today_key text;
  v_done boolean;
  v_next_logs text[];
begin
  if caller_id is null then
    raise exception 'Autenticação obrigatória.';
  end if;

  if p_date < (current_date - 1) or p_date > (current_date + 1) then
    raise exception 'Data de conclusão fora da janela permitida.';
  end if;

  select * into v_mission
  from public.missions
  where id = p_mission_id and user_id = caller_id
  for update;

  if not found then
    raise exception 'Missão não encontrada.';
  end if;

  v_today_key := to_char(p_date, 'YYYY-MM-DD');
  v_week_start := to_char(date_trunc('week', p_date)::date, 'YYYY-MM-DD');

  if v_mission.repeat then
    if v_mission.period = 'Diária' then
      v_done := v_today_key = any(v_mission.logs);
    else
      v_done := exists (
        select 1 from unnest(v_mission.logs) d
        where d >= v_week_start and d <= v_today_key
      );
    end if;
  else
    v_done := coalesce(array_length(v_mission.logs, 1), 0) > 0;
  end if;

  if v_done then
    if not v_mission.repeat then
      v_next_logs := '{}'::text[];
    elsif v_mission.period = 'Diária' then
      select coalesce(array_agg(d), '{}'::text[])
      into v_next_logs
      from unnest(v_mission.logs) d
      where d <> v_today_key;
    else
      select coalesce(array_agg(d), '{}'::text[])
      into v_next_logs
      from unnest(v_mission.logs) d
      where d < v_week_start or d > v_today_key;
    end if;
  else
    v_next_logs := array_append(v_mission.logs, v_today_key);
  end if;

  perform set_config('app.allow_progression_rpc', 'on', true);

  update public.missions
  set logs = v_next_logs
  where id = p_mission_id and user_id = caller_id
  returning * into v_mission;

  return v_mission;
end;
$$;

revoke all on function public.toggle_mission_completion(uuid, date) from public, anon;
grant execute on function public.toggle_mission_completion(uuid, date) to authenticated;

-- 9.2 Marcar ou desmarcar hábito em uma data válida
create or replace function public.toggle_habit_log(
  p_habit_id uuid,
  p_date date
)
returns public.habits
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := (select auth.uid());
  v_habit public.habits%rowtype;
  v_key text;
  v_dow smallint;
  v_next_logs text[];
begin
  if caller_id is null then
    raise exception 'Autenticação obrigatória.';
  end if;

  if p_date > (current_date + 1) then
    raise exception 'Não é permitido registrar hábito em data futura.';
  end if;

  select * into v_habit
  from public.habits
  where id = p_habit_id and user_id = caller_id
  for update;

  if not found then
    raise exception 'Hábito não encontrado.';
  end if;

  if p_date < v_habit.since then
    raise exception 'Data anterior ao início do hábito.';
  end if;

  v_dow := extract(dow from p_date)::smallint;
  if not (v_dow = any(v_habit.days)) then
    raise exception 'Hábito não programado para este dia da semana.';
  end if;

  v_key := to_char(p_date, 'YYYY-MM-DD');

  if v_key = any(v_habit.logs) then
    select coalesce(array_agg(d), '{}'::text[])
    into v_next_logs
    from unnest(v_habit.logs) d
    where d <> v_key;
  else
    v_next_logs := array_append(v_habit.logs, v_key);
  end if;

  perform set_config('app.allow_progression_rpc', 'on', true);

  update public.habits
  set logs = v_next_logs
  where id = p_habit_id and user_id = caller_id
  returning * into v_habit;

  return v_habit;
end;
$$;

revoke all on function public.toggle_habit_log(uuid, date) from public, anon;
grant execute on function public.toggle_habit_log(uuid, date) to authenticated;

-- 9.3 Resgatar conquista validando critérios no servidor
create or replace function public.claim_achievement(
  p_achievement_id text,
  p_date date default current_date
)
returns public.achievement_unlocks
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := (select auth.uid());
  v_row public.achievement_unlocks%rowtype;
  v_total_logs integer;
  v_max_daily integer;
  v_focus_sec integer;
  v_has_streak boolean;
begin
  if caller_id is null then
    raise exception 'Autenticação obrigatória.';
  end if;

  if p_achievement_id not in ('a1', 'a2', 'a3', 'a4') then
    raise exception 'Conquista inválida.';
  end if;

  if p_date < (current_date - 1) or p_date > (current_date + 1) then
    raise exception 'Data inválida para resgate.';
  end if;

  perform 1 from public.profiles where id = caller_id for update;

  select * into v_row
  from public.achievement_unlocks
  where user_id = caller_id and achievement_id = p_achievement_id;

  if found then
    return v_row;
  end if;

  if p_achievement_id = 'a1' then
    select coalesce(sum(coalesce(array_length(logs, 1), 0)), 0)
    into v_total_logs from public.missions where user_id = caller_id;
    if v_total_logs < 1 then
      raise exception 'Critério da conquista a1 não atingido.';
    end if;
  elsif p_achievement_id = 'a2' then
    select coalesce(max(cnt), 0) into v_max_daily
    from (
      select d, count(*) as cnt
      from public.missions m, unnest(m.logs) as d
      where m.user_id = caller_id and m.period = 'Diária'
      group by d
    ) sub;
    if v_max_daily < 3 then
      raise exception 'Critério da conquista a2 não atingido.';
    end if;
  elsif p_achievement_id = 'a3' then
    select coalesce(sum(seconds), 0) into v_focus_sec
    from public.focus_logs where user_id = caller_id;
    if v_focus_sec < 36000 then
      raise exception 'Critério da conquista a3 não atingido.';
    end if;
  elsif p_achievement_id = 'a4' then
    select exists (
      select 1 from public.habits h
      where h.user_id = caller_id
        and private.habit_streak(h.days, h.since, h.logs) >= 7
    ) into v_has_streak;
    if not v_has_streak then
      raise exception 'Critério da conquista a4 não atingido.';
    end if;
  end if;

  insert into public.achievement_unlocks (user_id, achievement_id, unlocked_at)
  values (caller_id, p_achievement_id, p_date)
  on conflict (user_id, achievement_id) do nothing
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.claim_achievement(text, date) from public, anon;
grant execute on function public.claim_achievement(text, date) to authenticated;

-- 9.4 Distribuir pontos de atributo com bloqueio atômico contra gasto duplo
create or replace function public.distribute_attribute_points(
  p_allocations jsonb,
  p_date date default current_date
)
returns setof public.attribute_events
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := (select auth.uid());
  v_code text;
  v_qty integer;
  v_requested integer := 0;
  v_total_xp integer;
  v_level integer;
  v_mission_pts integer;
  v_used_pts integer;
  v_available integer;
  v_i integer;
  v_inserted public.attribute_events%rowtype;
begin
  if caller_id is null then
    raise exception 'Autenticação obrigatória.';
  end if;

  if p_date < (current_date - 1) or p_date > (current_date + 1) then
    raise exception 'Data inválida.';
  end if;

  perform 1 from public.profiles where id = caller_id for update;

  for v_code, v_qty in
    select key, (value)::integer
    from jsonb_each_text(coalesce(p_allocations, '{}'::jsonb))
  loop
    if v_code not in ('STR', 'INT', 'END', 'AGI', 'MAG') then
      raise exception 'Atributo inválido: %', v_code;
    end if;
    if v_qty < 0 or v_qty > 500 then
      raise exception 'Quantidade inválida para atributo %', v_code;
    end if;
    v_requested := v_requested + v_qty;
  end loop;

  if v_requested < 1 then
    raise exception 'Informe ao menos 1 ponto para distribuir.';
  end if;

  select
    coalesce(sum(xp * coalesce(array_length(logs, 1), 0)), 0),
    coalesce(sum(points * coalesce(array_length(logs, 1), 0)), 0)
  into v_total_xp, v_mission_pts
  from public.missions
  where user_id = caller_id;

  v_level := 1 + floor(greatest(0, v_total_xp) / 500.0)::integer;

  select count(*) into v_used_pts
  from public.attribute_events
  where user_id = caller_id;

  v_available := greatest(0, (v_level - 1) * 2 + v_mission_pts - v_used_pts);

  if v_requested > v_available then
    raise exception 'Pontos de atributo insuficientes (% disponíveis, % solicitados).', v_available, v_requested;
  end if;

  for v_code, v_qty in
    select key, (value)::integer
    from jsonb_each_text(p_allocations)
    where (value)::integer > 0
  loop
    for v_i in 1..v_qty loop
      insert into public.attribute_events (user_id, code, date)
      values (caller_id, v_code, p_date)
      returning * into v_inserted;
      return next v_inserted;
    end loop;
  end loop;
end;
$$;

revoke all on function public.distribute_attribute_points(jsonb, date) from public, anon;
grant execute on function public.distribute_attribute_points(jsonb, date) to authenticated;

-- 9.5 Resgatar recompensa com verificação atômica de saldo
create or replace function public.redeem_reward(
  p_reward_id uuid,
  p_date date default current_date
)
returns public.reward_redemptions
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := (select auth.uid());
  v_reward public.rewards%rowtype;
  v_earned integer;
  v_spent integer;
  v_redemption public.reward_redemptions%rowtype;
begin
  if caller_id is null then
    raise exception 'Autenticação obrigatória.';
  end if;

  if p_date < (current_date - 1) or p_date > (current_date + 1) then
    raise exception 'Data inválida.';
  end if;

  perform 1 from public.profiles where id = caller_id for update;

  select * into v_reward
  from public.rewards
  where id = p_reward_id and user_id = caller_id;

  if not found then
    raise exception 'Recompensa não encontrada.';
  end if;

  select coalesce(sum(
    case achievement_id
      when 'a1' then 2
      when 'a2' then 3
      when 'a3' then 4
      when 'a4' then 3
      else 0
    end
  ), 0) into v_earned
  from public.achievement_unlocks
  where user_id = caller_id;

  select coalesce(sum(cost), 0) into v_spent
  from public.reward_redemptions
  where user_id = caller_id;

  if (v_earned - v_spent) < v_reward.cost then
    raise exception 'Saldo de recompensas insuficiente.';
  end if;

  insert into public.reward_redemptions (user_id, name, cost, date)
  values (caller_id, v_reward.name, v_reward.cost, p_date)
  returning * into v_redemption;

  return v_redemption;
end;
$$;

revoke all on function public.redeem_reward(uuid, date) from public, anon;
grant execute on function public.redeem_reward(uuid, date) to authenticated;

-- 9.6 Importação / Migração segura de backup JSON ou dados locais
create or replace function public.import_ascend_backup(
  p_payload jsonb,
  p_mode text default 'merge'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := (select auth.uid());
  v_profile public.profiles%rowtype;
  v_existing_ops integer;
  v_meta jsonb := coalesce(p_payload -> 'meta', '{}'::jsonb);
  v_cols jsonb := coalesce(p_payload -> 'collections', '{}'::jsonb);
  v_meta_updated timestamptz;
  v_first_seen date;
  v_mission_map jsonb := '{}'::jsonb;
  v_item jsonb;
  v_client_id text;
  v_new_id uuid;
  v_links text[];
  v_link text;
  v_mapped_links text[];
  v_total_xp integer;
  v_level integer;
  v_mission_pts integer;
  v_used_pts integer;
  v_available_pts integer;
  v_earned_bal integer;
  v_spent_bal integer;
  v_ach_key text;
  v_ach_date text;
  v_total_logs integer;
  v_max_daily integer;
  v_focus_sec integer;
  v_has_streak boolean;
  v_counts jsonb;
begin
  if caller_id is null then
    raise exception 'Autenticação obrigatória.';
  end if;

  if p_mode not in ('merge', 'replace') then
    raise exception 'Modo de importação inválido.';
  end if;

  select * into v_profile from public.profiles where id = caller_id for update;
  if not found then
    raise exception 'Perfil não encontrado.';
  end if;

  perform set_config('app.allow_progression_rpc', 'on', true);

  if p_mode = 'replace' then
    delete from public.reward_redemptions where user_id = caller_id;
    delete from public.attribute_events where user_id = caller_id;
    delete from public.achievement_unlocks where user_id = caller_id;
    delete from public.focus_logs where user_id = caller_id;
    delete from public.goals where user_id = caller_id;
    delete from public.habits where user_id = caller_id;
    delete from public.rewards where user_id = caller_id;
    delete from public.missions where user_id = caller_id;
    delete from public.system_notices where user_id = caller_id;
  end if;

  -- Verifica se já havia dados na nuvem e se os metadados locais são mais recentes
  select count(*) into v_existing_ops from (
    select 1 from public.missions where user_id = caller_id
    union all
    select 1 from public.habits where user_id = caller_id
    union all
    select 1 from public.goals where user_id = caller_id
    union all
    select 1 from public.focus_logs where user_id = caller_id
  ) existing;

  begin
    v_meta_updated := (v_meta ->> 'updatedAt')::timestamptz;
  exception when others then
    v_meta_updated := null;
  end;

  begin
    v_first_seen := (v_meta ->> 'firstSeenAt')::date;
  exception when others then
    v_first_seen := v_profile.first_seen_at;
  end;

  if p_mode = 'replace' or v_existing_ops = 0 or (v_meta_updated is not null and v_meta_updated > v_profile.updated_at) then
    update public.profiles
    set
      alerts = coalesce((v_meta -> 'profile' ->> 'alerts')::boolean, alerts),
      reminder = case
        when coalesce(v_meta -> 'profile' ->> 'reminder', '') ~ '^\d{2}:\d{2}$'
          then v_meta -> 'profile' ->> 'reminder'
        else reminder
      end,
      motion = coalesce((v_meta -> 'profile' ->> 'motion')::boolean, motion),
      first_seen_at = least(first_seen_at, coalesce(v_first_seen, first_seen_at)),
      privacy = case
        when jsonb_typeof(v_meta -> 'privacy') = 'object' then privacy || (v_meta -> 'privacy')
        else privacy
      end
    where id = caller_id;
  end if;

  -- 1. Missões (deduplicadas por client_id) e mapeamento de IDs para objetivos
  for v_item in select * from jsonb_array_elements(coalesce(v_cols -> 'missions', '[]'::jsonb)) loop
    v_client_id := left(trim(coalesce(v_item ->> 'id', '')), 80);
    if v_client_id = '' or trim(coalesce(v_item ->> 'name', '')) = '' then
      continue;
    end if;

    select id into v_new_id
    from public.missions
    where user_id = caller_id and client_id = v_client_id;

    if not found then
      insert into public.missions (
        user_id, client_id, name, category, difficulty, period,
        deadline, xp, points, repeat, icon, logs
      )
      values (
        caller_id,
        v_client_id,
        left(trim(v_item ->> 'name'), 80),
        left(coalesce(nullif(trim(v_item ->> 'category'), ''), 'Pessoal'), 40),
        left(coalesce(nullif(trim(v_item ->> 'difficulty'), ''), 'Fácil'), 40),
        case when v_item ->> 'period' = 'Semanal' then 'Semanal' else 'Diária' end,
        coalesce(nullif(v_item ->> 'deadline', '')::date, current_date),
        least(5000, greatest(0, coalesce((v_item ->> 'xp')::integer, 50))),
        least(20, greatest(0, coalesce((v_item ->> 'points')::integer, 0))),
        coalesce((v_item ->> 'repeat')::boolean, false),
        left(coalesce(nullif(trim(v_item ->> 'icon'), ''), 'target'), 30),
        array(
          select distinct d
          from jsonb_array_elements_text(coalesce(v_item -> 'logs', '[]'::jsonb)) as d
          where d ~ '^\d{4}-\d{2}-\d{2}$'
        )
      )
      returning id into v_new_id;
    end if;

    v_mission_map := v_mission_map || jsonb_build_object(v_client_id, v_new_id::text);
  end loop;

  -- 2. Objetivos (traduzindo links antigos para os novos UUIDs das missões)
  for v_item in select * from jsonb_array_elements(coalesce(v_cols -> 'goals', '[]'::jsonb)) loop
    v_client_id := left(trim(coalesce(v_item ->> 'id', '')), 80);
    if v_client_id = '' or trim(coalesce(v_item ->> 'name', '')) = '' then
      continue;
    end if;

    v_mapped_links := '{}'::text[];
    for v_link in select * from jsonb_array_elements_text(coalesce(v_item -> 'links', '[]'::jsonb)) loop
      if v_mission_map ? v_link then
        v_mapped_links := array_append(v_mapped_links, v_mission_map ->> v_link);
      elsif v_link ~ '^[0-9a-fA-F-]{36}$' then
        v_mapped_links := array_append(v_mapped_links, v_link);
      end if;
    end loop;

    insert into public.goals (user_id, client_id, name, description, deadline, links)
    values (
      caller_id,
      v_client_id,
      left(trim(v_item ->> 'name'), 80),
      left(coalesce(v_item ->> 'description', ''), 400),
      coalesce(nullif(v_item ->> 'deadline', '')::date, current_date),
      coalesce((select array_agg(distinct x) from unnest(v_mapped_links) x), '{}'::text[])
    )
    on conflict (user_id, client_id) where client_id is not null do nothing;
  end loop;

  -- 3. Hábitos
  for v_item in select * from jsonb_array_elements(coalesce(v_cols -> 'habits', '[]'::jsonb)) loop
    v_client_id := left(trim(coalesce(v_item ->> 'id', '')), 80);
    if v_client_id = '' or trim(coalesce(v_item ->> 'name', '')) = '' then
      continue;
    end if;

    insert into public.habits (user_id, client_id, name, time, days, since, logs)
    values (
      caller_id,
      v_client_id,
      left(trim(v_item ->> 'name'), 80),
      case when coalesce(v_item ->> 'time', '') ~ '^\d{2}:\d{2}$' then v_item ->> 'time' else '07:00' end,
      coalesce(
        (select array_agg(distinct d::smallint)
         from jsonb_array_elements_text(coalesce(v_item -> 'days', '[]'::jsonb)) as d
         where d ~ '^[0-6]$'),
        array[0, 1, 2, 3, 4, 5, 6]::smallint[]
      ),
      coalesce(nullif(v_item ->> 'since', '')::date, current_date),
      array(
        select distinct d
        from jsonb_array_elements_text(coalesce(v_item -> 'logs', '[]'::jsonb)) as d
        where d ~ '^\d{4}-\d{2}-\d{2}$'
      )
    )
    on conflict (user_id, client_id) where client_id is not null do nothing;
  end loop;

  -- 4. Recompensas
  for v_item in select * from jsonb_array_elements(coalesce(v_cols -> 'rewards', '[]'::jsonb)) loop
    v_client_id := left(trim(coalesce(v_item ->> 'id', '')), 80);
    if v_client_id = '' or trim(coalesce(v_item ->> 'name', '')) = '' then
      continue;
    end if;

    insert into public.rewards (user_id, client_id, name, description, cost)
    values (
      caller_id,
      v_client_id,
      left(trim(v_item ->> 'name'), 80),
      left(coalesce(v_item ->> 'description', ''), 300),
      least(999, greatest(1, coalesce((v_item ->> 'cost')::integer, 1)))
    )
    on conflict (user_id, client_id) where client_id is not null do nothing;
  end loop;

  -- 5. Registros de foco
  for v_item in select * from jsonb_array_elements(coalesce(v_cols -> 'focus', '[]'::jsonb)) loop
    v_client_id := left(trim(coalesce(v_item ->> 'id', '')), 80);
    if v_client_id = '' then
      continue;
    end if;

    insert into public.focus_logs (user_id, client_id, category, mode, seconds, date)
    values (
      caller_id,
      v_client_id,
      left(coalesce(nullif(trim(v_item ->> 'category'), ''), 'Produtividade'), 40),
      case
        when v_item ->> 'mode' in ('Cronômetro', 'Contagem regressiva', 'Pomodoro')
          then v_item ->> 'mode'
        else 'Cronômetro'
      end,
      least(86400, greatest(1, coalesce((v_item ->> 'seconds')::integer, 60))),
      coalesce(nullif(v_item ->> 'date', '')::date, current_date)
    )
    on conflict (user_id, client_id) where client_id is not null do nothing;
  end loop;

  -- 6. Conquistas (validando critérios reais após inserir missões/hábitos/foco)
  for v_ach_key, v_ach_date in
    select key, value from jsonb_each_text(coalesce(v_cols -> 'achievementHistory', '{}'::jsonb))
  loop
    if v_ach_key not in ('a1', 'a2', 'a3', 'a4') or v_ach_date !~ '^\d{4}-\d{2}-\d{2}$' then
      continue;
    end if;

    if v_ach_key = 'a1' then
      select coalesce(sum(coalesce(array_length(logs, 1), 0)), 0) into v_total_logs
      from public.missions where user_id = caller_id;
      continue when v_total_logs < 1;
    elsif v_ach_key = 'a2' then
      select coalesce(max(cnt), 0) into v_max_daily
      from (
        select d, count(*) as cnt
        from public.missions m, unnest(m.logs) as d
        where m.user_id = caller_id and m.period = 'Diária'
        group by d
      ) sub;
      continue when v_max_daily < 3;
    elsif v_ach_key = 'a3' then
      select coalesce(sum(seconds), 0) into v_focus_sec
      from public.focus_logs where user_id = caller_id;
      continue when v_focus_sec < 36000;
    elsif v_ach_key = 'a4' then
      select exists (
        select 1 from public.habits h
        where h.user_id = caller_id
          and private.habit_streak(h.days, h.since, h.logs) >= 7
      ) into v_has_streak;
      continue when not v_has_streak;
    end if;

    insert into public.achievement_unlocks (user_id, achievement_id, unlocked_at)
    values (caller_id, v_ach_key, v_ach_date::date)
    on conflict (user_id, achievement_id) do nothing;
  end loop;

  -- 7. Eventos de atributos (limitados ao saldo real e sem duplicar na repetição)
  select
    coalesce(sum(xp * coalesce(array_length(logs, 1), 0)), 0),
    coalesce(sum(points * coalesce(array_length(logs, 1), 0)), 0)
  into v_total_xp, v_mission_pts
  from public.missions where user_id = caller_id;
  v_level := 1 + floor(greatest(0, v_total_xp) / 500.0)::integer;

  select count(*) into v_used_pts from public.attribute_events where user_id = caller_id;
  v_available_pts := greatest(0, (v_level - 1) * 2 + v_mission_pts - v_used_pts);

  if v_used_pts = 0 or p_mode = 'replace' then
    for v_item in select * from jsonb_array_elements(coalesce(v_cols -> 'events', '[]'::jsonb)) loop
      exit when v_available_pts <= 0;
      if (v_item ->> 'code') in ('STR', 'INT', 'END', 'AGI', 'MAG') then
        insert into public.attribute_events (user_id, code, date)
        values (
          caller_id,
          v_item ->> 'code',
          coalesce(nullif(v_item ->> 'date', '')::date, current_date)
        );
        v_available_pts := v_available_pts - 1;
      end if;
    end loop;
  end if;

  -- 8. Resgates de recompensas (validando saldo real)
  select coalesce(sum(
    case achievement_id when 'a1' then 2 when 'a2' then 3 when 'a3' then 4 when 'a4' then 3 else 0 end
  ), 0) into v_earned_bal
  from public.achievement_unlocks where user_id = caller_id;

  for v_item in select * from jsonb_array_elements(coalesce(v_cols -> 'redemptions', '[]'::jsonb)) loop
    v_client_id := left(trim(coalesce(v_item ->> 'id', '')), 80);
    if v_client_id = '' or trim(coalesce(v_item ->> 'name', '')) = '' then
      continue;
    end if;

    select coalesce(sum(cost), 0) into v_spent_bal from public.reward_redemptions where user_id = caller_id;
    continue when (v_earned_bal - v_spent_bal) < least(999, greatest(1, coalesce((v_item ->> 'cost')::integer, 1)));

    insert into public.reward_redemptions (user_id, client_id, name, cost, date)
    values (
      caller_id,
      v_client_id,
      left(trim(v_item ->> 'name'), 80),
      least(999, greatest(1, coalesce((v_item ->> 'cost')::integer, 1))),
      coalesce(nullif(v_item ->> 'date', '')::date, current_date)
    )
    on conflict (user_id, client_id) where client_id is not null do nothing;
  end loop;

  -- 9. Notificações (até 40 mais recentes)
  for v_item in select * from jsonb_array_elements(coalesce(v_cols -> 'messages', '[]'::jsonb)) loop
    v_client_id := left(trim(coalesce(v_item ->> 'id', '')), 80);
    if v_client_id = '' or trim(coalesce(v_item ->> 'title', '')) = '' then
      continue;
    end if;

    insert into public.system_notices (
      user_id, client_id, title, detail, notice_group, xp, points, read, created_at
    )
    values (
      caller_id,
      v_client_id,
      left(trim(v_item ->> 'title'), 160),
      case when v_item ? 'detail' then left(v_item ->> 'detail', 240) else null end,
      case
        when v_item ->> 'group' in ('Missões', 'Conquistas', 'Lembretes', 'Progressão', 'Comunidade', 'Sistema')
          then v_item ->> 'group'
        else 'Sistema'
      end,
      case when (v_item ->> 'xp') ~ '^\d+$' then (v_item ->> 'xp')::integer else null end,
      case when (v_item ->> 'points') ~ '^\d+$' then (v_item ->> 'points')::integer else null end,
      coalesce((v_item ->> 'read')::boolean, false),
      case
        when (v_item ->> 'time') ~ '^\d+$'
          then to_timestamp(((v_item ->> 'time')::bigint) / 1000.0)
        else now()
      end
    )
    on conflict (user_id, client_id) where client_id is not null do nothing;
  end loop;

  -- 10. Título equipado válido
  if coalesce(v_meta ->> 'title', '') <> '' then
    begin
      update public.profiles
      set equipped_title = left(trim(v_meta ->> 'title'), 48)
      where id = caller_id;
    exception when others then
      null;
    end;
  end if;

  perform private.recompute_player_snapshot(caller_id);

  select jsonb_build_object(
    'missions', (select count(*) from public.missions where user_id = caller_id),
    'goals', (select count(*) from public.goals where user_id = caller_id),
    'habits', (select count(*) from public.habits where user_id = caller_id),
    'rewards', (select count(*) from public.rewards where user_id = caller_id),
    'focus_logs', (select count(*) from public.focus_logs where user_id = caller_id),
    'attribute_events', (select count(*) from public.attribute_events where user_id = caller_id),
    'achievement_unlocks', (select count(*) from public.achievement_unlocks where user_id = caller_id),
    'reward_redemptions', (select count(*) from public.reward_redemptions where user_id = caller_id),
    'system_notices', (select count(*) from public.system_notices where user_id = caller_id)
  ) into v_counts;

  return v_counts;
end;
$$;

revoke all on function public.import_ascend_backup(jsonb, text) from public, anon;
grant execute on function public.import_ascend_backup(jsonb, text) to authenticated;

-- 9.7 Reset seguro do progresso do próprio jogador (sem apagar a conta Auth)
create or replace function public.reset_player_progress()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := (select auth.uid());
begin
  if caller_id is null then
    raise exception 'Autenticação obrigatória.';
  end if;

  perform 1 from public.profiles where id = caller_id for update;

  delete from public.reward_redemptions where user_id = caller_id;
  delete from public.attribute_events where user_id = caller_id;
  delete from public.achievement_unlocks where user_id = caller_id;
  delete from public.focus_logs where user_id = caller_id;
  delete from public.goals where user_id = caller_id;
  delete from public.habits where user_id = caller_id;
  delete from public.rewards where user_id = caller_id;
  delete from public.missions where user_id = caller_id;
  delete from public.system_notices where user_id = caller_id;

  update public.profiles
  set equipped_title = 'Iniciante'
  where id = caller_id;

  perform private.recompute_player_snapshot(caller_id);
end;
$$;

revoke all on function public.reset_player_progress() from public, anon;
grant execute on function public.reset_player_progress() to authenticated;

-- ============================================================================
-- 10. RPCs PÚBLICAS DE IDENTIDADE, COMUNIDADE E RATE LIMIT
-- ============================================================================

create or replace function public.check_identity_available(
  p_display_name text,
  p_username text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := (select auth.uid());
  clean_name text;
  clean_handle text;
  name_taken boolean := false;
  handle_taken boolean := false;
begin
  clean_name := left(regexp_replace(trim(coalesce(p_display_name, '')), '\s+', ' ', 'g'), 42);
  clean_handle := private.normalize_handle(
    case when trim(coalesce(p_username, '')) <> '' then p_username else clean_name end,
    ''
  );

  if char_length(clean_name) >= 2 then
    select exists (
      select 1 from public.profiles
      where lower(display_name) = lower(clean_name)
        and (caller_id is null or id <> caller_id)
    ) into name_taken;
  end if;

  if clean_handle <> '' then
    select exists (
      select 1 from public.profiles
      where lower(username) = lower(clean_handle)
        and (caller_id is null or id <> caller_id)
    ) into handle_taken;
  end if;

  return jsonb_build_object(
    'available', (char_length(clean_name) >= 2) and (clean_handle <> '') and (not name_taken) and (not handle_taken),
    'display_name_taken', name_taken,
    'username_taken', handle_taken,
    'normalized_username', clean_handle
  );
end;
$$;

revoke all on function public.check_identity_available(text, text) from public;
grant execute on function public.check_identity_available(text, text) to anon, authenticated;

create or replace function public.get_community_players()
returns table (
  user_id uuid,
  display_name text,
  username text,
  avatar_path text,
  accent_hue text,
  total_xp integer,
  weekly_xp integer,
  monthly_xp integer,
  level integer,
  rank text,
  equipped_title text,
  titles text[],
  achievements jsonb,
  stats jsonb,
  member_since date,
  hide_from_directory boolean,
  hide_from_public_rankings boolean,
  show_xp_progress boolean,
  show_achievements boolean,
  show_titles boolean,
  show_stats boolean,
  allow_friend_requests boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := (select auth.uid());
begin
  if caller_id is null then
    raise exception 'Autenticação obrigatória.';
  end if;

  return query
  select
    s.user_id,
    s.display_name,
    s.username,
    case
      when s.user_id = caller_id or not exists (
        select 1 from public.user_blocks b
        where b.blocker_id = caller_id and b.blocked_id = s.user_id
      ) then s.avatar_path
      else ''
    end,
    s.accent_hue,
    case when s.user_id = caller_id or s.show_xp_progress then s.total_xp else null end,
    case when s.user_id = caller_id or s.show_xp_progress then s.weekly_xp else null end,
    case when s.user_id = caller_id or s.show_xp_progress then s.monthly_xp else null end,
    case when s.user_id = caller_id or s.show_xp_progress then s.level else null end,
    case when s.user_id = caller_id or s.show_xp_progress then s.rank else null end,
    case when s.user_id = caller_id or s.show_titles then s.equipped_title else null end,
    case when s.user_id = caller_id or s.show_titles then s.titles else '{}'::text[] end,
    case when s.user_id = caller_id or s.show_achievements then s.achievements else '[]'::jsonb end,
    case when s.user_id = caller_id or s.show_stats then s.stats else '{}'::jsonb end,
    case when s.user_id = caller_id or s.show_stats then s.member_since else null end,
    s.hide_from_directory,
    s.hide_from_public_rankings,
    s.show_xp_progress,
    s.show_achievements,
    s.show_titles,
    s.show_stats,
    s.allow_friend_requests
  from public.player_public_snapshots s
  where
    not exists (
      select 1 from public.user_blocks b
      where b.blocker_id = s.user_id and b.blocked_id = caller_id
    )
    and (
      s.user_id = caller_id
      or not (s.hide_from_directory and s.hide_from_public_rankings)
      or exists (
        select 1 from public.friendships f
        where f.status in ('pending', 'accepted')
          and least(f.requester_id, f.addressee_id) = least(caller_id, s.user_id)
          and greatest(f.requester_id, f.addressee_id) = greatest(caller_id, s.user_id)
      )
      or exists (
        select 1 from public.user_blocks b
        where b.blocker_id = caller_id and b.blocked_id = s.user_id
      )
    );
end;
$$;

revoke all on function public.get_community_players() from public, anon;
grant execute on function public.get_community_players() to authenticated;

-- Rate limit exclusivo para Edge Function (service_role only)
create or replace function public.check_login_rate_limit(
  p_key text,
  p_action text default 'check'
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row private.login_attempts%rowtype;
  v_now timestamptz := now();
begin
  if p_key is null or char_length(p_key) = 0 then
    return true;
  end if;

  if p_action = 'reset' then
    delete from private.login_attempts where attempt_key = p_key;
    return true;
  end if;

  select * into v_row from private.login_attempts where attempt_key = p_key for update;

  if not found then
    if p_action = 'fail' then
      insert into private.login_attempts (attempt_key, failures, window_started_at, locked_until)
      values (p_key, 1, v_now, null);
    end if;
    return true;
  end if;

  if v_row.locked_until is not null and v_row.locked_until > v_now then
    return false;
  end if;

  if v_row.window_started_at < (v_now - interval '15 minutes') then
    if p_action = 'fail' then
      update private.login_attempts
      set failures = 1, window_started_at = v_now, locked_until = null
      where attempt_key = p_key;
    else
      delete from private.login_attempts where attempt_key = p_key;
    end if;
    return true;
  end if;

  if p_action = 'fail' then
    update private.login_attempts
    set
      failures = failures + 1,
      locked_until = case when failures + 1 >= 10 then v_now + interval '15 minutes' else null end
    where attempt_key = p_key;
    return (v_row.failures + 1) < 10;
  end if;

  return v_row.failures < 10;
end;
$$;

revoke all on function public.check_login_rate_limit(text, text) from public, anon, authenticated;
grant execute on function public.check_login_rate_limit(text, text) to service_role;

-- ============================================================================
-- 11. PERMISSÕES E ROW LEVEL SECURITY (RLS)
-- ============================================================================

revoke all on all tables in schema public from anon;

-- profiles (sem INSERT/DELETE direto pelo cliente; criação via trigger, exclusão via Edge Function)
alter table public.profiles enable row level security;
drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;

create policy "profiles_select_own" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- player_public_snapshots (leitura direta apenas própria; escrita exclusiva via triggers)
alter table public.player_public_snapshots enable row level security;
drop policy if exists "snapshots_select_own" on public.player_public_snapshots;

create policy "snapshots_select_own" on public.player_public_snapshots
  for select to authenticated using ((select auth.uid()) = user_id);

-- missions
alter table public.missions enable row level security;
drop policy if exists "missions_select_own" on public.missions;
drop policy if exists "missions_insert_own" on public.missions;
drop policy if exists "missions_update_own" on public.missions;
drop policy if exists "missions_delete_own" on public.missions;

create policy "missions_select_own" on public.missions for select to authenticated using ((select auth.uid()) = user_id);
create policy "missions_insert_own" on public.missions for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "missions_update_own" on public.missions for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "missions_delete_own" on public.missions for delete to authenticated using ((select auth.uid()) = user_id);

-- goals
alter table public.goals enable row level security;
drop policy if exists "goals_select_own" on public.goals;
drop policy if exists "goals_insert_own" on public.goals;
drop policy if exists "goals_update_own" on public.goals;
drop policy if exists "goals_delete_own" on public.goals;

create policy "goals_select_own" on public.goals for select to authenticated using ((select auth.uid()) = user_id);
create policy "goals_insert_own" on public.goals for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "goals_update_own" on public.goals for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "goals_delete_own" on public.goals for delete to authenticated using ((select auth.uid()) = user_id);

-- habits
alter table public.habits enable row level security;
drop policy if exists "habits_select_own" on public.habits;
drop policy if exists "habits_insert_own" on public.habits;
drop policy if exists "habits_update_own" on public.habits;
drop policy if exists "habits_delete_own" on public.habits;

create policy "habits_select_own" on public.habits for select to authenticated using ((select auth.uid()) = user_id);
create policy "habits_insert_own" on public.habits for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "habits_update_own" on public.habits for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "habits_delete_own" on public.habits for delete to authenticated using ((select auth.uid()) = user_id);

-- rewards
alter table public.rewards enable row level security;
drop policy if exists "rewards_select_own" on public.rewards;
drop policy if exists "rewards_insert_own" on public.rewards;
drop policy if exists "rewards_update_own" on public.rewards;
drop policy if exists "rewards_delete_own" on public.rewards;

create policy "rewards_select_own" on public.rewards for select to authenticated using ((select auth.uid()) = user_id);
create policy "rewards_insert_own" on public.rewards for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "rewards_update_own" on public.rewards for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "rewards_delete_own" on public.rewards for delete to authenticated using ((select auth.uid()) = user_id);

-- reward_redemptions (leitura própria; escrita exclusiva via RPCs redeem_reward / import / reset)
alter table public.reward_redemptions enable row level security;
drop policy if exists "redemptions_select_own" on public.reward_redemptions;

create policy "redemptions_select_own" on public.reward_redemptions
  for select to authenticated using ((select auth.uid()) = user_id);

-- focus_logs
alter table public.focus_logs enable row level security;
drop policy if exists "focus_logs_select_own" on public.focus_logs;
drop policy if exists "focus_logs_insert_own" on public.focus_logs;

create policy "focus_logs_select_own" on public.focus_logs for select to authenticated using ((select auth.uid()) = user_id);
create policy "focus_logs_insert_own" on public.focus_logs for insert to authenticated with check ((select auth.uid()) = user_id);

-- attribute_events (leitura própria; escrita exclusiva via RPCs distribute_attribute_points / import / reset)
alter table public.attribute_events enable row level security;
drop policy if exists "attribute_events_select_own" on public.attribute_events;

create policy "attribute_events_select_own" on public.attribute_events
  for select to authenticated using ((select auth.uid()) = user_id);

-- achievement_unlocks (leitura própria; escrita exclusiva via RPCs claim_achievement / import / reset)
alter table public.achievement_unlocks enable row level security;
drop policy if exists "achievement_unlocks_select_own" on public.achievement_unlocks;

create policy "achievement_unlocks_select_own" on public.achievement_unlocks
  for select to authenticated using ((select auth.uid()) = user_id);

-- system_notices
alter table public.system_notices enable row level security;
drop policy if exists "system_notices_select_own" on public.system_notices;
drop policy if exists "system_notices_insert_own" on public.system_notices;
drop policy if exists "system_notices_update_own" on public.system_notices;
drop policy if exists "system_notices_delete_own" on public.system_notices;

create policy "system_notices_select_own" on public.system_notices for select to authenticated using ((select auth.uid()) = user_id);
create policy "system_notices_insert_own" on public.system_notices for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "system_notices_update_own" on public.system_notices for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "system_notices_delete_own" on public.system_notices for delete to authenticated using ((select auth.uid()) = user_id);

-- friendships
alter table public.friendships enable row level security;
drop policy if exists "friendships_select_participant" on public.friendships;
drop policy if exists "friendships_insert_requester" on public.friendships;
drop policy if exists "friendships_update_addressee" on public.friendships;
drop policy if exists "friendships_delete_participant" on public.friendships;

create policy "friendships_select_participant" on public.friendships
  for select to authenticated
  using ((select auth.uid()) in (requester_id, addressee_id));

create policy "friendships_insert_requester" on public.friendships
  for insert to authenticated
  with check (
    (select auth.uid()) = requester_id
    and requester_id <> addressee_id
    and status = 'pending'
    and private.allows_friend_requests(addressee_id)
    and not private.is_blocked_between(requester_id, addressee_id)
  );

create policy "friendships_update_addressee" on public.friendships
  for update to authenticated
  using ((select auth.uid()) = addressee_id and status = 'pending')
  with check ((select auth.uid()) = addressee_id and status in ('accepted', 'declined'));

create policy "friendships_delete_participant" on public.friendships
  for delete to authenticated
  using ((select auth.uid()) in (requester_id, addressee_id));

-- user_blocks
alter table public.user_blocks enable row level security;
drop policy if exists "user_blocks_select_own" on public.user_blocks;
drop policy if exists "user_blocks_insert_own" on public.user_blocks;
drop policy if exists "user_blocks_delete_own" on public.user_blocks;

create policy "user_blocks_select_own" on public.user_blocks for select to authenticated using ((select auth.uid()) = blocker_id);
create policy "user_blocks_insert_own" on public.user_blocks for insert to authenticated with check ((select auth.uid()) = blocker_id);
create policy "user_blocks_delete_own" on public.user_blocks for delete to authenticated using ((select auth.uid()) = blocker_id);

-- community_reports
alter table public.community_reports enable row level security;
drop policy if exists "community_reports_select_own" on public.community_reports;
drop policy if exists "community_reports_insert_own" on public.community_reports;

create policy "community_reports_select_own" on public.community_reports for select to authenticated using ((select auth.uid()) = reporter_id);
create policy "community_reports_insert_own" on public.community_reports for insert to authenticated with check ((select auth.uid()) = reporter_id);

-- chat_messages
alter table public.chat_messages enable row level security;
drop policy if exists "chat_messages_select_visible" on public.chat_messages;
drop policy if exists "chat_messages_insert_sender" on public.chat_messages;
drop policy if exists "chat_messages_delete_sender" on public.chat_messages;

create policy "chat_messages_select_visible" on public.chat_messages
  for select to authenticated
  using (
    (
      channel_id = 'geral'
      or private.can_access_dm_channel(channel_id, (select auth.uid()))
    )
    and not private.is_blocked_between((select auth.uid()), sender_id)
  );

create policy "chat_messages_insert_sender" on public.chat_messages
  for insert to authenticated
  with check (
    (select auth.uid()) = sender_id
    and (
      channel_id = 'geral'
      or private.can_access_dm_channel(channel_id, (select auth.uid()))
    )
  );

create policy "chat_messages_delete_sender" on public.chat_messages
  for delete to authenticated
  using ((select auth.uid()) = sender_id);

-- chat_channel_clears
alter table public.chat_channel_clears enable row level security;
drop policy if exists "chat_clears_select_own" on public.chat_channel_clears;
drop policy if exists "chat_clears_insert_own" on public.chat_channel_clears;
drop policy if exists "chat_clears_update_own" on public.chat_channel_clears;
drop policy if exists "chat_clears_delete_own" on public.chat_channel_clears;

create policy "chat_clears_select_own" on public.chat_channel_clears for select to authenticated using ((select auth.uid()) = user_id);
create policy "chat_clears_insert_own" on public.chat_channel_clears for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "chat_clears_update_own" on public.chat_channel_clears for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "chat_clears_delete_own" on public.chat_channel_clears for delete to authenticated using ((select auth.uid()) = user_id);

-- ============================================================================
-- 12. STORAGE PRIVADO PARA AVATARES
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  false,
  2097152,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 2097152,
  allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'];

drop policy if exists "avatars_select_privacy" on storage.objects;
drop policy if exists "avatars_insert_own" on storage.objects;
drop policy if exists "avatars_update_own" on storage.objects;
drop policy if exists "avatars_delete_own" on storage.objects;

create policy "avatars_select_privacy" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'avatars'
    and private.can_view_avatar((storage.foldername(name))[1], (select auth.uid()))
  );

create policy "avatars_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "avatars_update_own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "avatars_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- ============================================================================
-- 13. REALTIME PUBLICATION (IDEMPOTENTE)
-- ============================================================================

do $$
declare
  tbl text;
  realtime_tables text[] := array[
    'profiles',
    'player_public_snapshots',
    'missions',
    'goals',
    'habits',
    'rewards',
    'reward_redemptions',
    'focus_logs',
    'attribute_events',
    'achievement_unlocks',
    'system_notices',
    'friendships',
    'user_blocks',
    'chat_messages',
    'chat_channel_clears'
  ];
begin
  foreach tbl in array realtime_tables loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end;
$$;
