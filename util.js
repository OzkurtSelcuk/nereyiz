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

  function shuffle(arr, rand = Math.random) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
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

  function setLoading(on, text = I18N.t('common.loading')) {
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

  // Aynı tohumla herkeste aynı sırayı veren rastgele sayı üreteci (günlük meydan okuma)
  function seededRandom(seedText) {
    let h = 1779033703 ^ seedText.length;
    for (let i = 0; i < seedText.length; i++) {
      h = Math.imul(h ^ seedText.charCodeAt(i), 3432918353);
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

  // Türkiye saatine göre bugünün tarihi (YYYY-AA-GG); günlük meydan okuma bununla değişir
  function today() {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(new Date());
  }

  function formatTime(sec) {
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  }

  // Sonucu paylaş: telefonda paylaşım menüsü, bilgisayarda panoya kopyala
  async function share(text, button) {
    const url = location.origin + location.pathname;
    const full = `${text}
${url}`;
    const touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    if (touch && navigator.share) {
      try { await navigator.share({ text: full }); return; } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    const old = button ? button.textContent : '';
    let ok = true;
    try { await navigator.clipboard.writeText(full); } catch { ok = false; }
    if (button) {
      button.textContent = I18N.t(ok ? 'share.copied' : 'share.failed');
      button.disabled = true;
      setTimeout(() => { button.textContent = old; button.disabled = false; }, 2200);
    }
  }

  return { $, show, haversineKm, shuffle, store, setLoading, escapeHtml, lang, seededRandom, today, formatTime, share };
})();
