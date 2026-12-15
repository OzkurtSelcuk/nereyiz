/* Skor tabloları (Nereyiz Score API: https://github.com/OzkurtSelcuk/nereyiz-api)
 * Hile koruması: oyun başlarken sunucuda bir oyun kaydı açılır (POST /runs), bitince skor
 * bu kayda yazılır (POST /runs/{id}/finish). Süreyi sunucu ölçer; skor doğrudan yazılamaz.
 * Okuma: GET /leaderboards/typing ve GET /leaderboards/daily.
 */
window.Leaderboard = (() => {
  'use strict';

  const { $, store, escapeHtml, formatTime } = U;
  const t = (k, v) => I18N.t(k, v);

  const cfg = window.NEREYIZ_CONFIG || {};
  const baseUrl = (cfg.API_URL || '').replace(/\/+$/, '');

  function enabled() {
    return !!baseUrl;
  }

  // ---------- REST ----------

  // API'ye POST at; hata kodunu (ör. too_fast) err.code olarak verir
  async function post(path, body) {
    const res = await fetch(`${baseUrl}${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { /* boş yanıt */ }
    if (!res.ok) {
      const code = (data && data.error) || String(res.status);
      const err = new Error(I18N.has(`err.${code}`) ? t(`err.${code}`) : t('board.sendErr'));
      err.code = code;
      throw err;
    }
    return data;
  }

  async function get(path) {
    const res = await fetch(`${baseUrl}${path}`);
    if (!res.ok) throw new Error(t('board.loadErr', { status: res.status }));
    return res.json();
  }

  // Ücretsiz sunucu bir süre istek gelmezse uyur; sayfa açılır açılmaz uyandır.
  function wake() {
    if (enabled()) fetch(`${baseUrl}/health`).catch(() => {});
  }

  // Bu tarayıcıya ait rastgele kimlik (oyuncu başına en iyi skor için)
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

  // ---------- Oyun kayıtları ----------

  // Oyun başlarken çağrılır. Kimliği döndüren bir Promise verir; sunucu yoksa null.
  // Günlük meydan okuma bugün oynandıysa err.code === 'daily_played' ile reddedilir.
  function startRun(mode, kind = null, region = null) {
    if (!enabled()) return Promise.resolve(null);
    return post('/runs', { playerId: playerId(), mode, kind, region }).then((run) => run.id);
  }

  // Oyun bitince hemen çağrılır: süre sunucuda sabitlenir. Takma ad varsa skor hemen eklenir.
  function finishRun(runPromise, score) {
    const nickname = store.get('nickname') || null;
    const p = (async () => {
      let id = null;
      try { id = await runPromise; } catch { id = null; }
      if (!id) {
        const err = new Error(t('board.noRun'));
        err.code = 'no_run';
        throw err;
      }
      const res = await post(`/runs/${id}/finish`, { score, nickname });
      return { id, published: !!(res && res.published) };
    })();
    p.catch(() => {});
    return p;
  }

  // ---------- Ortak arayüz parçası ----------

  function createBoard(root) {
    root.innerHTML = `
      <div class="board-head">
        <h3 class="board-title"></h3>
        <button class="link-btn board-refresh" type="button" data-i18n="board.refresh"></button>
      </div>
      <div class="board-form" hidden>
        <input class="board-nick" type="text" maxlength="20" data-i18n-ph="board.nickPh" autocomplete="nickname">
        <button class="primary board-send" type="button" data-i18n="board.send"></button>
      </div>
      <p class="board-msg"></p>
      <ol class="board-list"></ol>`;
    I18N.apply(root);

    const q = (sel) => root.querySelector(sel);
    let ctx = null;   // { title, needsSend, send(nick), load(), row(r, i), isMine(r) }

    async function refresh() {
      if (!ctx) return;
      const mine = ctx;
      const list = q('.board-list');
      list.innerHTML = `<li class="muted">${escapeHtml(t('common.loading'))}</li>`;
      try {
        const rows = await mine.load();
        if (ctx !== mine) return;
        if (!rows.length) {
          list.innerHTML = `<li class="muted">${escapeHtml(t('board.empty'))}</li>`;
          return;
        }
        let marked = false;
        list.innerHTML = rows.map((r, i) => {
          const me = !marked && mine.isMine(r);
          if (me) marked = true;
          return `<li class="${me ? 'me' : ''}">${mine.row(r, i)}</li>`;
        }).join('');
      } catch (err) {
        if (ctx === mine) list.innerHTML = `<li class="muted">${escapeHtml(err.message)}</li>`;
      }
    }

    async function send() {
      if (!ctx) return;
      const nickname = q('.board-nick').value.trim().slice(0, 20);
      if (!nickname) {
        q('.board-msg').textContent = t('board.needNick');
        q('.board-nick').focus();
        return;
      }
      q('.board-send').disabled = true;
      q('.board-msg').textContent = t('board.sending');
      try {
        const result = await ctx.send(nickname);
        store.set('nickname', nickname);
        q('.board-form').hidden = true;
        q('.board-msg').textContent = result === 'duplicate' ? t('board.already') : '';
      } catch (err) {
        q('.board-msg').textContent = err.message;
        if (err.code) q('.board-form').hidden = true;   // sunucu reddetti; tekrar göndermek işe yaramaz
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

  // Bitmiş bir oyunun skorunu gönderen ctx parçası
  function sender(finished, score) {
    let done = false;
    return {
      needsSend: score > 0,
      async send(nickname) {
        if (done) return 'duplicate';
        const { id, published } = await finished;
        if (!published) await post(`/runs/${id}/publish`, { nickname });
        done = true;
        return 'ok';
      },
    };
  }

  // ---------- Yazarak bil ----------

  function typingView(kind, region) {
    return {
      load: async () => {
        const board = await get(`/leaderboards/typing?kind=${encodeURIComponent(kind)}` +
          `&region=${encodeURIComponent(region)}&limit=30`);
        return board.entries.map((e) => ({ ...e, total: board.total }));
      },
      isMine: (r) => r.nickname === store.get('nickname'),
      row: (r, i) => `<span class="rank">${i + 1}</span>
        <span class="name">${escapeHtml(r.nickname)}</span>
        <span class="extra">${formatTime(r.usedSeconds)}</span>
        <span class="pts">${r.score} / ${r.total}</span>`,
    };
  }

  function typingTitle(kind, region) {
    return `${t(`kind.${kind}`)}, ${t(`region.${region}`)}`;
  }

  let typingBoard = null;
  let menuBoard = null;
  let quizBoard = null;

  // Oyun bittiğinde: skoru sunucuya bildir ve sıralamayı göster
  function renderTyping({ kind, region, score, run }) {
    if (!enabled()) return;
    const finished = finishRun(run, score);
    return typingBoard.show({
      ...typingView(kind, region),
      ...sender(finished, score),
      title: t('board.title', { name: typingTitle(kind, region) }),
    });
  }

  // ---------- Günlük meydan okuma ----------

  function dailyView(day) {
    return {
      load: async () => (await get(`/leaderboards/daily?day=${encodeURIComponent(day)}&limit=50`)).entries,
      isMine: (r) => r.nickname === store.get('nickname'),
      row: (r, i) => `<span class="rank">${i + 1}</span>
        <span class="name">${escapeHtml(r.nickname)}</span>
        <span class="extra">${formatTime(r.usedSeconds)}</span>
        <span class="pts">${r.score} / 10</span>`,
    };
  }

  // Günlük meydan okuma sonucu. run yoksa (tekrar bakış) sadece sıralama gösterilir.
  function renderDaily({ day, score, run }) {
    if (!enabled()) return;
    const extra = run ? sender(finishRun(run, score), score) : { needsSend: false, send: async () => 'duplicate' };
    return quizBoard.show({
      ...dailyView(day),
      ...extra,
      title: t('board.title', { name: t('quiz.daily') }),
    });
  }

  // ---------- Menü ----------

  function renderMenu(kind, region) {
    if (kind === 'daily') {
      return menuBoard.show({
        ...dailyView(U.today()), needsSend: false, send: async () => 'duplicate',
        title: `${t('quiz.daily')}, ${U.today()}`,
      });
    }
    return menuBoard.show({
      ...typingView(kind, region), needsSend: false, send: async () => 'duplicate',
      title: typingTitle(kind, region),
    });
  }

  function init() {
    wake();
    typingBoard = createBoard($('tq-board'));
    menuBoard = createBoard($('menu-board'));
    quizBoard = createBoard($('quiz-board'));
  }

  // Dil değişince sabit metinleri yenile
  function relabel() {
    for (const id of ['tq-board', 'menu-board', 'quiz-board']) I18N.apply($(id));
  }

  return {
    init, enabled, relabel,
    startRun,
    renderTyping, renderDaily, renderMenu,
    hideTyping: () => typingBoard && typingBoard.hide(),
    hideQuiz: () => quizBoard && quizBoard.hide(),
  };
})();
