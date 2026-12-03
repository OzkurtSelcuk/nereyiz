/* Günlük meydan okuma skor tablosu (Supabase REST API) */
window.Leaderboard = (() => {
  'use strict';

  const { $, store, fmt, escapeHtml } = U;
  const TABLE = 'daily_scores';

  const cfg = window.NEREYIZ_CONFIG || {};
  const baseUrl = (cfg.SUPABASE_URL || '').replace(/\/+$/, '');
  const key = cfg.SUPABASE_KEY || '';

  function enabled() {
    return !!(baseUrl && key);
  }

  function headers(extra = {}) {
    const h = { apikey: key, 'Content-Type': 'application/json', ...extra };
    // Eski tip "anon" anahtar (JWT) Authorization başlığı da ister
    if (key.startsWith('eyJ')) h.Authorization = `Bearer ${key}`;
    return h;
  }

  // Bu tarayıcıya ait rastgele kimlik (günde tek skor kuralı için)
  function playerId() {
    let id = store.get('playerId');
    if (!id) {
      id = crypto.randomUUID ? crypto.randomUUID()
        : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
          const r = (Math.random() * 16) | 0;
          return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
        });
      store.set('playerId', id);
    }
    return id;
  }

  async function submit(date, nickname, rounds) {
    const points = Array.from({ length: 5 }, (_, i) => (rounds[i] ? rounds[i].points : 0));
    const body = {
      challenge_date: date,
      player_id: playerId(),
      nickname: nickname.trim().slice(0, 20),
      score: points.reduce((a, b) => a + b, 0),
      rounds: points,
    };
    const res = await fetch(`${baseUrl}/rest/v1/${TABLE}`, {
      method: 'POST',
      headers: headers({ Prefer: 'return=minimal' }),
      body: JSON.stringify(body),
    });
    if (res.status === 409) return 'duplicate';
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Skor gönderilemedi (${res.status}) ${text.slice(0, 120)}`);
    }
    return 'ok';
  }

  async function fetchBoard(date, limit = 50) {
    const url = `${baseUrl}/rest/v1/${TABLE}` +
      `?challenge_date=eq.${encodeURIComponent(date)}` +
      '&select=nickname,score,rounds,created_at' +
      `&order=score.desc,created_at.asc&limit=${limit}`;
    const res = await fetch(url, { headers: headers() });
    if (!res.ok) throw new Error(`Skor tablosu yüklenemedi (${res.status})`);
    return res.json();
  }

  // ---------- Arayüz ----------

  let current = null;   // { date, results }

  function submittedKey(date) {
    return `daily.${date}.submitted`;
  }

  async function render(date, results) {
    current = { date, results };
    const box = $('board');
    if (!enabled()) { box.hidden = true; return; }
    box.hidden = false;

    const submitted = store.get(submittedKey(date));
    const nickname = store.get('nickname', '');
    $('board-form').hidden = !!submitted;
    $('nickname').value = nickname || '';
    $('board-msg').textContent = '';

    // Takma ad daha önce girildiyse otomatik gönder
    if (!submitted && nickname) await send();
    else await refresh();
  }

  async function send() {
    if (!current) return;
    const nickname = $('nickname').value.trim();
    if (!nickname) {
      $('board-msg').textContent = 'Önce bir takma ad yaz.';
      $('nickname').focus();
      return;
    }
    $('btn-submit-score').disabled = true;
    $('board-msg').textContent = 'Gönderiliyor…';
    try {
      const result = await submit(current.date, nickname, current.results);
      store.set('nickname', nickname);
      store.set(submittedKey(current.date), nickname);
      $('board-form').hidden = true;
      $('board-msg').textContent = result === 'duplicate' ? 'Bugünkü skorun zaten gönderilmiş.' : '';
    } catch (err) {
      $('board-msg').textContent = err.message;
    } finally {
      $('btn-submit-score').disabled = false;
    }
    await refresh();
  }

  async function refresh() {
    if (!current) return;
    const list = $('board-list');
    list.innerHTML = '<li class="muted">Yükleniyor…</li>';
    try {
      const rows = await fetchBoard(current.date);
      const me = store.get(submittedKey(current.date));
      const myScore = current.results.reduce((s, r) => s + (r.points || 0), 0);
      if (!rows.length) {
        list.innerHTML = '<li class="muted">Bugün henüz kimse skor göndermedi. İlk sen ol!</li>';
        return;
      }
      let marked = false;
      list.innerHTML = rows.map((r, i) => {
        const mine = !marked && me && r.nickname === me && r.score === myScore;
        if (mine) marked = true;
        return `<li class="${mine ? 'me' : ''}">
          <span class="rank">${i + 1}</span>
          <span class="name">${escapeHtml(r.nickname)}</span>
          <span class="squares">${r.rounds.map(square).join('')}</span>
          <span class="pts">${fmt(r.score)}</span>
        </li>`;
      }).join('');
    } catch (err) {
      list.innerHTML = `<li class="muted">${escapeHtml(err.message)}</li>`;
    }
  }

  function square(points) {
    if (points >= 4000) return '🟩';
    if (points >= 2500) return '🟨';
    if (points >= 1000) return '🟧';
    return '🟥';
  }

  function init() {
    $('btn-submit-score').addEventListener('click', send);
    $('nickname').addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
    $('btn-board-refresh').addEventListener('click', refresh);
  }

  return { init, render, enabled };
})();
