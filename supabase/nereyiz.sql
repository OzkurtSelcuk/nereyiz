-- Nereyiz? quiz skor tablosu
-- Supabase panelinde SQL Editor → New query içine yapıştırıp "Run" de.
-- Tekrar çalıştırmak güvenlidir.

grant usage on schema public to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Yazarak bil quizleri skor tablosu (ülkeler / başkentler / bayraklar, bölge bazında)
-- Her bitirilen oyun bir satır olarak eklenir; sıralama her oyuncunun en iyi skorunu gösterir.

create table if not exists public.typing_scores (
  id bigint generated always as identity primary key,
  player_id uuid not null,                       -- tarayıcıda üretilen rastgele kimlik, herkese gösterilmez
  nickname text not null check (char_length(btrim(nickname)) between 1 and 20),
  kind text not null check (kind in ('countries', 'capitals', 'flags')),
  region text not null check (region in ('world', 'europe', 'asia', 'africa', 'namerica', 'samerica', 'oceania')),
  score int not null,
  total int not null check (total between 1 and 250),
  used_seconds int not null check (used_seconds between 0 and 1000),
  created_at timestamptz not null default now(),
  constraint typing_score_in_range check (score between 0 and total)
);

create index if not exists typing_scores_board_idx
  on public.typing_scores (kind, region, player_id, score desc, used_seconds);

alter table public.typing_scores enable row level security;

-- Herkes ekleyebilir (değer kontrolleri yukarıdaki kısıtlarda); tablo doğrudan okunamaz
drop policy if exists "Quiz skoru eklenebilir" on public.typing_scores;
create policy "Quiz skoru eklenebilir" on public.typing_scores
  for insert to anon, authenticated with check (true);

revoke all on public.typing_scores from anon, authenticated;
grant insert (player_id, nickname, kind, region, score, total, used_seconds) on public.typing_scores to anon, authenticated;

-- Sıralama: her oyuncunun her quiz + bölge için en iyi skoru (eşitlikte daha kısa süre).
-- Görünüm sahibinin yetkisiyle çalışır; player_id dışarı verilmez.
create or replace view public.typing_best as
  select distinct on (kind, region, player_id)
         kind, region, nickname, score, total, used_seconds, created_at
  from public.typing_scores
  order by kind, region, player_id, score desc, used_seconds asc, created_at asc;

revoke all on public.typing_best from anon, authenticated;
grant select on public.typing_best to anon, authenticated;
