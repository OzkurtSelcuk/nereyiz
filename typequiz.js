/* Yazarak bil quizleri: Ülkeler (harita), Başkentler, Bayraklar
 * Cevabı doğru yazdığın anda kabul edilir, kutu temizlenir; sırası serbest.
 */
window.TypeQuiz = (() => {
  'use strict';

  const { $, show, store, setLoading, escapeHtml } = U;

  const REGIONS = {
    world: { name: 'Tüm dünya', bounds: [[-56, -170], [75, 190]] },
    europe: { name: 'Avrupa', bounds: [[34, -25], [71, 50]] },
    asia: { name: 'Asya', bounds: [[-11, 25], [56, 150]] },
    africa: { name: 'Afrika', bounds: [[-36, -20], [38, 52]] },
    namerica: { name: 'Kuzey ve Orta Amerika', bounds: [[6, -170], [72, -52]] },
    samerica: { name: 'Güney Amerika', bounds: [[-56, -82], [13, -34]] },
    oceania: { name: 'Okyanusya', bounds: [[-48, 110], [10, 195]] },
  };

  const KINDS = {
    countries: {
      title: 'Ülkeleri yaz',
      prompt: 'Bir ülke adı yaz…',
      intro: 'Süre bitmeden bölgedeki bütün ülkeleri yaz. Bildiklerin haritada yeşile boyanır.',
      time: { world: 900, europe: 360, asia: 360, africa: 360, namerica: 300, samerica: 180, oceania: 180 },
    },
    capitals: {
      title: 'Başkentler',
      prompt: 'Bir başkent yaz…',
      intro: 'Ülkelerin başkentlerini istediğin sırayla yaz. Yerel yazımlar da kabul edilir (Viyana / Wien).',
      time: { world: 900, europe: 360, asia: 360, africa: 360, namerica: 300, samerica: 180, oceania: 180 },
    },
    flags: {
      title: 'Bayrakları yaz',
      prompt: 'Bir ülke adı yaz…',
      intro: 'Bayraklara bak ve ülkeleri yaz. Doğru yazdığın ad bayrağın altına yerleşir.',
      time: { world: 900, europe: 360, asia: 360, africa: 360, namerica: 300, samerica: 180, oceania: 180 },
    },
  };

  const SMALL_KM2 = 5000;   // Bundan küçük ülkeler haritada nokta olarak da gösterilir

  const state = {
    kind: 'countries', region: 'europe', items: [], index: new Map(),
    found: 0, timeLeft: 0, timer: null, running: false, finished: false,
  };

  let map = null;
  let mapLayer = null;

  // ---------- Eşleştirme ----------

  function norm(s) {
    return String(s)
      .toLocaleLowerCase('tr')
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/ı/g, 'i')
      .replace(/[^a-z0-9]/g, '');
  }

  // Cevap dili: Türkçe (tr) ya da İngilizce (en)
  const isEn = () => U.lang() === 'en';
  const nameOf = (meta) => (isEn() ? meta.en : meta.name);
  const capitalOf = (meta) => (isEn() ? meta.enCap : meta.capital);
  const answerOf = (meta) => (state.kind === 'capitals' ? capitalOf(meta) : nameOf(meta));
  const byName = (a, b) => nameOf(a.meta).localeCompare(nameOf(b.meta), U.lang());

  function answersFor(meta) {
    if (state.kind === 'capitals') {
      return isEn() ? [meta.enCap, ...meta.enCapAlt] : [meta.capital, ...meta.capAlt];
    }
    return isEn() ? [meta.en, ...meta.enAlt] : [meta.name, ...meta.alt];
  }

  function buildItems() {
    const pool = window.NEREYIZ_META.filter((m) => state.region === 'world' || m.regions.includes(state.region));
    state.items = pool.map((meta) => ({ meta, found: false, el: null, layers: [] }));
    state.index = new Map();
    for (const item of state.items) {
      for (const answer of answersFor(item.meta)) {
        const key = norm(answer);
        if (!key) continue;
        if (!state.index.has(key)) state.index.set(key, []);
        const list = state.index.get(key);
        if (!list.includes(item)) list.push(item);
      }
    }
  }

  let pending = null;

  // Yazılan, henüz bilinmeyen başka bir cevabın başı mı? (Nijer → Nijerya, Gine → Gine-Bissau)
  function isPrefixOfOpenAnswer(key, item) {
    for (const [k, list] of state.index) {
      if (k.length > key.length && k.startsWith(key) && list.some((i) => !i.found && i !== item)) return true;
    }
    return false;
  }

  function tryAnswer() {
    if (!state.running) return;
    clearTimeout(pending);
    const input = $('tq-input');
    const key = norm(input.value);
    input.classList.remove('dup');
    const list = state.index.get(key);
    if (!list) return;
    const item = list.find((i) => !i.found);
    if (!item) {
      input.classList.add('dup');
      return;
    }
    if (isPrefixOfOpenAnswer(key, item)) {
      // Kısa süre yazmaya devam etmezse kısa olanı kabul et
      pending = setTimeout(() => { if (norm(input.value) === key) accept(item); }, 900);
      return;
    }
    accept(item);
  }

  function accept(item) {
    if (!state.running || item.found) return;
    const input = $('tq-input');
    markFound(item);
    input.value = '';
    input.classList.remove('dup');
    if (state.found === state.items.length) finish(true);
  }

  function markFound(item) {
    item.found = true;
    state.found += 1;
    updateCounter();
    if (state.kind === 'countries') {
      for (const l of item.layers) l.setStyle(STYLE.found);
      const chip = document.createElement('span');
      chip.className = 'chip found';
      chip.textContent = nameOf(item.meta);
      $('tq-found').prepend(chip);
    } else {
      const slot = item.el.querySelector('.answer');
      slot.textContent = answerOf(item.meta);
      item.el.classList.add('found');
    }
    flash(item);
  }

  function flash(item) {
    const target = item.el;
    if (!target) return;
    target.classList.remove('flash');
    void target.offsetWidth;
    target.classList.add('flash');
    if (state.kind !== 'countries') target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  // ---------- Görünüm ----------

  const STYLE = {
    base: { color: '#8a7f6a', weight: 0.6, fillColor: '#efe6d2', fillOpacity: 1 },
    other: { color: '#b9b2a2', weight: 0.4, fillColor: '#d9d4c7', fillOpacity: 1 },
    found: { color: '#1f7a4a', weight: 1, fillColor: '#4ad18a', fillOpacity: 1 },
    missed: { color: '#a52a2a', weight: 1, fillColor: '#ff6b6b', fillOpacity: 1 },
  };

  function shiftLng(coords, shift) {
    if (!shift) return coords;
    return coords.map((poly) => poly.map((ring) => ring.map(([x, y]) => [x < -30 ? x + 360 : x, y])));
  }

  function renderMap() {
    if (!map) {
      map = L.map('tq-map', { minZoom: 1, maxZoom: 7, attributionControl: false, zoomSnap: 0.25 });
    }
    if (mapLayer) mapLayer.remove();
    mapLayer = L.layerGroup().addTo(map);
    const shift = state.region === 'oceania';
    const renderer = L.canvas({ padding: 0.5 });
    const byA2 = new Map(state.items.map((i) => [i.meta.a2, i]));

    for (const c of Countries.all) {
      const item = c.a2 ? byA2.get(c.a2) : null;
      const feature = Countries.toFeature(c);
      feature.geometry.coordinates = shiftLng(feature.geometry.coordinates, shift);
      const layer = L.geoJSON(feature, { renderer, style: () => (item ? STYLE.base : STYLE.other), interactive: false });
      layer.addTo(mapLayer);
      if (item) item.layers.push(layer);
    }
    // Küçük ülkeler ve sınırı olmayanlar için nokta
    for (const item of state.items) {
      if (item.layers.length && item.meta.area >= SMALL_KM2) continue;
      let [lat, lng] = item.meta.latlng;
      if (shift && lng < -30) lng += 360;
      const dot = L.circleMarker([lat, lng], {
        renderer, radius: 5, interactive: false, ...STYLE.base, weight: 1.2, color: '#6b6250',
      }).addTo(mapLayer);
      item.layers.push(dot);
    }
    map.invalidateSize();
    map.fitBounds(REGIONS[state.region].bounds);
  }

  function renderList() {
    const box = $('tq-grid');
    box.innerHTML = '';
    // Bayraklar karışık sırada (alfabetik sıra ipucu verirdi), başkentler ülke adına göre
    const items = state.kind === 'flags'
      ? U.shuffle(state.items)
      : state.items.slice().sort(byName);
    box.className = state.kind === 'flags' ? 'tq-flags' : 'tq-table';
    for (const item of items) {
      const el = document.createElement('div');
      el.className = 'tq-item';
      if (state.kind === 'flags') {
        el.innerHTML = `<img src="${Countries.flagUrl(item.meta.a2)}" alt="" loading="lazy"><span class="answer"></span>`;
      } else {
        el.innerHTML = `<span class="q">${escapeHtml(nameOf(item.meta))}</span><span class="answer"></span>`;
      }
      item.el = el;
      box.appendChild(el);
    }
  }

  function updateCounter() {
    $('tq-count').textContent = `${state.found} / ${state.items.length}`;
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function updateTimer() {
    $('tq-timer').textContent = formatTime(state.timeLeft);
    $('tq-timer').classList.toggle('low', state.running && state.timeLeft <= 30);
  }

  // ---------- Akış ----------

  function bestKey(kind = state.kind, region = state.region) {
    return `best.type.${kind}.${region}`;
  }

  function open(kind, onMenu) {
    state.kind = kind;
    stopTimer();
    show('screen-typing');
    $('tq-title').textContent = KINDS[kind].title;
    $('tq-setup').hidden = false;
    $('tq-play').hidden = true;
    $('tq-intro').textContent = KINDS[kind].intro +
      (isEn() ? ' Cevap dili: İngilizce (menüden değiştirebilirsin).' : '');
    renderRegionChoices();
    state.onMenu = onMenu;
  }

  function renderRegionChoices() {
    const box = $('tq-regions');
    box.innerHTML = Object.entries(REGIONS).map(([id, r]) => {
      const count = window.NEREYIZ_META.filter((m) => id === 'world' || m.regions.includes(id)).length;
      const best = store.get(bestKey(state.kind, id));
      const bestText = best ? `Rekor: ${best.score} / ${best.total}` : `${count} ülke`;
      return `<button class="mode region" data-region="${id}">
        <strong>${r.name}</strong>
        <span>${formatTime(KINDS[state.kind].time[id])} dakika</span>
        <em>${bestText}</em>
      </button>`;
    }).join('');
  }

  async function begin(region) {
    state.region = region;
    if (state.kind === 'countries') {
      setLoading(true, 'Harita yükleniyor…');
      try {
        await Countries.load();
      } catch (err) {
        setLoading(false);
        return state.onMenu(err.message);
      }
      setLoading(false);
    }

    buildItems();
    state.found = 0;
    state.finished = false;
    state.timeLeft = KINDS[state.kind].time[region];

    $('tq-setup').hidden = true;
    $('tq-play').hidden = false;
    $('tq-play').dataset.kind = state.kind;
    $('tq-result').hidden = true;
    Leaderboard.hideTyping();
    $('tq-found').innerHTML = '';
    $('tq-region-name').textContent = REGIONS[region].name;
    $('tq-giveup').hidden = false;
    const input = $('tq-input');
    input.value = '';
    input.disabled = false;
    input.placeholder = KINDS[state.kind].prompt + (isEn() ? ' (İngilizce)' : '');
    input.classList.remove('dup');

    if (state.kind === 'countries') renderMap();
    else renderList();

    updateCounter();
    updateTimer();
    state.running = true;
    input.focus();
    stopTimer();
    state.timer = setInterval(() => {
      state.timeLeft -= 1;
      updateTimer();
      if (state.timeLeft <= 0) finish(false);
    }, 1000);
  }

  function stopTimer() {
    if (state.timer) clearInterval(state.timer);
    state.timer = null;
  }

  function finish(allFound) {
    if (state.finished) return;
    state.finished = true;
    state.running = false;
    stopTimer();
    $('tq-input').disabled = true;
    $('tq-giveup').hidden = true;

    // Bilinmeyenleri kırmızıyla göster
    const missed = state.items.filter((i) => !i.found)
      .sort(byName);
    for (const item of missed) {
      if (state.kind === 'countries') {
        for (const l of item.layers) l.setStyle(STYLE.missed);
        const chip = document.createElement('span');
        chip.className = 'chip missed';
        chip.textContent = nameOf(item.meta);
        $('tq-found').appendChild(chip);
      } else {
        item.el.classList.add('missed');
        item.el.querySelector('.answer').textContent = answerOf(item.meta);
      }
    }

    const total = state.items.length;
    const used = KINDS[state.kind].time[state.region] - state.timeLeft;
    const best = store.get(bestKey());
    const better = !best || state.found > best.score || (state.found === best.score && used < best.used);
    if (better) store.set(bestKey(), { score: state.found, total, used });

    const pct = Math.round((state.found / total) * 100);
    let title;
    if (allFound) title = `Hepsini bildin! ${formatTime(used)} sürede`;
    else if (state.timeLeft <= 0) title = `Süre doldu: ${state.found} / ${total} (%${pct})`;
    else title = `${state.found} / ${total} (%${pct})`;
    $('tq-result-title').textContent = title;
    $('tq-result-detail').textContent = better
      ? 'Yeni rekor!'
      : `Rekorun: ${best.score} / ${best.total}`;
    $('tq-result').hidden = false;
    $('tq-result').scrollIntoView({ block: 'nearest' });

    Leaderboard.renderTyping({
      kind: state.kind,
      kindName: KINDS[state.kind].title,
      region: state.region,
      regionName: REGIONS[state.region].name,
      score: state.found,
      total,
      used,
    });
  }

  function giveUp() {
    if (!state.running) return;
    if (window.confirm('Pes edip cevapları görmek istiyor musun?')) finish(false);
  }

  function leave() {
    state.running = false;
    stopTimer();
  }

  function init(options) {
    state.onMenu = options.onMenu;
    $('tq-regions').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-region]');
      if (btn) begin(btn.dataset.region);
    });
    $('tq-input').addEventListener('input', tryAnswer);
    $('tq-input').addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.target.value = ''; e.target.classList.remove('dup'); }
    });
    $('tq-giveup').addEventListener('click', giveUp);
    $('tq-again').addEventListener('click', () => begin(state.region));
    $('tq-choose').addEventListener('click', () => open(state.kind, state.onMenu));
  }

  function bestSummary(kind) {
    const scores = Object.keys(REGIONS)
      .map((r) => store.get(bestKey(kind, r)))
      .filter(Boolean);
    if (!scores.length) return '';
    const full = scores.filter((s) => s.score === s.total).length;
    return full ? `${full} bölge tamamlandı` : `${scores.length} bölge denendi`;
  }

  return { init, open, leave, bestSummary, norm, KINDS, REGIONS };
})();
