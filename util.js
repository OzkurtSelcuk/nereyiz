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

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  const store = {
    get(key, fallback = null) {
      const v = localStorage.getItem(`nereyiz.${key}`);
      if (v === null) return fallback;
      try { return JSON.parse(v); } catch { return v; }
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

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // Cevap dili: 'tr' (varsayılan) ya da 'en'
  function lang() {
    return store.get('lang', 'tr') === 'en' ? 'en' : 'tr';
  }

  return { $, show, haversineKm, shuffle, store, setLoading, escapeHtml, lang };
})();
