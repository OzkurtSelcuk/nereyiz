/* Menü ve modlar arası geçiş */
(() => {
  'use strict';

  const { $, show, store, fmt } = U;

  function refreshMenu() {
    const classic = store.get('best.classic', 0);
    $('stat-classic').textContent = classic ? `En iyi: ${fmt(classic)}` : '';
    $('stat-daily').textContent = Street.dailyStatus();
    const streak = store.get('best.streak', 0);
    $('stat-streak').textContent = streak ? `En uzun seri: ${streak}` : '';
    for (const kind of ['countries', 'capitals', 'flags']) {
      $(`stat-type-${kind}`).textContent = TypeQuiz.bestSummary(kind);
    }
    for (const kind of ['flag', 'shape', 'find']) {
      const best = Quiz.best(kind);
      $(`stat-${kind}`).textContent = best !== null ? `Rekor: ${best} / ${Quiz.QUESTIONS}` : '';
    }
  }

  function showMenu(message = '', tokenProblem = false) {
    U.setLoading(false);
    show('screen-menu');
    refreshMenu();
    const el = $('menu-error');
    el.textContent = message;
    el.hidden = !message;
    if (tokenProblem && !CONFIG_TOKEN) {
      store.remove('token');
      $('token').focus();
    }
  }

  const CONFIG_TOKEN = ((window.NEREYIZ_CONFIG || {}).MAPILLARY_TOKEN || '').trim();

  function startStreet(mode) {
    const token = CONFIG_TOKEN || $('token').value.trim();
    if (!token) {
      showMenu('Sokak görüntüsü modları için önce Mapillary erişim anahtarını girmelisin.');
      $('token').focus();
      return;
    }
    if (!/^MLY\|\d+\|[A-Za-z0-9]+$/.test(token)) {
      const hint = /^\d+$/.test(token)
        ? 'Bu bir App ID gibi görünüyor.'
        : 'Bu bir Mapillary Access Token gibi görünmüyor.';
      showMenu(`${hint} Developers sayfasında uygulamanın satırında "Access Token" altındaki View'a tıklayıp çıkan değeri kopyala: MLY| ile başlar ve yaklaşık 50 karakterdir.`);
      $('token').focus();
      return;
    }
    if (!CONFIG_TOKEN) store.set('token', token);
    $('menu-error').hidden = true;
    Street.start(mode, token);
  }

  function init() {
    $('token').value = store.get('token', '') || '';
    // İlk sürümdeki rekoru yeni anahtara taşı
    const oldBest = store.get('best', null);
    if (oldBest !== null) {
      if (Number(oldBest) > store.get('best.classic', 0)) store.set('best.classic', Number(oldBest));
      store.remove('best');
    }

    if (CONFIG_TOKEN) $('token-box').hidden = true;

    Street.init({ onMenu: showMenu });
    Leaderboard.init();
    Quiz.init({ onMenu: showMenu });
    TypeQuiz.init({ onMenu: showMenu });

    for (const btn of document.querySelectorAll('[data-type]')) {
      btn.addEventListener('click', () => {
        $('menu-error').hidden = true;
        TypeQuiz.open(btn.dataset.type, showMenu);
      });
    }

    for (const btn of document.querySelectorAll('[data-mode]')) {
      btn.addEventListener('click', () => startStreet(btn.dataset.mode));
    }
    for (const btn of document.querySelectorAll('[data-quiz]')) {
      btn.addEventListener('click', () => {
        $('menu-error').hidden = true;
        Quiz.start(btn.dataset.quiz, showMenu);
      });
    }
    for (const btn of document.querySelectorAll('[data-action="menu"]')) {
      btn.addEventListener('click', () => {
        if (!$('screen-quiz').hidden) return showMenu();
        if (!$('screen-typing').hidden) {
          TypeQuiz.leave();
          return showMenu();
        }
        if (Street.confirmLeave()) showMenu();
      });
    }

    showMenu();
  }

  init();
})();
