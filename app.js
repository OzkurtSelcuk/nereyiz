/* Menü ve modlar arası geçiş */
(() => {
  'use strict';

  const { $, show, store } = U;

  function refreshMenu() {
    for (const kind of ['countries', 'capitals', 'flags']) {
      $(`stat-type-${kind}`).textContent = TypeQuiz.bestSummary(kind);
    }
    for (const kind of ['flag', 'shape', 'find']) {
      const best = Quiz.best(kind);
      $(`stat-${kind}`).textContent = best !== null ? `Rekor: ${best} / ${Quiz.QUESTIONS}` : '';
    }
  }

  function showMenu(message = '') {
    U.setLoading(false);
    show('screen-menu');
    refreshMenu();
    const el = $('menu-error');
    el.textContent = message;
    el.hidden = !message;
  }

  // Kaldırılan sokak görüntüsü modlarından kalan kayıtları (Mapillary anahtarı dahil) sil
  function removeOldStreetData() {
    for (const k of Object.keys(localStorage)) {
      if (/^nereyiz\.(token|best|best\.classic|best\.streak|best\.daily|daily\..*)$/.test(k)) {
        localStorage.removeItem(k);
      }
    }
  }

  function init() {
    removeOldStreetData();

    Leaderboard.init();
    Quiz.init({ onMenu: showMenu });
    TypeQuiz.init({ onMenu: showMenu });

    for (const btn of document.querySelectorAll('[data-type]')) {
      btn.addEventListener('click', () => {
        $('menu-error').hidden = true;
        TypeQuiz.open(btn.dataset.type, showMenu);
      });
    }
    for (const btn of document.querySelectorAll('[data-quiz]')) {
      btn.addEventListener('click', () => {
        $('menu-error').hidden = true;
        Quiz.start(btn.dataset.quiz, showMenu);
      });
    }
    for (const btn of document.querySelectorAll('[data-action="menu"]')) {
      btn.addEventListener('click', () => {
        if (!$('screen-typing').hidden) TypeQuiz.leave();
        showMenu();
      });
    }

    showMenu();
  }

  init();
})();
