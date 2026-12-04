/* Menü ve modlar arası geçiş */
(() => {
  'use strict';

  const { $, show, store } = U;
  const t = (k, v) => I18N.t(k, v);

  function refreshMenu() {
    for (const kind of ['countries', 'capitals', 'flags']) {
      $(`stat-type-${kind}`).textContent = TypeQuiz.bestSummary(kind);
    }
    for (const kind of ['flag', 'shape', 'find']) {
      const best = Quiz.best(kind);
      $(`stat-${kind}`).textContent = best !== null ? t('menu.best', { best, total: Quiz.QUESTIONS }) : '';
    }
    $('daily-date').textContent = Quiz.dailyLabel();
    $('daily-status').textContent = Quiz.dailyStatus();
    nickMessage();
  }

  // ---------- Dil ----------

  function setupLanguage() {
    const sel = $('menu-lang');
    sel.value = U.lang();
    sel.addEventListener('change', () => {
      store.set('lang', sel.value);
      I18N.apply();
      Leaderboard.relabel();
      fillRankOptions();
      refreshMenu();
      showRanks();
    });
  }

  // ---------- Takma ad ve sıralamalar ----------

  function nickMessage() {
    const nick = store.get('nickname', '');
    const msg = $('menu-nick-msg');
    msg.textContent = nick ? t('menu.nickSaved', { nick }) : t('menu.nickHelp');
    msg.classList.toggle('ok', !!nick);
  }

  function setupPlayer() {
    if (!Leaderboard.enabled()) return;
    for (const el of document.querySelectorAll('.nick-part')) el.hidden = false;
    $('menu-ranks').hidden = false;

    const input = $('menu-nick');
    let timer = null;
    input.value = store.get('nickname', '') || '';
    input.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const nick = input.value.trim().slice(0, 20);
        if (nick) store.set('nickname', nick);
        else store.remove('nickname');
        nickMessage();
      }, 300);
    });

    fillRankOptions();
    const onPick = () => {
      store.set('rankKind', $('rank-kind').value);
      store.set('rankRegion', $('rank-region').value);
      showRanks();
    };
    $('rank-kind').addEventListener('change', onPick);
    $('rank-region').addEventListener('change', onPick);
  }

  function fillRankOptions() {
    const kindSel = $('rank-kind');
    const regionSel = $('rank-region');
    const kind = kindSel.value || store.get('rankKind', 'countries');
    const region = regionSel.value || store.get('rankRegion', 'world');
    kindSel.innerHTML = [
      ...Object.keys(TypeQuiz.KINDS).map((id) => `<option value="${id}">${t(`kind.${id}`)}</option>`),
      `<option value="daily">${t('menu.ranksDaily')}</option>`,
    ].join('');
    regionSel.innerHTML = Object.keys(TypeQuiz.REGIONS)
      .map((id) => `<option value="${id}">${t(`region.${id}`)}</option>`).join('');
    kindSel.value = kind;
    regionSel.value = region;
    if (!kindSel.value) kindSel.value = 'countries';
    if (!regionSel.value) regionSel.value = 'world';
  }

  function showRanks() {
    if (!Leaderboard.enabled()) return;
    const kind = $('rank-kind').value;
    $('rank-region').hidden = kind === 'daily';
    Leaderboard.renderMenu(kind, $('rank-region').value);
  }

  function showMenu(message = '') {
    U.setLoading(false);
    show('screen-menu');
    refreshMenu();
    showRanks();
    if (Leaderboard.enabled()) $('menu-nick').value = store.get('nickname', '') || '';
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
    I18N.apply();

    Leaderboard.init();
    Quiz.init({ onMenu: showMenu });
    TypeQuiz.init({ onMenu: showMenu });
    setupLanguage();
    setupPlayer();

    $('daily-btn').addEventListener('click', () => {
      $('menu-error').hidden = true;
      Quiz.startDaily(showMenu);
    });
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
