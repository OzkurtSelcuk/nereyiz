/* Coğrafya quizleri: Bayrak, Siluet, Haritada bul */
window.Quiz = (() => {
  'use strict';

  const { $, show, store, setLoading } = U;

  const QUESTIONS = 10;

  const KINDS = {
    flag: { title: 'Bayrak', ask: () => 'Bu bayrak hangi ülkenin?', minArea: 0 },
    shape: { title: 'Siluet', ask: () => 'Bu siluet hangi ülkenin?', minArea: 5000 },
    find: { title: 'Haritada bul', ask: (c) => `${Countries.label(c)} nerede?`, minArea: 15000 },
  };

  const LAND = { color: '#8a7f6a', weight: 0.6, fillColor: '#efe6d2', fillOpacity: 1 };
  const LAND_HOVER = { fillColor: '#ffd89a' };
  const RIGHT = { color: '#1f9d5c', weight: 2, fillColor: '#4ad18a', fillOpacity: 1 };
  const WRONG = { color: '#c23a3a', weight: 2, fillColor: '#ff6b6b', fillOpacity: 1 };

  const state = { kind: 'flag', pool: [], questions: [], index: 0, score: 0, answered: false };

  let map = null;
  let layer = null;
  const layersById = new Map();

  async function start(kind, onMenu) {
    state.kind = kind;
    setLoading(true, 'Ülke verisi yükleniyor…');
    try {
      await Countries.load();
    } catch (err) {
      setLoading(false);
      return onMenu(err.message);
    }
    setLoading(false);

    state.pool = Countries.quizPool(KINDS[kind].minArea);
    state.questions = U.shuffle(state.pool).slice(0, QUESTIONS);
    state.index = 0;
    state.score = 0;

    show('screen-quiz');
    $('quiz-title').textContent = KINDS[kind].title;
    $('quiz-question').hidden = false;
    $('quiz-end').hidden = true;
    $('screen-quiz').dataset.kind = kind;
    if (kind === 'find') ensureMap();
    renderQuestion();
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
    setTimeout(() => map.invalidateSize(), 0);
  }

  function resetMap() {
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
    const kind = KINDS[state.kind];
    state.answered = false;

    $('quiz-ask').textContent = kind.ask(q);
    $('quiz-progress').textContent = `Soru ${state.index + 1} / ${state.questions.length}`;
    $('quiz-score').textContent = `${state.score} doğru`;
    $('quiz-feedback').textContent = '';
    $('quiz-feedback').className = '';
    $('quiz-next').hidden = true;

    if (state.kind === 'find') {
      $('quiz-prompt').innerHTML = '';
      $('quiz-choices').innerHTML = '';
      resetMap();
      return;
    }

    $('quiz-prompt').innerHTML = state.kind === 'flag'
      ? `<img class="flag" src="${Countries.flagUrl(q.a2)}" alt="Bayrak">`
      : Countries.silhouetteSvg(q);

    // Yanlış şıklar yakın ülkelerden seçilir: daha çok düşündürür
    const near = Countries.nearest(q, state.pool, 12);
    const options = U.shuffle([q, ...U.shuffle(near).slice(0, 3)]);
    $('quiz-choices').innerHTML = options
      .map((c) => `<button class="choice" data-id="${U.escapeHtml(c.id)}">${U.escapeHtml(Countries.label(c))}</button>`)
      .join('');
  }

  function answerChoice(id) {
    if (state.answered) return;
    state.answered = true;
    const q = current();
    const correct = id === q.id;
    for (const btn of $('quiz-choices').querySelectorAll('.choice')) {
      btn.disabled = true;
      if (btn.dataset.id === q.id) btn.classList.add('correct');
      else if (btn.dataset.id === id) btn.classList.add('wrong');
    }
    finishAnswer(correct, q);
  }

  function answerFind(id) {
    if (state.answered || state.kind !== 'find') return;
    state.answered = true;
    const q = current();
    const correct = id === q.id;
    const answerLayer = layersById.get(q.id);
    answerLayer.setStyle(RIGHT);
    answerLayer.bringToFront();
    if (!correct) {
      const clicked = layersById.get(id);
      clicked.setStyle(WRONG);
      map.flyToBounds(answerLayer.getBounds().extend(clicked.getBounds()), { padding: [40, 40], maxZoom: 5, duration: 0.8 });
    }
    finishAnswer(correct, q, correct ? null : Countries.byId(id));
  }

  function finishAnswer(correct, q, clicked = null) {
    if (correct) state.score += 1;
    $('quiz-score').textContent = `${state.score} doğru`;
    const fb = $('quiz-feedback');
    fb.className = correct ? 'ok' : 'bad';
    if (correct) fb.textContent = `Doğru! ${Countries.label(q)}`;
    else if (clicked) fb.textContent = `Yanlış, orası ${Countries.label(clicked)}. ${Countries.label(q)} yeşille gösterildi.`;
    else fb.textContent = `Yanlış. Doğru cevap: ${Countries.label(q)}`;

    const last = state.index >= state.questions.length - 1;
    $('quiz-next').textContent = last ? 'Sonucu gör' : 'Sonraki soru';
    $('quiz-next').hidden = false;
    $('quiz-next').focus();
  }

  function next() {
    if (!state.answered) return;
    if (state.index >= state.questions.length - 1) return finish();
    state.index += 1;
    renderQuestion();
  }

  function finish() {
    const key = `best.quiz.${state.kind}`;
    const best = store.get(key, 0);
    const isRecord = state.score > best;
    if (isRecord) store.set(key, state.score);

    $('quiz-question').hidden = true;
    $('quiz-end').hidden = false;
    $('quiz-progress').textContent = '';
    $('quiz-end-title').textContent = `${state.score} / ${state.questions.length} doğru`;
    let msg;
    const ratio = state.score / state.questions.length;
    if (ratio === 1) msg = 'Kusursuz! Gerçek bir coğrafya ustasısın.';
    else if (ratio >= 0.7) msg = 'Çok iyi!';
    else if (ratio >= 0.4) msg = 'Fena değil, biraz daha pratik!';
    else msg = 'Bir dahakine daha iyi olacak.';
    $('quiz-end-detail').textContent = isRecord ? `${msg} Yeni rekor!` : `${msg} Rekorun: ${best} / ${QUESTIONS}`;
  }

  function init(options) {
    $('quiz-choices').addEventListener('click', (e) => {
      const btn = e.target.closest('.choice');
      if (btn) answerChoice(btn.dataset.id);
    });
    $('quiz-next').addEventListener('click', next);
    $('quiz-again').addEventListener('click', () => start(state.kind, options.onMenu));
    document.addEventListener('keydown', (e) => {
      if ($('screen-quiz').hidden) return;
      if (e.key === 'Enter' && e.target.tagName !== 'BUTTON' && state.answered && !$('quiz-next').hidden) {
        e.preventDefault();
        next();
      }
      // 1-4 tuşlarıyla şık seçimi
      const n = Number(e.key);
      if (n >= 1 && n <= 4 && state.kind !== 'find') {
        const btn = $('quiz-choices').querySelectorAll('.choice')[n - 1];
        if (btn) answerChoice(btn.dataset.id);
      }
    });
  }

  function best(kind) {
    return store.get(`best.quiz.${kind}`, null);
  }

  return { init, start, best, QUESTIONS };
})();
