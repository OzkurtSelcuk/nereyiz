/* Ortak yardımcılar */
window.U = (() => {
  'use strict';

  const $ = (id) => document.getElementById(id);

  function show(screenId) {
    for (const el of document.querySelectorAll('.screen')) {
      el.hidden = el.id !== screenId;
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

  function fmt(n) {
    return n.toLocaleString('tr-TR');
  }

  function formatKm(km) {
    if (km < 1) return `${Math.round(km * 1000)} m`;
    if (km < 100) return `${km.toFixed(1).replace('.', ',')} km`;
    return `${fmt(Math.round(km))} km`;
  }

  // Tekrarlanabilir rastgele sayı üreteci (günlük meydan okuma için)
  function seededRandom(text) {
    let h = 1779033703 ^ text.length;
    for (let i = 0; i < text.length; i++) {
      h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    let a = h >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(arr, rng = Math.random) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // Yerel tarihe göre gün anahtarı: 2026-12-03
  function todayKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  const DAILY_EPOCH = new Date(2026, 11, 1); // 1 Aralık 2026 = 1. gün
  function dailyNumber(date = new Date()) {
    const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    return Math.round((start - DAILY_EPOCH) / 86400000) + 1;
  }

  function longDate(date = new Date()) {
    return date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  const store = {
    get(key, fallback = null) {
      const v = localStorage.getItem(`nereyiz.${key}`);
      if (v === null) return fallback;
      try { return JSON.parse(v); } catch { return v; }   // eski sürümden kalan düz metin
    },
    set(key, value) {
      localStorage.setItem(`nereyiz.${key}`, JSON.stringify(value));
    },
    remove(key) {
      localStorage.removeItem(`nereyiz.${key}`);
    },
  };

  function setLoading(on, text = 'Yükleniyor…') {
    $('loading').hidden = !on;
    $('loading-text').textContent = text;
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    }
  }

  const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  const TILE_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
  function addTiles(map) {
    L.tileLayer(TILE_URL, { attribution: TILE_ATTR, maxZoom: 19 }).addTo(map);
  }

  function pinIcon(kind, label = '') {
    return L.divIcon({
      className: '',
      html: `<div class="pin ${kind} ${label ? 'pin-label' : ''}">${label}</div>`,
      iconSize: [24, 24],
      iconAnchor: [12, 12],
    });
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  return {
    $, show, haversineKm, fmt, formatKm, seededRandom, shuffle, todayKey, dailyNumber,
    longDate, store, setLoading, copyText, addTiles, pinIcon, escapeHtml,
  };
})();
