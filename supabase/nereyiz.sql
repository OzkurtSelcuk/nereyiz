-- Nereyiz? günlük meydan okuma skor tablosu
-- Supabase panelinde SQL Editor → New query içine yapıştırıp "Run" de.
-- Tekrar çalıştırmak güvenlidir.

create table if not exists public.daily_scores (
  id bigint generated always as identity primary key,
  challenge_date date not null,
  player_id uuid not null,                       -- tarayıcıda üretilen rastgele kimlik, herkese gösterilmez
  nickname text not null check (char_length(btrim(nickname)) between 1 and 20),
  score int not null check (score between 0 and 25000),
  rounds int[] not null check (
    array_length(rounds, 1) = 5
    and 0 <= all(rounds) and 5000 >= all(rounds)
  ),
  created_at timestamptz not null default now(),
  -- Toplam skor tur puanlarının toplamı olmalı
  constraint score_matches_rounds check (
    score = rounds[1] + rounds[2] + rounds[3] + rounds[4] + rounds[5]
  ),
  -- Aynı tarayıcıdan günde tek skor
  constraint one_score_per_day unique (challenge_date, player_id)
);

create index if not exists daily_scores_board_idx
  on public.daily_scores (challenge_date, score desc, created_at);

alter table public.daily_scores enable row level security;

-- Herkes okuyabilir
drop policy if exists "Skorlar herkese açık" on public.daily_scores;
create policy "Skorlar herkese açık" on public.daily_scores
  for select to anon, authenticated using (true);

-- Herkes ekleyebilir, ama sadece dün / bugün / yarın için (saat dilimi farkları yüzünden ±1 gün)
drop policy if exists "Bugünün skoru eklenebilir" on public.daily_scores;
create policy "Bugünün skoru eklenebilir" on public.daily_scores
  for insert to anon, authenticated
  with check (challenge_date between current_date - 1 and current_date + 1);

-- Güncelleme ve silme politikası yok: gönderilen skor değiştirilemez.

-- Erişim izinleri: player_id dışarıdan okunamasın diye sütun bazında veriliyor
revoke all on public.daily_scores from anon, authenticated;
grant usage on schema public to anon, authenticated;
grant select (id, challenge_date, nickname, score, rounds, created_at) on public.daily_scores to anon, authenticated;
grant insert (challenge_date, player_id, nickname, score, rounds) on public.daily_scores to anon, authenticated;
