/* Nereyiz? — konum tahmin oyunu
 * Sokak görüntüleri: Mapillary (mapillary-js + Graph API)
 * Harita: Leaflet + CARTO karoları
 */
(() => {
  'use strict';

  const ROUNDS = 5;
  const MAX_POINTS = 5000;
  const SCORE_SCALE_KM = 2000;      // Puanın ne hızla düştüğü (dünya haritası ölçeği)
  const SEARCH_BOX_DEG = 0.01;      // Bir denemede aranan kutunun yarı genişliği (~1 km)
  const MAX_ATTEMPTS = 30;          // Bir tur için en fazla konum arama denemesi
  const TOKEN_KEY = 'nereyiz.token';
  const BEST_KEY = 'nereyiz.best';

  const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  const TILE_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

  const $ = (id) => document.getElementById(id);

  const state = {
    token: '',
    round: 0,
    results: [],      // { target:{lat,lng}, guess:{lat,lng}, km, points }
    target: null,     // {lat, lng, imageId}
    guess: null,      // L.LatLng
    usedSeeds: new Set(),
  };

  let viewer = null;
  let guessMap = null;
  let guessMarker = null;
  let resultMap = null;
  let resultLayer = null;

  class TokenError extends Error {}

  // ---------- Yardımcılar ----------

  function show(screenId) {
    for (const id of ['screen-start', 'screen-game', 'screen-result']) {
      $(id).hidden = id !== screenId;
    }
  }

  function haversineKm(a, b) {
    const R = 6371;
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  function scoreFor(km) {
    if (km < 0.05) return MAX_POINTS;
    return Math.round(MAX_POINTS * Math.exp(-km / SCORE_SCALE_KM));
  }

  function formatKm(km) {
    if (km < 1) return `${Math.round(km * 1000)} m`;
    if (km < 100) return `${km.toFixed(1).replace('.', ',')} km`;
    return `${Math.round(km).toLocaleString('tr-TR')} km`;
  }

  function fmt(n) {
    return n.toLocaleString('tr-TR');
  }

  function pinIcon(kind, label = '') {
    return L.divIcon({
      className: '',
      html: `<div class="pin ${kind} ${label ? 'pin-label' : ''}">${label}</div>`,
      iconSize: [24, 24],
      iconAnchor: [12, 12],
    });
  }

  function addTiles(map) {
    L.tileLayer(TILE_URL, { attribution: TILE_ATTR, maxZoom: 19 }).addTo(map);
  }

  function setLoading(on, text = 'Konum aranıyor…') {
    $('loading').hidden = !on;
    $('loading-text').textContent = text;
  }

  // ---------- Konum bulma ----------

  function pickSeed() {
    const all = window.NEREYIZ_SEEDS;
    let candidates = all.filter((_, i) => !state.usedSeeds.has(i));
    if (candidates.length === 0) {
      state.usedSeeds.clear();
      candidates = all;
    }
    const seed = candidates[Math.floor(Math.random() * candidates.length)];
    return { seed, index: all.indexOf(seed) };
  }

  function jitter(seed) {
    // Tohum noktası etrafında, verilen yarıçap içinde rastgele bir nokta
    const [lat, lng, radiusKm] = seed;
    const r = radiusKm * Math.sqrt(Math.random());
    const theta = Math.random() * 2 * Math.PI;
    const dLat = (r * Math.cos(theta)) / 111;
    const dLng = (r * Math.sin(theta)) / (111 * Math.cos((lat * Math.PI) / 180));
    return { lat: lat + dLat, lng: lng + dLng };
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
      if (apiError) {
        // Üst üste hata geliyorsa beklemeden vazgeç
        if (++errorsInRow >= 4) {
          throw new Error(`Mapillary yanıt vermedi (${apiError}). Anahtarını kontrol et ya da biraz sonra tekrar dene.`);
        }
        continue;
      }
      errorsInRow = 0;
      if (images.length === 0) continue;

      // 360° görüntüleri tercih et
      const panos = images.filter((img) => img.is_pano);
      const pool = panos.length ? panos : images;
      const img = pool[Math.floor(Math.random() * pool.length)];
      state.usedSeeds.add(index);
      const [lng, lat] = img.geometry.coordinates;
      return { lat, lng, imageId: img.id };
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
        const onImage = () => { viewer.off('image', onImage); resolve(); };
        viewer.on('image', onImage);
        setTimeout(() => reject(new Error('Görüntü yüklenemedi')), 15000);
      });
    } else {
      await viewer.moveTo(imageId);
    }
    viewer.resize();
  }

  // ---------- Tahmin haritası ----------

  function initGuessMap() {
    if (guessMap) return;
    guessMap = L.map('guess-map', { worldCopyJump: true, zoomControl: true }).setView([25, 10], 1);
    addTiles(guessMap);
    guessMap.on('click', (e) => {
      state.guess = e.latlng.wrap();
      if (guessMarker) guessMarker.setLatLng(e.latlng);
      else guessMarker = L.marker(e.latlng, { icon: pinIcon('guess') }).addTo(guessMap);
      const btn = $('btn-guess');
      btn.disabled = false;
      btn.textContent = 'Tahmin et';
    });

    // Kutu büyüyüp küçülünce harita boyutunu güncelle
    $('guess-map').addEventListener('transitionend', () => guessMap.invalidateSize());
  }

  function resetGuessMap() {
    state.guess = null;
    if (guessMarker) { guessMarker.remove(); guessMarker = null; }
    const btn = $('btn-guess');
    btn.disabled = true;
    btn.textContent = 'Haritaya iğne koy';
    $('guess-box').classList.remove('open');
    guessMap.setView([25, 10], 1);
    guessMap.invalidateSize();
  }

  // ---------- Oyun akışı ----------

  async function startRound() {
    show('screen-game');
    initGuessMap();
    resetGuessMap();
    $('hud-round').textContent = `${state.round + 1} / ${ROUNDS}`;
    $('hud-score').textContent = fmt(totalScore());
    setLoading(true);

    for (let tries = 0; tries < 3; tries++) {
      try {
        state.target = await findLocation();
        setLoading(true, 'Görüntü yükleniyor…');
        await showImage(state.target.imageId);
        setLoading(false);
        return;
      } catch (err) {
        if (err instanceof TokenError) return backToStart(err.message, true);
        if (tries === 2) return backToStart(err.message);
        setLoading(true, 'Başka bir konum deneniyor…');
      }
    }
  }

  function totalScore() {
    return state.results.reduce((sum, r) => sum + r.points, 0);
  }

  function submitGuess() {
    if (!state.guess || !state.target) return;
    const target = { lat: state.target.lat, lng: state.target.lng };
    const guess = { lat: state.guess.lat, lng: state.guess.lng };
    const km = haversineKm(target, guess);
    const points = scoreFor(km);
    state.results.push({ target, guess, km, points });
    state.round += 1;
    showRoundResult();
  }

  function ensureResultMap() {
    if (!resultMap) {
      resultMap = L.map('result-map', { worldCopyJump: true });
      addTiles(resultMap);
      resultLayer = L.layerGroup().addTo(resultMap);
    }
    resultLayer.clearLayers();
  }

  function drawResult(r, label = '') {
    L.polyline([r.guess, r.target], { color: '#1b2433', weight: 3, dashArray: '6 8' }).addTo(resultLayer);
    L.marker(r.guess, { icon: pinIcon('guess') }).addTo(resultLayer);
    L.marker(r.target, { icon: pinIcon('target', label) }).addTo(resultLayer);
  }

  function fitResult(points) {
    resultMap.invalidateSize();
    const bounds = L.latLngBounds(points);
    resultMap.fitBounds(bounds, { padding: [60, 60], maxZoom: 15 });
  }

  function showRoundResult() {
    const r = state.results[state.results.length - 1];
    const screen = $('screen-result');
    screen.classList.remove('final');
    show('screen-result');
    ensureResultMap();
    drawResult(r);
    fitResult([r.guess, r.target]);

    $('result-title').textContent = `${fmt(r.points)} puan`;
    $('result-detail').textContent =
      `Tahminin gerçek konumdan ${formatKm(r.km)} uzaktaydı. Toplam: ${fmt(totalScore())}`;
    $('summary').hidden = true;
    animateBar(r.points / MAX_POINTS);

    const last = state.round >= ROUNDS;
    $('btn-next').textContent = last ? 'Sonuçları gör' : 'Sonraki tur';
  }

  function showFinal() {
    const total = totalScore();
    const best = Number(localStorage.getItem(BEST_KEY) || 0);
    const isRecord = total > best;
    if (isRecord) localStorage.setItem(BEST_KEY, String(total));

    $('screen-result').classList.add('final');
    show('screen-result');
    ensureResultMap();
    const allPoints = [];
    state.results.forEach((r, i) => {
      drawResult(r, String(i + 1));
      allPoints.push(r.guess, r.target);
    });
    fitResult(allPoints);

    $('result-title').textContent = `Oyun bitti: ${fmt(total)} / ${fmt(ROUNDS * MAX_POINTS)}`;
    $('result-detail').textContent = isRecord
      ? 'Yeni rekor!'
      : `En iyi skorun: ${fmt(Math.max(best, total))}`;
    animateBar(total / (ROUNDS * MAX_POINTS));

    const rows = state.results.map((r, i) =>
      `<tr><td>${i + 1}. tur</td><td>${formatKm(r.km)}</td><td>${fmt(r.points)}</td></tr>`).join('');
    $('summary').innerHTML = `<tr><th>Tur</th><th>Uzaklık</th><th>Puan</th></tr>${rows}`;
    $('summary').hidden = false;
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
    if ($('screen-result').classList.contains('final')) return newGame();
    if (state.round >= ROUNDS) return showFinal();
    startRound();
  }

  function newGame() {
    state.round = 0;
    state.results = [];
    state.target = null;
    state.usedSeeds.clear();
    startRound();
  }

  function backToStart(message, tokenProblem = false) {
    show('screen-start');
    const el = $('start-error');
    el.textContent = message;
    el.hidden = false;
    if (tokenProblem) {
      localStorage.removeItem(TOKEN_KEY);
      if (viewer) { viewer.remove(); viewer = null; }
      $('token').focus();
    }
  }

  function onStart() {
    const token = $('token').value.trim();
    $('start-error').hidden = true;
    if (!token) {
      $('start-error').textContent = 'Önce Mapillary erişim anahtarını girmelisin.';
      $('start-error').hidden = false;
      return;
    }
    if (viewer && token !== state.token) { viewer.remove(); viewer = null; }
    state.token = token;
    localStorage.setItem(TOKEN_KEY, token);
    newGame();
  }

  // ---------- Başlat ----------

  function init() {
    $('token').value = localStorage.getItem(TOKEN_KEY) || '';
    const best = Number(localStorage.getItem(BEST_KEY) || 0);
    if (best) $('best').textContent = `En iyi skorun: ${fmt(best)}`;

    $('btn-start').addEventListener('click', onStart);
    $('token').addEventListener('keydown', (e) => { if (e.key === 'Enter') onStart(); });
    $('btn-guess').addEventListener('click', submitGuess);
    $('btn-next').addEventListener('click', onNext);
    $('btn-map-toggle').addEventListener('click', () => {
      $('guess-box').classList.toggle('open');
      setTimeout(() => guessMap && guessMap.invalidateSize(), 250);
    });

    // Boşluk tuşu ile tahmin
    document.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && !$('screen-game').hidden && state.guess) {
        e.preventDefault();
        submitGuess();
      }
    });
  }

  init();
})();
