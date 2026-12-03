/* Skor tabloları (Supabase REST API)
 * - Günlük meydan okuma (sokak görüntüsü): daily_scores
 * - Yazarak bil quizleri: typing_scores (+ typing_best görünümü)
 */
window.Leaderboard = (() => {
  'use strict';

  const { $, store, fmt, escapeHtml } = U;

  const cfg = window.NEREYIZ_CONFIG || {};
  const baseUrl = (cfg.SUPABASE_URL || '').replace(/\/+$/, '');
  const key = cfg.SUPABASE_KEY || '';

  function enabled() {
    return !!(baseUrl && key);
  }

  // ---------- REST ----------

  function headers(extra = {}) {
    const h = { apikey: key, 'Content-Type': 'application/json', ...extra };
    // Eski tip "anon" anahtar (JWT) Authorization başlığı da ister
    if (key.startsWith('eyJ')) h.Authorization = `Bearer ${key}`;
    return h;
  }

  async function insert(table, row) {
    const res = await fetch(`${baseUrl}/rest/v1/${table}`, {
      method: 'POST',
      headers: headers({ Prefer: 'return=minimal' }),
      body: JSON.stringify({ ...row, player_id: playerId() }),
    });
    if (res.status === 409) return 'duplicate';
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Skor gönderilemedi (${res.status}) ${text.slice(0, 120)}`);
    }
    return 'ok';
  }

  async function select(path) {
    const res = await fetch(`${baseUrl}/rest/v1/${path}`, { headers: headers() });
    if (!res.ok) throw new Error(`Skor tablosu yüklenemedi (${res.status})`);
    return res.json();
  }

  // Bu tarayıcıya ait rastgele kimlik (günde tek skor / oyuncu başına en iyi skor için)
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

  // ---------- Ortak arayüz parçası ----------
  // root içinde: .board-title .board-refresh .board-form .board-nick .board-send .board-msg .board-list

  function createBoard(root) {
    const q = (sel) => root.querySelector(sel);
    let ctx = null;   // { title, needsSend, send(nick), load(), row(r, i, mine), isMine(r) }

    async function refresh() {
      if (!ctx) return;
      const list = q('.board-list');
      list.innerHTML = '<li class="muted">Yükleniyor…</li>';
      try {
        const rows = await ctx.load();
        if (!rows.length) {
          list.innerHTML = '<li class="muted">Henüz kimse skor göndermedi. İlk sen ol!</li>';
          return;
        }
        let marked = false;
        list.innerHTML = rows.map((r, i) => {
          const mine = !marked && ctx.isMine(r);
          if (mine) marked = true;
          return `<li class="${mine ? 'me' : ''}">${ctx.row(r, i)}</li>`;
        }).join('');
      } catch (err) {
        list.innerHTML = `<li class="muted">${escapeHtml(err.message)}</li>`;
      }
    }

    async function send() {
      if (!ctx) return;
      const nickname = q('.board-nick').value.trim().slice(0, 20);
      if (!nickname) {
        q('.board-msg').textContent = 'Önce bir takma ad yaz.';
        q('.board-nick').focus();
        return;
      }
      q('.board-send').disabled = true;
      q('.board-msg').textContent = 'Gönderiliyor…';
      try {
        const result = await ctx.send(nickname);
        store.set('nickname', nickname);
        q('.board-form').hidden = true;
        q('.board-msg').textContent = result === 'duplicate' ? 'Bu skor zaten gönderilmiş.' : '';
      } catch (err) {
        q('.board-msg').textContent = err.message;
      } finally {
        q('.board-send').disabled = false;
      }
      await refresh();
    }

    q('.board-send').addEventListener('click', send);
    q('.board-nick').addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
    q('.board-refresh').addEventListener('click', refresh);

    return {
      async show(context) {
        ctx = context;
        if (!enabled()) { root.hidden = true; return; }
        root.hidden = false;
        q('.board-title').textContent = ctx.title;
        q('.board-msg').textContent = '';
        const nickname = store.get('nickname', '');
        q('.board-nick').value = nickname || '';
        q('.board-form').hidden = !ctx.needsSend;
        // Takma ad daha önce girildiyse otomatik gönder
        if (ctx.needsSend && nickname) await send();
        else await refresh();
      },
      hide() { root.hidden = true; ctx = null; },
    };
  }

  function square(points) {
    if (points >= 4000) return '🟩';
    if (points >= 2500) return '🟨';
    if (points >= 1000) return '🟧';
    return '🟥';
  }

  function mmss(sec) {
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  }

  // ---------- Günlük meydan okuma ----------

  let dailyBoard = null;
  let typingBoard = null;

  function renderDaily(date, results) {
    const submittedKey = `daily.${date}.submitted`;
    const points = Array.from({ length: 5 }, (_, i) => (results[i] ? results[i].points : 0));
    const total = points.reduce((a, b) => a + b, 0);
    return dailyBoard.show({
      title: 'Bugünün sıralaması',
      needsSend: !store.get(submittedKey),
      async send(nickname) {
        const r = await insert('daily_scores', { challenge_date: date, nickname, score: total, rounds: points });
        store.set(submittedKey, nickname);
        return r;
      },
      load: () => select(`daily_scores?challenge_date=eq.${encodeURIComponent(date)}` +
        '&select=nickname,score,rounds,created_at&order=score.desc,created_at.asc&limit=50'),
      isMine: (r) => r.nickname === store.get(submittedKey) && r.score === total,
      row: (r, i) => `<span class="rank">${i + 1}</span>
        <span class="name">${escapeHtml(r.nickname)}</span>
        <span class="extra">${r.rounds.map(square).join('')}</span>
        <span class="pts">${fmt(r.score)}</span>`,
    });
  }

  // ---------- Yazarak bil ----------

  function renderTyping({ kind, kindName, region, regionName, score, total, used }) {
    const sent = { done: false };
    return typingBoard.show({
      title: `Sıralama: ${kindName}, ${regionName}`,
      needsSend: score > 0,
      async send(nickname) {
        if (sent.done) return 'duplicate';
        const r = await insert('typing_scores', { nickname, kind, region, score, total, used_seconds: used });
        sent.done = true;
        return r;
      },
      load: () => select(`typing_best?kind=eq.${kind}&region=eq.${region}` +
        '&select=nickname,score,total,used_seconds&order=score.desc,used_seconds.asc,created_at.asc&limit=30'),
      isMine: (r) => r.nickname === store.get('nickname'),
      row: (r, i) => `<span class="rank">${i + 1}</span>
        <span class="name">${escapeHtml(r.nickname)}</span>
        <span class="extra">${mmss(r.used_seconds)}</span>
        <span class="pts">${r.score} / ${r.total}</span>`,
    });
  }

  function init() {
    dailyBoard = createBoard($('board'));
    typingBoard = createBoard($('tq-board'));
  }

  return {
    init, enabled,
    render: renderDaily,          // game.js bunu kullanıyor
    renderTyping,
    hideTyping: () => typingBoard && typingBoard.hide(),
  };
})();
