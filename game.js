/* Sokak görüntüsü modları: Klasik, Günlük meydan okuma, Ülke serisi
 * Görüntüler: Mapillary (mapillary-js + Graph API). Harita: Leaflet + OpenStreetMap.
 */
window.Street = (() => {
  'use strict';

  const { $, show, store, setLoading, fmt, formatKm } = U;

  const ROUNDS = 5;
  const MAX_POINTS = 5000;
  const SCORE_SCALE_KM = 2000;   // Puanın uzaklıkla ne hızla düştüğü
  const SEARCH_BOX_DEG = 0.01;   // Bir denemede aranan kutunun yarı genişliği (~1 km)
  const MAX_ATTEMPTS = 30;       // Bir tur için en fazla konum arama denemesi

  const state = {
    mode: 'classic',      // classic | daily | streak
    token: '',
    session: 0,           // Menüye dönünce yarım kalan yüklemeleri iptal etmek için
    round: 0,
    results: [],
    target: null,         // { lat, lng, imageId, country }
    guess: null,          // L.LatLng (klasik / günlük)
    guessCountry: null,   // ülke (seri)
    streak: 0,
    rng: Math.random,
    usedSeeds: new Set(),
    daily: null,          // { key, number, date }
  };

  let onMenu = () => {};
  let viewer = null;
  let guessMap = null;
  let guessMarker = null;
  let countryLayer = null;
  let selectedLayer = null;
  let resultMap = null;
  let resultLayer = null;

  class TokenError extends Error {}

  const COUNTRY_STYLE = { color: '#5b6577', weight: 0.7, fillColor: '#ffb547', fillOpacity: 0 };
  const COUNTRY_HOVER = { fillOpacity: 0.25 };
  const COUNTRY_SELECTED = { color: '#1f6fe0', weight: 2, fillColor: '#4f9dff', fillOpacity: 0.45 };

  // ---------- Puan ----------

  function scoreFor(km) {
    if (km < 0.05) return MAX_POINTS;
    return Math.round(MAX_POINTS * Math.exp(-km / SCORE_SCALE_KM));
  }

  function totalScore(results = state.results) {
    return results.reduce((sum, r) => sum + (r.points || 0), 0);
  }

  // ---------- Konum bulma ----------

  function pickSeed() {
    const all = window.NEREYIZ_SEEDS;
    let candidates = all.map((s, i) => i).filter((i) => !state.usedSeeds.has(i));
    if (candidates.length === 0) {
      state.usedSeeds.clear();
      candidates = all.map((s, i) => i);
    }
    const index = candidates[Math.floor(state.rng() * candidates.length)];
    return { seed: all[index], index };
  }

  function jitter([lat, lng, radiusKm]) {
    const r = radiusKm * Math.sqrt(state.rng());
    const theta = state.rng() * 2 * Math.PI;
    return {
      lat: lat + (r * Math.cos(theta)) / 111,
      lng: lng + (r * Math.sin(theta)) / (111 * Math.cos((lat * Math.PI) / 180)),
    };
  }

  async function queryImages(center) {
    const b = SEARCH_BOX_DEG;
    const bbox = [center.lng - b, center.lat - b, center.lng + b, center.lat + b]
      .map((v) => v.toFixed(6)).join(',');
    const url = 'https://graph.mapillary.com/images' +
      `?access_token=${encodeURIComponent(state.token)}` +
      '&fields=id,geometry,is_pano' +
      `&bbox=${bbox}&limit=60`;

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10000);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) {
        const e = json.error || {};
        if (res.status === 401 || res.status === 403 || e.code === 190 || e.type === 'OAuthException') {
          throw new TokenError('Mapillary anahtarı geçersiz görünüyor. Lütfen kontrol et.');
        }
        return { images: [], apiError: e.message || `HTTP ${res.status}` };
      }
      const images = (json.data || []).filter((img) => img.geometry && img.geometry.coordinates);
      return { images, apiError: null };
    } catch (err) {
      if (err instanceof TokenError) throw err;
      return { images: [], apiError: 'bağlantı hatası' };
    } finally {
      clearTimeout(timer);
    }
  }

  async function findLocation() {
    let errorsInRow = 0;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const { seed, index } = pickSeed();
      const { images, apiError } = await queryImages(jitter(seed));
      // Görüntü seçimi her zaman rastgele sayı tüketsin: günlük modda herkes aynı sırayı izler
      const pickRoll = state.rng();
      if (apiError) {
        if (++errorsInRow >= 4) {
          throw new Error(`Mapillary yanıt vermedi (${apiError}). Anahtarını kontrol et ya da biraz sonra tekrar dene.`);
        }
        continue;
      }
      errorsInRow = 0;
      if (images.length === 0) continue;

      // 360° görüntüleri tercih et; sırayı sabitle ki günlük modda herkese aynısı çıksın
      const panos = images.filter((img) => img.is_pano);
      const pool = (panos.length ? panos : images).sort((a, b) => String(a.id).localeCompare(String(b.id)));
      const img = pool[Math.floor(pickRoll * pool.length)];
      const [lng, lat] = img.geometry.coordinates;

      let country = null;
      if (state.mode === 'streak') {
        country = Countries.find(lat, lng);
        if (!country) continue;
      }
      state.usedSeeds.add(index);
      return { lat, lng, imageId: img.id, country };
    }
    throw new Error('Uygun bir konum bulunamadı. İnternet bağlantını kontrol edip tekrar dene.');
  }

  // ---------- Görüntüleyici ----------

  async function showImage(imageId) {
    if (!viewer) {
      viewer = new mapillary.Viewer({
        accessToken: state.token,
        container: 'viewer',
        imageId,
        component: { cover: false },
      });
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Görüntü yüklenemedi')), 15000);
        const onImage = () => { clearTimeout(timer); viewer.off('image', onImage); resolve(); };
        viewer.on('image', onImage);
      });
    } else {
      await viewer.moveTo(imageId);
    }
    viewer.resize();
  }

  // ---------- Tahmin haritası ----------

  function initGuessMap() {
    if (guessMap) return;
    guessMap = L.map('guess-map', { worldCopyJump: true }).setView([25, 10], 1);
    U.addTiles(guessMap);
    guessMap.on('click', (e) => {
      if (state.mode === 'streak') return;   // seride ülkeye tıklanır
      state.guess = e.latlng.wrap();
      if (guessMarker) guessMarker.setLatLng(e.latlng);
      else guessMarker = L.marker(e.latlng, { icon: U.pinIcon('guess') }).addTo(guessMap);
      setGuessButton('Tahmin et', true);
    });
    $('guess-map').addEventListener('transitionend', () => guessMap.invalidateSize());
  }

  function ensureCountryLayer() {
    if (countryLayer) return;
    countryLayer = L.geoJSON(Countries.featureCollection(), {
      renderer: L.canvas({ padding: 0.5 }),
      style: () => COUNTRY_STYLE,
      onEachFeature: (feature, layer) => {
        layer.on('click', () => selectCountry(feature.properties.id, layer));
        layer.on('mouseover', () => { if (layer !== selectedLayer) layer.setStyle(COUNTRY_HOVER); });
        layer.on('mouseout', () => { if (layer !== selectedLayer) layer.setStyle(COUNTRY_STYLE); });
      },
    });
  }

  function selectCountry(id, layer) {
    if (selectedLayer) selectedLayer.setStyle(COUNTRY_STYLE);
    selectedLayer = layer;
    layer.setStyle(COUNTRY_SELECTED);
    state.guessCountry = Countries.byId(id);
    setGuessButton(`Tahmin et: ${state.guessCountry.name}`, true);
  }

  function setGuessButton(text, enabled) {
    const btn = $('btn-guess');
    btn.textContent = text;
    btn.disabled = !enabled;
  }

  function resetGuessMap() {
    state.guess = null;
    state.guessCountry = null;
    if (guessMarker) { guessMarker.remove(); guessMarker = null; }
    if (selectedLayer) { selectedLayer.setStyle(COUNTRY_STYLE); selectedLayer = null; }

    if (state.mode === 'streak') {
      ensureCountryLayer();
      if (!guessMap.hasLayer(countryLayer)) countryLayer.addTo(guessMap);
      setGuessButton('Haritada bir ülke seç', false);
    } else {
      if (countryLayer && guessMap.hasLayer(countryLayer)) countryLayer.remove();
      setGuessButton('Haritaya iğne koy', false);
    }
    $('guess-box').classList.remove('open');
    guessMap.setView([25, 10], 1);
    guessMap.invalidateSize();
  }

  function updateHud() {
    if (state.mode === 'streak') {
      $('hud-k1').textContent = 'Seri';
      $('hud-v1').textContent = String(state.streak);
      $('hud-k2').textContent = 'Rekor';
      $('hud-v2').textContent = String(store.get('best.streak', 0));
    } else {
      $('hud-k1').textContent = state.mode === 'daily' ? `Günlük #${state.daily.number}` : 'Tur';
      $('hud-v1').textContent = `${Math.min(state.round + 1, ROUNDS)} / ${ROUNDS}`;
      $('hud-k2').textContent = 'Puan';
      $('hud-v2').textContent = fmt(totalScore());
    }
  }

  // ---------- Oyun akışı ----------

  async function start(mode, token) {
    const session = ++state.session;
    if (viewer && token !== state.token) { viewer.remove(); viewer = null; }
    Object.assign(state, {
      mode, token, round: 0, results: [], target: null, streak: 0,
      rng: Math.random, daily: null,
    });
    state.usedSeeds.clear();

    if (mode === 'daily') {
      const now = new Date();
      state.daily = { key: U.todayKey(now), number: U.dailyNumber(now), date: now };
      const record = dailyRecord(state.daily.key);
      if (record) {
        // Bugün zaten oynandı (ya da yarıda bırakıldı): sonucu göster
        state.results = record.results;
        if (!record.done) store.set(`daily.${state.daily.key}`, { ...record, done: true });
        return showFinal();
      }
      state.rng = U.seededRandom(`nereyiz-gunluk-${state.daily.key}`);
    }

    if (mode === 'streak') {
      setLoading(true, 'Ülke sınırları yükleniyor…');
      try {
        await Countries.load();
      } catch (err) {
        setLoading(false);
        return onMenu(err.message);
      }
      if (session !== state.session) return;
    }

    startRound();
  }

  async function startRound() {
    const session = state.session;
    show('screen-game');
    initGuessMap();
    resetGuessMap();
    updateHud();
    setLoading(true, 'Konum aranıyor…');

    for (let tries = 0; tries < 3; tries++) {
      try {
        const target = await findLocation();
        if (session !== state.session) return;
        state.target = target;
        setLoading(true, 'Görüntü yükleniyor…');
        await showImage(target.imageId);
        if (session !== state.session) return;
        setLoading(false);
        // Günlük hak, ilk görüntü ekrana geldiği anda kullanılmış sayılır
        if (state.mode === 'daily' && state.round === 0) {
          store.set(`daily.${state.daily.key}`, { results: [], done: false, started: true });
        }
        return;
      } catch (err) {
        if (session !== state.session) return;
        if (err instanceof TokenError) { setLoading(false); return onMenu(err.message, true); }
        if (tries === 2 || /Mapillary yanıt/.test(err.message)) { setLoading(false); return onMenu(err.message); }
        setLoading(true, 'Başka bir konum deneniyor…');
      }
    }
  }

  function submitGuess() {
    if (!state.target || $('screen-game').hidden || !$('loading').hidden) return;
    if (state.mode === 'streak') return submitCountryGuess();
    if (!state.guess) return;

    const target = { lat: state.target.lat, lng: state.target.lng };
    const guess = { lat: state.guess.lat, lng: state.guess.lng };
    const km = U.haversineKm(target, guess);
    const points = scoreFor(km);
    state.results.push({ target, guess, km, points });
    state.round += 1;
    if (state.mode === 'daily') {
      store.set(`daily.${state.daily.key}`, { results: state.results, done: false, started: true });
    }
    showRoundResult();
  }

  function submitCountryGuess() {
    if (!state.guessCountry) return;
    const answer = state.target.country;
    const correct = state.guessCountry.id === answer.id;
    if (correct) {
      state.streak += 1;
      if (state.streak > store.get('best.streak', 0)) store.set('best.streak', state.streak);
    }
    showStreakResult(correct, answer, state.guessCountry);
  }

  // ---------- Sonuç ekranları ----------

  function ensureResultMap() {
    if (!resultMap) {
      resultMap = L.map('result-map', { worldCopyJump: true });
      U.addTiles(resultMap);
      resultLayer = L.layerGroup().addTo(resultMap);
    }
    resultLayer.clearLayers();
  }

  function openResult({ final = false } = {}) {
    $('screen-result').classList.toggle('final', final);
    show('screen-result');
    ensureResultMap();
    $('summary').hidden = true;
    $('share').hidden = true;
    $('board').hidden = true;
    $('result-bar-wrap').hidden = false;
    $('btn-next').hidden = false;
  }

  function drawGuessLine(r, label = '') {
    L.polyline([r.guess, r.target], { color: '#1b2433', weight: 3, dashArray: '6 8' }).addTo(resultLayer);
    L.marker(r.guess, { icon: U.pinIcon('guess') }).addTo(resultLayer);
    L.marker(r.target, { icon: U.pinIcon('target', label) }).addTo(resultLayer);
  }

  function fitResult(bounds) {
    resultMap.invalidateSize();
    resultMap.fitBounds(bounds, { padding: [60, 60], maxZoom: 15 });
  }

  function showRoundResult() {
    const r = state.results[state.results.length - 1];
    openResult();
    drawGuessLine(r);
    fitResult(L.latLngBounds([r.guess, r.target]));

    $('result-title').textContent = `${fmt(r.points)} puan`;
    $('result-detail').textContent =
      `Tahminin gerçek konumdan ${formatKm(r.km)} uzaktaydı. Toplam: ${fmt(totalScore())}`;
    animateBar(r.points / MAX_POINTS);
    $('btn-next').textContent = state.round >= ROUNDS ? 'Sonuçları gör' : 'Sonraki tur';
  }

  function showStreakResult(correct, answer, guessed) {
    openResult({ final: !correct });
    $('result-bar-wrap').hidden = true;

    const answerLayer = L.geoJSON(Countries.toFeature(answer), {
      style: { color: '#1f9d5c', weight: 2, fillColor: '#4ad18a', fillOpacity: 0.4 },
    }).addTo(resultLayer);
    let bounds = answerLayer.getBounds();
    if (!correct) {
      const guessLayer = L.geoJSON(Countries.toFeature(guessed), {
        style: { color: '#c23a3a', weight: 2, fillColor: '#ff6b6b', fillOpacity: 0.35 },
      }).addTo(resultLayer);
      bounds = bounds.extend(guessLayer.getBounds());
    }
    L.marker([state.target.lat, state.target.lng], { icon: U.pinIcon('target') }).addTo(resultLayer);
    resultMap.invalidateSize();
    resultMap.fitBounds(bounds, { padding: [40, 40], maxZoom: 6 });

    const best = store.get('best.streak', 0);
    if (correct) {
      $('result-title').textContent = `Doğru! Burası ${answer.name}`;
      $('result-detail').textContent = `Serin: ${state.streak}  ·  Rekorun: ${best}`;
      $('btn-next').textContent = 'Devam et';
    } else {
      $('result-title').textContent = `Yanlış! Burası ${answer.name}`;
      const record = state.streak > 0 && state.streak === best ? ' Yeni rekor!' : ` Rekorun: ${best}`;
      $('result-detail').textContent =
        `Senin cevabın: ${guessed.name}. Serin ${state.streak} ülkede bitti.${record}`;
      $('btn-next').textContent = 'Yeni seri başlat';
    }
  }

  function dailyEmoji(points) {
    if (points == null) return '⬛';
    if (points >= 4000) return '🟩';
    if (points >= 2500) return '🟨';
    if (points >= 1000) return '🟧';
    return '🟥';
  }

  function dailyShareText() {
    const d = state.daily;
    const squares = Array.from({ length: ROUNDS }, (_, i) =>
      dailyEmoji(state.results[i] ? state.results[i].points : null)).join('');
    return `Nereyiz? Günlük #${d.number} · ${U.longDate(d.date)}\n` +
      `${fmt(totalScore())} / ${fmt(ROUNDS * MAX_POINTS)}\n${squares}`;
  }

  function showFinal() {
    const total = totalScore();
    openResult({ final: true });

    const points = [];
    state.results.forEach((r, i) => {
      drawGuessLine(r, String(i + 1));
      points.push(r.guess, r.target);
    });
    if (points.length) fitResult(L.latLngBounds(points));
    else { resultMap.invalidateSize(); resultMap.setView([25, 10], 1); }

    animateBar(total / (ROUNDS * MAX_POINTS));

    const rows = Array.from({ length: ROUNDS }, (_, i) => {
      const r = state.results[i];
      return r
        ? `<tr><td>${i + 1}. tur</td><td>${formatKm(r.km)}</td><td>${fmt(r.points)}</td></tr>`
        : `<tr><td>${i + 1}. tur</td><td>oynanmadı</td><td>0</td></tr>`;
    }).join('');
    $('summary').innerHTML = `<tr><th>Tur</th><th>Uzaklık</th><th>Puan</th></tr>${rows}`;
    $('summary').hidden = false;

    if (state.mode === 'daily') {
      store.set(`daily.${state.daily.key}`, { results: state.results, done: true, started: true });
      const best = store.get('best.daily', 0);
      if (total > best) store.set('best.daily', total);
      $('result-title').textContent = `Günlük #${state.daily.number}: ${fmt(total)} / ${fmt(ROUNDS * MAX_POINTS)}`;
      $('result-detail').textContent = 'Yarın yeni konumlar gelecek. Sonucunu kopyalayıp arkadaşlarına gönder!';
      $('share-text').textContent = dailyShareText();
      $('share').hidden = false;
      $('btn-share').textContent = 'Sonucu kopyala';
      $('btn-next').hidden = true;
      Leaderboard.render(state.daily.key, state.results);
      return;
    }

    const best = store.get('best.classic', 0);
    const isRecord = total > best;
    if (isRecord) store.set('best.classic', total);
    $('result-title').textContent = `Oyun bitti: ${fmt(total)} / ${fmt(ROUNDS * MAX_POINTS)}`;
    $('result-detail').textContent = isRecord ? 'Yeni rekor!' : `En iyi skorun: ${fmt(best)}`;
    $('btn-next').textContent = 'Tekrar oyna';
  }

  function animateBar(ratio) {
    const bar = $('result-bar');
    bar.style.width = '0';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      bar.style.width = `${Math.max(0, Math.min(1, ratio)) * 100}%`;
    }));
  }

  function onNext() {
    if ($('screen-result').classList.contains('final')) return start(state.mode, state.token);
    if (state.mode !== 'streak' && state.round >= ROUNDS) return showFinal();
    startRound();
  }

  // Menüye dönmeden önce sorulacak bir şey var mı?
  function confirmLeave() {
    const record = state.mode === 'daily' && state.daily ? dailyRecord(state.daily.key) : null;
    const inDaily = !!record && !record.done;
    if (inDaily && !window.confirm('Günlük oyundan çıkarsan kalan turlar 0 puan sayılır. Çıkmak istiyor musun?')) {
      return false;
    }
    if (inDaily) {
      store.set(`daily.${state.daily.key}`, { results: state.results, done: true, started: true });
    }
    state.session++;
    setLoading(false);
    return true;
  }

  function init(options) {
    onMenu = options.onMenu;
    $('btn-guess').addEventListener('click', submitGuess);
    $('btn-next').addEventListener('click', onNext);
    $('btn-share').addEventListener('click', async () => {
      const ok = await U.copyText($('share-text').textContent);
      $('btn-share').textContent = ok ? 'Kopyalandı!' : 'Kopyalanamadı';
    });
    $('btn-map-toggle').addEventListener('click', () => {
      $('guess-box').classList.toggle('open');
      setTimeout(() => guessMap && guessMap.invalidateSize(), 250);
    });
    document.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && !$('screen-game').hidden && (state.guess || state.guessCountry)) {
        e.preventDefault();
        submitGuess();
      }
    });
  }

  // Sadece gerçekten başlamış günlük oyunlar sayılır. Görüntü hiç yüklenmeden
  // biten eski kayıtlar (ör. hatalı anahtar) yok sayılır ve silinir.
  function dailyRecord(key) {
    const record = store.get(`daily.${key}`);
    if (!record) return null;
    if (!record.started && !(record.results || []).length) {
      store.remove(`daily.${key}`);
      return null;
    }
    return record;
  }

  function dailyStatus() {
    const key = U.todayKey();
    const record = dailyRecord(key);
    if (!record) return 'Bugünkü oyun seni bekliyor';
    return `Bugün oynandı: ${fmt(totalScore(record.results))} puan`;
  }

  return { init, start, confirmLeave, dailyStatus };
})();
