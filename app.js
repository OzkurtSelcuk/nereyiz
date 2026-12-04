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

  // ---------- Takma ad ve sıralamalar ----------

  function setupPlayer() {
    const langSel = $('menu-lang');
    langSel.value = U.lang();
    langSel.addEventListener('change', () => store.set('lang', langSel.value));

    if (!Leaderboard.enabled()) return;
    for (const el of document.querySelectorAll('.nick-part')) el.hidden = false;
    $('menu-ranks').hidden = false;

    const input = $('menu-nick');
    const msg = $('menu-nick-msg');
    const defaultMsg = msg.textContent;
    let timer = null;
    input.value = store.get('nickname', '') || '';
    input.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const nick = input.value.trim().slice(0, 20);
        if (nick) store.set('nickname', nick);
        else store.remove('nickname');
        msg.textContent = nick ? `Kaydedildi. Skorların "${nick}" adıyla gönderilecek.` : defaultMsg;
        msg.classList.toggle('ok', !!nick);
      }, 400);
    });

    const kindSel = $('rank-kind');
    const regionSel = $('rank-region');
    kindSel.innerHTML = Object.entries(TypeQuiz.KINDS)
      .map(([id, k]) => `<option value="${id}">${k.title}</option>`).join('');
    regionSel.innerHTML = Object.entries(TypeQuiz.REGIONS)
      .map(([id, r]) => `<option value="${id}">${r.name}</option>`).join('');
    kindSel.value = store.get('rankKind', 'countries');
    regionSel.value = store.get('rankRegion', 'world');
    if (!kindSel.value) kindSel.value = 'countries';
    if (!regionSel.value) regionSel.value = 'world';
    const onPick = () => {
      store.set('rankKind', kindSel.value);
      store.set('rankRegion', regionSel.value);
      showRanks();
    };
    kindSel.addEventListener('change', onPick);
    regionSel.addEventListener('change', onPick);
  }

  function showRanks() {
    if (!Leaderboard.enabled()) return;
    const kind = $('rank-kind').value;
    const region = $('rank-region').value;
    Leaderboard.renderMenu({
      kind, kindName: TypeQuiz.KINDS[kind].title,
      region, regionName: TypeQuiz.REGIONS[region].name,
    });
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

    Leaderboard.init();
    Quiz.init({ onMenu: showMenu });
    TypeQuiz.init({ onMenu: showMenu });
    setupPlayer();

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
