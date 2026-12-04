-- Nereyiz? skor tabloları (sürüm 2: sunucuda süre ölçümü + günlük meydan okuma)
-- Supabase panelinde SQL Editor → New query içine yapıştırıp "Run" de.
-- Tekrar çalıştırmak güvenlidir; eski kurulumun üzerine de çalıştırılabilir.
--
-- Hile koruması:
--  * Skorlar tabloya doğrudan yazılamaz; sadece aşağıdaki fonksiyonlarla eklenir.
--  * Oyun başlarken sunucu bir "oyun kaydı" açar ve saati kendisi tutar. Süreyi tarayıcı
--    değil sunucu hesaplar, bu yüzden sahte süre (ör. 0:05) gönderilemez.
--  * Bir oyun kaydı tek bir skor için kullanılabilir; çok hızlı skorlar (cevap başına
--    yarım saniyeden kısa) reddedilir; dakikada en fazla 15 oyun başlatılabilir.
--  * Şüpheli bir skoru gizlemek için: Table Editor → typing_scores / daily_scores →
--    satırdaki "hidden" değerini true yap. Sıralamadan hemen kalkar.

grant usage on schema public to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Yazarak bil skorları

create table if not exists public.typing_scores (
  id bigint generated always as identity primary key,
  player_id uuid not null,
  nickname text not null check (char_length(btrim(nickname)) between 1 and 20),
  kind text not null check (kind in ('countries', 'capitals', 'flags')),
  region text not null check (region in ('world', 'europe', 'asia', 'africa', 'namerica', 'samerica', 'oceania')),
  score int not null,
  total int not null check (total between 1 and 250),
  used_seconds int not null check (used_seconds between 0 and 1000),
  created_at timestamptz not null default now(),
  constraint typing_score_in_range check (score between 0 and total)
);
alter table public.typing_scores add column if not exists hidden boolean not null default false;

create index if not exists typing_scores_board_idx
  on public.typing_scores (kind, region, player_id, score desc, used_seconds);

alter table public.typing_scores enable row level security;
drop policy if exists "Quiz skoru eklenebilir" on public.typing_scores;   -- sürüm 1'deki doğrudan ekleme izni
revoke all on public.typing_scores from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Günlük meydan okuma skorları (oyuncu başına günde bir skor)

create table if not exists public.daily_scores (
  id bigint generated always as identity primary key,
  day date not null,
  player_id uuid not null,
  nickname text not null check (char_length(btrim(nickname)) between 1 and 20),
  score int not null check (score between 0 and 10),
  used_seconds int not null check (used_seconds between 0 and 3600),
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  unique (day, player_id)
);
alter table public.daily_scores enable row level security;
revoke all on public.daily_scores from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Oyun kayıtları: sunucu tarafında başlangıç saati

create table if not exists public.game_runs (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null,
  mode text not null check (mode in ('typing', 'daily')),
  kind text,
  region text,
  day date,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  score int,
  total int,
  used_seconds int,
  published boolean not null default false
);
create index if not exists game_runs_player_idx on public.game_runs (player_id, started_at desc);
create index if not exists game_runs_started_idx on public.game_runs (started_at);
alter table public.game_runs enable row level security;
revoke all on public.game_runs from anon, authenticated;

-- Günlük meydan okumanın günü Türkiye saatine göre değişir
create or replace function public.nereyiz_today() returns date
language sql stable set search_path = public as $$
  select (now() at time zone 'Europe/Istanbul')::date
$$;

-- Oyun başlat: oyun kaydının kimliğini döndürür
create or replace function public.start_run(p_player uuid, p_mode text, p_kind text default null, p_region text default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_day date := nereyiz_today();
begin
  if p_player is null then raise exception 'player_required'; end if;

  -- Eski kayıtları temizle
  delete from game_runs where started_at < now() - interval '3 days';

  if (select count(*) from game_runs
      where player_id = p_player and started_at > now() - interval '1 minute') >= 15 then
    raise exception 'too_many_runs';
  end if;

  if p_mode = 'typing' then
    if p_kind is null or p_kind not in ('countries', 'capitals', 'flags')
       or p_region is null or p_region not in ('world', 'europe', 'asia', 'africa', 'namerica', 'samerica', 'oceania') then
      raise exception 'bad_quiz';
    end if;
  elsif p_mode = 'daily' then
    if exists (select 1 from game_runs where player_id = p_player and mode = 'daily' and day = v_day)
       or exists (select 1 from daily_scores where player_id = p_player and day = v_day) then
      raise exception 'daily_played';
    end if;
    p_kind := null;
    p_region := null;
  else
    raise exception 'bad_mode';
  end if;

  insert into game_runs (player_id, mode, kind, region, day)
  values (p_player, p_mode, p_kind, p_region, case when p_mode = 'daily' then v_day end)
  returning id into v_id;
  return v_id;
end $$;

-- Skoru sıralamaya ekle (takma adla). İç kullanım.
create or replace function public.nereyiz_publish(r public.game_runs, p_nickname text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if r.published then return; end if;
  if r.mode = 'typing' then
    insert into typing_scores (player_id, nickname, kind, region, score, total, used_seconds)
    values (r.player_id, btrim(p_nickname), r.kind, r.region, r.score, r.total, r.used_seconds);
  else
    insert into daily_scores (day, player_id, nickname, score, used_seconds)
    values (r.day, r.player_id, btrim(p_nickname), r.score, r.used_seconds)
    on conflict (day, player_id) do nothing;
  end if;
  update game_runs set published = true where id = r.id;
end $$;

-- Oyunu bitir: skor kaydedilir, süre sunucuda hesaplanır.
-- Takma ad verilirse skor hemen sıralamaya eklenir, verilmezse publish_run ile sonra eklenebilir.
create or replace function public.finish_run(p_run uuid, p_score int, p_nickname text default null)
returns json
language plpgsql security definer set search_path = public as $$
declare
  r game_runs;
  v_limit int;
  v_total int;
  v_min numeric;
  v_used numeric;
begin
  select * into r from game_runs where id = p_run for update;
  if not found then raise exception 'run_not_found'; end if;
  if r.finished_at is not null then raise exception 'run_finished'; end if;

  if r.mode = 'typing' then
    v_limit := case r.region when 'world' then 900 when 'namerica' then 300
                             when 'samerica' then 180 when 'oceania' then 180 else 360 end;
    -- Bölgelerdeki ülke sayısı (data/meta.js değişirse burayı da güncelle)
    v_total := case r.region when 'world' then 197 when 'europe' then 47 when 'asia' then 49
                             when 'africa' then 54 when 'namerica' then 23 when 'samerica' then 12
                             when 'oceania' then 14 end;
    v_min := 0.5;   -- cevap başına en az yarım saniye
  else
    v_limit := 1800;
    v_total := 10;
    v_min := 1.0;   -- soru başına en az bir saniye
  end if;

  v_used := extract(epoch from now() - r.started_at);
  if v_used > v_limit + 60 then raise exception 'run_expired'; end if;
  if p_score is null or p_score < 0 or p_score > v_total then raise exception 'bad_score'; end if;
  if v_used < p_score * v_min then raise exception 'too_fast'; end if;

  update game_runs
     set finished_at = now(), score = p_score, total = v_total,
         used_seconds = least(ceil(v_used)::int, v_limit)
   where id = p_run
  returning * into r;

  if p_nickname is not null and char_length(btrim(p_nickname)) between 1 and 20 and p_score > 0 then
    perform nereyiz_publish(r, p_nickname);
  end if;
  return json_build_object('used_seconds', r.used_seconds, 'published', p_nickname is not null and p_score > 0);
end $$;

-- Bitmiş ama henüz sıralamaya eklenmemiş bir oyunu takma adla ekle
create or replace function public.publish_run(p_run uuid, p_nickname text)
returns void
language plpgsql security definer set search_path = public as $$
declare r game_runs;
begin
  select * into r from game_runs where id = p_run for update;
  if not found or r.finished_at is null then raise exception 'run_not_finished'; end if;
  if r.finished_at < now() - interval '1 hour' then raise exception 'run_expired'; end if;
  if p_nickname is null or char_length(btrim(p_nickname)) not between 1 and 20 then raise exception 'bad_nickname'; end if;
  if r.score <= 0 then raise exception 'bad_score'; end if;
  perform nereyiz_publish(r, p_nickname);
end $$;

revoke all on function public.start_run(uuid, text, text, text) from public;
revoke all on function public.finish_run(uuid, int, text) from public;
revoke all on function public.publish_run(uuid, text) from public;
revoke all on function public.nereyiz_publish(public.game_runs, text) from public, anon, authenticated;
grant execute on function public.start_run(uuid, text, text, text) to anon, authenticated;
grant execute on function public.finish_run(uuid, int, text) to anon, authenticated;
grant execute on function public.publish_run(uuid, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Sıralamalar (görünüm sahibinin yetkisiyle çalışır; player_id dışarı verilmez)

create or replace view public.typing_best as
  select distinct on (kind, region, player_id)
         kind, region, nickname, score, total, used_seconds, created_at
  from public.typing_scores
  where not hidden
  order by kind, region, player_id, score desc, used_seconds asc, created_at asc;

revoke all on public.typing_best from anon, authenticated;
grant select on public.typing_best to anon, authenticated;

create or replace view public.daily_best as
  select day, nickname, score, used_seconds, created_at
  from public.daily_scores
  where not hidden;

revoke all on public.daily_best from anon, authenticated;
grant select on public.daily_best to anon, authenticated;
