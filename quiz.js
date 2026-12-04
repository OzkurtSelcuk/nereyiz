/* Coğrafya quizleri: Bayrak, Siluet, Haritada bul ve Günlük meydan okuma */
window.Quiz = (() => {
  'use strict';

  const { $, show, store, setLoading } = U;
  const t = (k, v) => I18N.t(k, v);

  const QUESTIONS = 10;

  const KINDS = {
    flag: { ask: () => t('quiz.askFlag'), minArea: 0 },
    shape: { ask: () => t('quiz.askShape'), minArea: 5000 },
    find: { ask: (c) => t('quiz.askFind', { name: Countries.label(c) }), minArea: 15000 },
  };

  // Günlük meydan okumada soru türlerinin dağılımı
  const DAILY_MIX = [['flag', 4], ['shape', 3], ['find', 3]];

  const LAND = { color: '#8a7f6a', weight: 0.6, fillColor: '#efe6d2', fillOpacity: 1 };
  const LAND_HOVER = { fillColor: '#ffd89a' };
  const RIGHT = { color: '#1f9d5c', weight: 2, fillColor: '#4ad18a', fillOpacity: 1 };
  const WRONG = { color: '#c23a3a', weight: 2, fillColor: '#ff6b6b', fillOpacity: 1 };

  // questions: [{ c: ülke, type: 'flag'|'shape'|'find', options: [ülke…] | null }]
  const state = {
    kind: 'flag', questions: [], index: 0, score: 0, answered: false,
    results: [], startedAt: 0, day: null, run: null, onMenu: null, shareText: '',
  };

  let map = null;
  let layer = null;
  const layersById = new Map();

  // ---------- Soru üretimi ----------

  function makeOptions(c, type, rand) {
    if (type === 'find') return null;
    // Yanlış şıklar yakın ülkelerden seçilir: daha çok düşündürür
    const pool = Countries.quizPool(KINDS[type].minArea);
    const near = Countries.nearest(c, pool, 12);
    return U.shuffle([c, ...U.shuffle(near, rand).slice(0, 3)], rand);
  }

  function randomQuestions(kind) {
    const pool = Countries.quizPool(KINDS[kind].minArea);
    return U.shuffle(pool).slice(0, QUESTIONS)
      .map((c) => ({ c, type: kind, options: makeOptions(c, kind, Math.random) }));
  }

  // Aynı gün herkese aynı sorular ve aynı şıklar
  function dailyQuestions(day) {
    const rand = U.seededRandom(`nereyiz-daily-${day}`);
    const used = new Set();
    const list = [];
    for (const [type, n] of DAILY_MIX) {
      const picks = U.shuffle(Countries.quizPool(KINDS[type].minArea), rand)
        .filter((c) => !used.has(c.id)).slice(0, n);
      for (const c of picks) { used.add(c.id); list.push({ c, type }); }
    }
    return U.shuffle(list, rand).map((q) => ({ ...q, options: makeOptions(q.c, q.type, rand) }));
  }

  // ---------- Başlatma ----------

  async function loadCountries(onMenu) {
    setLoading(true, t('quiz.loading'));
    try {
      await Countries.load();
      return true;
    } catch (err) {
      setLoading(false);
      onMenu(err.message);
      return false;
    }
  }

  async function start(kind, onMenu) {
    state.onMenu = onMenu;
    if (!(await loadCountries(onMenu))) return;
    setLoading(false);
    state.kind = kind;
    state.day = null;
    state.run = null;
    begin(randomQuestions(kind));
  }

  async function startDaily(onMenu) {
    state.onMenu = onMenu;
    const day = U.today();
    const saved = store.get(`dailyq.${day}`);
    if (saved) return showDailyResult(day, saved, null);

    if (!(await loadCountries(onMenu))) return;
    // Sunucuda oyun kaydı aç; bugün oynandıysa sorular gösterilmez
    let run = Promise.resolve(null);
    try {
      const id = await Leaderboard.startRun('daily');
      run = Promise.resolve(id);
    } catch (err) {
      if (err.code === 'daily_played') {
        setLoading(false);
        return onMenu(t('daily.already'));
      }
      // Bağlantı sorunu: skor gönderilmeden oynanabilir
    }
    setLoading(false);
    state.kind = 'daily';
    state.day = day;
    state.run = run;
    begin(dailyQuestions(day));
  }

  function begin(questions) {
    state.questions = questions;
    state.index = 0;
    state.score = 0;
    state.results = [];
    state.startedAt = Date.now();

    show('screen-quiz');
    $('quiz-title').textContent = title();
    $('quiz-question').hidden = false;
    $('quiz-end').hidden = true;
    Leaderboard.hideQuiz();
    renderQuestion();
  }

  function title() {
    return state.kind === 'daily' ? t('quiz.daily') : t(`quiz.${state.kind}`);
  }

  // ---------- Harita (Haritada bul) ----------

  function ensureMap() {
    if (!map) {
      map = L.map('quiz-map', {
        worldCopyJump: true, minZoom: 1, maxZoom: 7, attributionControl: false,
        zoomSnap: 0.25,
      });
      layer = L.geoJSON(Countries.featureCollection(), {
        renderer: L.canvas({ padding: 0.5 }),
        style: () => LAND,
        onEachFeature: (feature, l) => {
          layersById.set(feature.properties.id, l);
          l.on('click', () => answerFind(feature.properties.id));
          l.on('mouseover', () => { if (!state.answered) l.setStyle(LAND_HOVER); });
          l.on('mouseout', () => { if (!state.answered) l.setStyle(LAND); });
        },
      }).addTo(map);
    }
    layer.setStyle(LAND);
    map.invalidateSize();
    map.setView([25, 15], 1.5);
  }

  // ---------- Sorular ----------

  function current() {
    return state.questions[state.index];
  }

  function renderQuestion() {
    const q = current();
    state.answered = false;
    $('screen-quiz').dataset.qtype = q.type;

    $('quiz-ask').textContent = KINDS[q.type].ask(q.c);
    $('quiz-progress').textContent = t('quiz.progress', { n: state.index + 1, total: state.questions.length });
    $('quiz-score').textContent = t('quiz.score', { n: state.score });
    $('quiz-feedback').textContent = '';
    $('quiz-feedback').className = '';
    $('quiz-next').hidden = true;

    if (q.type === 'find') {
      $('quiz-prompt').innerHTML = '';
      $('quiz-choices').innerHTML = '';
      ensureMap();
      return;
    }

    $('quiz-prompt').innerHTML = q.type === 'flag'
      ? `<img class="flag" src="${Countries.flagUrl(q.c.a2)}" alt="${U.escapeHtml(t('quiz.flagAlt'))}">`
      : Countries.silhouetteSvg(q.c).replace('aria-label="Ülke silueti"', `aria-label="${U.escapeHtml(t('quiz.shapeAlt'))}"`);

    $('quiz-choices').innerHTML = q.options
      .map((c) => `<button class="choice" data-id="${U.escapeHtml(c.id)}">${U.escapeHtml(Countries.label(c))}</button>`)
      .join('');
  }

  function answerChoice(id) {
    const q = current();
    if (state.answered || !q || q.type === 'find') return;
    state.answered = true;
    const correct = id === q.c.id;
    for (const btn of $('quiz-choices').querySelectorAll('.choice')) {
      btn.disabled = true;
      if (btn.dataset.id === q.c.id) btn.classList.add('correct');
      else if (btn.dataset.id === id) btn.classList.add('wrong');
    }
    finishAnswer(correct, q.c);
  }

  function answerFind(id) {
    const q = current();
    if (state.answered || !q || q.type !== 'find' || !$('quiz-end').hidden) return;
    state.answered = true;
    const correct = id === q.c.id;
    const answerLayer = layersById.get(q.c.id);
    answerLayer.setStyle(RIGHT);
    answerLayer.bringToFront();
    if (!correct) {
      const clicked = layersById.get(id);
      clicked.setStyle(WRONG);
      map.flyToBounds(answerLayer.getBounds().extend(clicked.getBounds()), { padding: [40, 40], maxZoom: 5, duration: 0.8 });
    }
    finishAnswer(correct, q.c, correct ? null : Countries.byId(id));
  }

  function finishAnswer(correct, c, clicked = null) {
    if (correct) state.score += 1;
    state.results.push(correct);
    $('quiz-score').textContent = t('quiz.score', { n: state.score });
    const fb = $('quiz-feedback');
    const name = Countries.label(c);
    fb.className = correct ? 'ok' : 'bad';
    if (correct) fb.textContent = t('quiz.correct', { name });
    else if (clicked) fb.textContent = t('quiz.wrongClicked', { name, clicked: Countries.label(clicked) });
    else fb.textContent = t('quiz.wrong', { name });

    const last = state.index >= state.questions.length - 1;
    $('quiz-next').textContent = last ? t('quiz.seeResult') : t('quiz.next');
    $('quiz-next').hidden = false;
    $('quiz-next').focus();
  }

  function next() {
    if (!state.answered) return;
    if (state.index >= state.questions.length - 1) return finish();
    state.index += 1;
    renderQuestion();
  }

  // ---------- Sonuç ----------

  function grid(results) {
    return results.map((r) => (r ? '🟩' : '🟥')).join('');
  }

  function finish() {
    const used = Math.round((Date.now() - state.startedAt) / 1000);
    if (state.kind === 'daily') {
      const saved = { score: state.score, used, results: state.results };
      store.set(`dailyq.${state.day}`, saved);
      return showDailyResult(state.day, saved, state.run);
    }

    const key = `best.quiz.${state.kind}`;
    const best = store.get(key, 0);
    const isRecord = state.score > best;
    if (isRecord) store.set(key, state.score);

    showEnd();
    $('quiz-end-title').textContent = t('quiz.endTitle', { score: state.score, total: state.questions.length });
    $('quiz-end-grid').hidden = true;
    const ratio = state.score / state.questions.length;
    let msg;
    if (ratio === 1) msg = t('quiz.msgPerfect');
    else if (ratio >= 0.7) msg = t('quiz.msgGreat');
    else if (ratio >= 0.4) msg = t('quiz.msgOk');
    else msg = t('quiz.msgBad');
    $('quiz-end-detail').textContent = isRecord
      ? `${msg} ${t('quiz.newRecord')}`
      : `${msg} ${t('quiz.yourBest', { best, total: QUESTIONS })}`;
    $('quiz-again').hidden = false;
    state.shareText = `Nereyiz? ${title()}: ${state.score}/${state.questions.length} ${grid(state.results)}`;
    Leaderboard.hideQuiz();
  }

  function showEnd() {
    show('screen-quiz');
    $('quiz-title').textContent = title();
    $('quiz-question').hidden = true;
    $('quiz-end').hidden = false;
    $('quiz-progress').textContent = '';
    $('quiz-score').textContent = '';
  }

  function showDailyResult(day, saved, run) {
    state.kind = 'daily';
    state.day = day;
    showEnd();
    const results = saved.results || [];
    $('quiz-end-title').textContent = t('quiz.endTitle', { score: saved.score, total: QUESTIONS });
    $('quiz-end-grid').textContent = grid(results);
    $('quiz-end-grid').hidden = !results.length;
    $('quiz-end-detail').textContent = t('daily.detail', { time: U.formatTime(saved.used) });
    $('quiz-again').hidden = true;   // günde tek hak
    state.shareText = `${t('daily.share', { date: day, score: saved.score, time: U.formatTime(saved.used) })} ${grid(results)}`;
    Leaderboard.renderDaily({ day, score: saved.score, run });
  }

  // Menüdeki günlük kart için
  function dailyStatus() {
    const saved = store.get(`dailyq.${U.today()}`);
    return saved ? t('menu.dailyPlayed', { score: saved.score }) : t('menu.dailyNew');
  }

  function dailyLabel(day = U.today()) {
    return new Intl.DateTimeFormat(I18N.lang(), {
      day: 'numeric', month: 'long', year: 'numeric', weekday: 'long', timeZone: 'UTC',
    }).format(new Date(`${day}T00:00:00Z`));
  }

  function init(options) {
    state.onMenu = options.onMenu;
    $('quiz-choices').addEventListener('click', (e) => {
      const btn = e.target.closest('.choice');
      if (btn) answerChoice(btn.dataset.id);
    });
    $('quiz-next').addEventListener('click', next);
    $('quiz-again').addEventListener('click', () => start(state.kind, state.onMenu));
    $('quiz-share').addEventListener('click', (e) => U.share(state.shareText, e.currentTarget));
    document.addEventListener('keydown', (e) => {
      if ($('screen-quiz').hidden || $('quiz-question').hidden) return;
      if (e.key === 'Enter' && e.target.tagName !== 'BUTTON' && state.answered && !$('quiz-next').hidden) {
        e.preventDefault();
        next();
      }
      // 1-4 tuşlarıyla şık seçimi
      const n = Number(e.key);
      if (n >= 1 && n <= 4) {
        const btn = $('quiz-choices').querySelectorAll('.choice')[n - 1];
        if (btn) answerChoice(btn.dataset.id);
      }
    });
  }

  function best(kind) {
    return store.get(`best.quiz.${kind}`, null);
  }

  return { init, start, startDaily, best, dailyStatus, dailyLabel, QUESTIONS };
})();
