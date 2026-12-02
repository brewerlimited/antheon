(() => {
  'use strict';

  const root = document.documentElement;
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
  const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
  const reducedPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const narrowViewport = window.matchMedia('(max-width: 760px)');
  const motionToggle = $('#motion-toggle');
  let motionPreference = null;
  try { motionPreference = sessionStorage.getItem('gjl-motion'); } catch (_) { /* Storage is optional. */ }
  if (!['full', 'reduced'].includes(motionPreference)) motionPreference = null;
  let reduced = motionPreference ? motionPreference === 'reduced' : reducedPreference.matches;
  let framePending = false;

  const hero = $('#top');
  const heroLayout = $('.hero-layout');
  const heroImages = $$('.hero-image');
  const heroDots = $$('.hero-dot');
  const heroPause = $('#hero-pause');
  let heroIndex = Math.max(0, heroImages.findIndex(image => image.classList.contains('is-active')));
  let heroVisible = !!hero && hero.getBoundingClientRect().bottom > 0 && hero.getBoundingClientRect().top < innerHeight;
  let heroPaused = false;
  let heroTimer = null;

  const craft = $('#craft');
  const craftStage = $('.craft-stage');
  const craftPanels = $$('.craft-panel');
  const craftTabs = $$('.craft-tab');
  let craftIndex = -1;

  const work = $('#work');
  const workWindow = $('.work-window');
  const workTrack = $('.work-track');
  const workCards = $$('.work-card');
  const workPrev = $('#work-prev');
  const workNext = $('#work-next');
  let workProgress = 0;

  const menuToggle = $('#menu-toggle');
  const mobileMenu = $('#mobile-menu');
  const chapterLinks = $$('.chapter-link');
  const chapterSections = ['top', 'services', 'craft', 'work', 'voices', 'contact'].map(id => document.getElementById(id)).filter(Boolean);
  const progressBar = $('#scroll-progress');
  const manifestos = $$('.manifesto').map(section => ({ section, words: $$('.word', section) }));
  const contact = $('#contact');

  const scrollSequenceEnabled = () => false;
  const pageTop = element => element.getBoundingClientRect().top + window.scrollY;
  const sectionProgress = element => {
    if (!element) return 0;
    const rect = element.getBoundingClientRect();
    return clamp(-rect.top / Math.max(1, element.offsetHeight - window.innerHeight));
  };
  const scrollToPosition = top => window.scrollTo({ top: Math.max(0, top), behavior: reduced ? 'auto' : 'smooth' });

  function setMenu(open, restoreFocus = false) {
    if (!mobileMenu || !menuToggle) return;
    mobileMenu.hidden = !open;
    menuToggle.setAttribute('aria-expanded', String(open));
    menuToggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
    root.classList.toggle('menu-open', open);
    if (restoreFocus) menuToggle.focus({ preventScroll: true });
  }
  menuToggle?.addEventListener('click', () => setMenu(menuToggle.getAttribute('aria-expanded') !== 'true'));
  mobileMenu?.addEventListener('click', event => {
    if (event.target.closest('a')) setMenu(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menuToggle?.getAttribute('aria-expanded') === 'true') setMenu(false, true);
  });

  function refreshHeroTimer() {
    window.clearTimeout(heroTimer);
    heroTimer = null;
    if (heroImages.length < 2 || reduced || heroPaused || !heroVisible || document.hidden) return;
    heroTimer = window.setTimeout(() => selectHero(heroIndex + 1), 7000);
  }
  function selectHero(index) {
    if (!heroImages.length) return;
    heroIndex = (index + heroImages.length) % heroImages.length;
    heroImages.forEach((image, itemIndex) => {
      const active = itemIndex === heroIndex;
      image.classList.toggle('is-active', active);
      image.setAttribute('aria-hidden', String(!active));
    });
    heroDots.forEach((dot, itemIndex) => {
      const active = Number(dot.dataset.slide ?? itemIndex) === heroIndex;
      dot.setAttribute('aria-pressed', String(active));
      dot.classList.toggle('is-active', active);
    });
    refreshHeroTimer();
  }
  function updatePauseButton() {
    if (!heroPause) return;
    const paused = heroPaused || reduced;
    heroPause.setAttribute('aria-pressed', String(paused));
    heroPause.setAttribute('aria-label', reduced ? 'Automatic image transitions disabled by reduced motion' : paused ? 'Play image transitions' : 'Pause image transitions');
    heroPause.disabled = reduced;
    const symbol = $('.pause-symbol', heroPause);
    if (symbol) symbol.innerHTML = paused ? "<svg class=\"ui-icon\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\" width=\"24\" height=\"24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\" style=\"display:inline-block;width:1em;height:1em;vertical-align:-.125em;flex-shrink:0\"><path d=\"m8 4 12 8-12 8Z\"/></svg>" : "<svg class=\"ui-icon\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\" width=\"24\" height=\"24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\" style=\"display:inline-block;width:1em;height:1em;vertical-align:-.125em;flex-shrink:0\"><path d=\"M9 5v14M15 5v14\"/></svg>";
  }
  heroDots.forEach((dot, index) => dot.addEventListener('click', () => selectHero(Number(dot.dataset.slide ?? index))));
  heroPause?.addEventListener('click', () => {
    heroPaused = !heroPaused;
    updatePauseButton();
    refreshHeroTimer();
  });
  document.addEventListener('visibilitychange', refreshHeroTimer);

  function selectCraft(index) {
    if (!craftPanels.length) return;
    const nextIndex = clamp(index, 0, craftPanels.length - 1);
    if (craftIndex === nextIndex) return;
    craftIndex = nextIndex;
    craftPanels.forEach((panel, itemIndex) => {
      const active = itemIndex === craftIndex;
      panel.classList.toggle('is-active', active);
      panel.setAttribute('aria-hidden', String(!active));
      panel.inert = !active;
    });
    craftTabs.forEach((tab, itemIndex) => {
      const active = itemIndex === craftIndex;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
    });
  }
  function navigateCraft(index, focus = false) {
    const targetIndex = clamp(index, 0, Math.max(0, craftPanels.length - 1));
    selectCraft(targetIndex);
    if (focus) craftTabs[targetIndex]?.focus({ preventScroll: true });
    if (craft && scrollSequenceEnabled()) {
      const duration = Math.max(0, craft.offsetHeight - innerHeight);
      const progress = targetIndex === 0 ? 0 : (targetIndex + 0.15) / craftPanels.length;
      scrollToPosition(pageTop(craft) + duration * progress);
    }
  }
  craftTabs.forEach((tab, index) => {
    tab.addEventListener('click', () => navigateCraft(index));
    tab.addEventListener('keydown', event => {
      let targetIndex;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') targetIndex = (index + 1) % craftTabs.length;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') targetIndex = (index - 1 + craftTabs.length) % craftTabs.length;
      if (event.key === 'Home') targetIndex = 0;
      if (event.key === 'End') targetIndex = craftTabs.length - 1;
      if (targetIndex === undefined) return;
      event.preventDefault();
      navigateCraft(targetIndex, true);
    });
  });

  function workOffsets() {
    if (!workTrack || !workWindow) return { max: 0, positions: [] };
    const leadingPadding = parseFloat(window.getComputedStyle(workWindow).paddingLeft) || 0;
    const max = scrollSequenceEnabled()
      ? Math.max(0, workTrack.scrollWidth - workWindow.clientWidth + leadingPadding)
      : Math.max(0, workWindow.scrollWidth - workWindow.clientWidth);
    const firstLeft = workCards[0]?.offsetLeft || 0;
    const positions = [...new Set(workCards.map(card => clamp(card.offsetLeft - firstLeft, 0, max)))];
    return { max, positions };
  }
  function updateWorkButtons() {
    if (!workWindow) return;
    const { max } = workOffsets();
    const position = scrollSequenceEnabled() ? workProgress * max : workWindow.scrollLeft;
    if (workPrev) workPrev.disabled = position <= 2;
    if (workNext) workNext.disabled = position >= max - 2;
  }
  function navigateWork(direction) {
    if (!workWindow || !work) return;
    const { max, positions } = workOffsets();
    if (!max) return;
    const current = scrollSequenceEnabled() ? workProgress * max : workWindow.scrollLeft;
    const target = direction > 0
      ? positions.find(position => position > current + 3) ?? max
      : [...positions].reverse().find(position => position < current - 3) ?? 0;
    if (scrollSequenceEnabled()) {
      scrollToPosition(pageTop(work) + Math.max(0, work.offsetHeight - innerHeight) * target / max);
    } else {
      workWindow.scrollTo({ left: target, behavior: reduced ? 'auto' : 'smooth' });
    }
  }
  workPrev?.addEventListener('click', () => navigateWork(-1));
  workNext?.addEventListener('click', () => navigateWork(1));
  workWindow?.addEventListener('scroll', requestFrame, { passive: true });

  const dialog = $('#project-dialog');
  const dialogImage = $('#dialog-image');
  const dialogTitle = $('#dialog-title');
  const dialogDetail = $('#dialog-detail');
  const dialogCount = $('#dialog-count');
  const dialogClose = $('#dialog-close');
  let dialogIndex = 0;
  let dialogReturnFocus = null;
  let previousBodyOverflow = '';
  function showProject(index) {
    if (!workCards.length) return;
    dialogIndex = (index + workCards.length) % workCards.length;
    const card = workCards[dialogIndex];
    const image = $('img', card);
    if (dialogImage) {
      dialogImage.src = card.dataset.image || image?.currentSrc || image?.src || '';
      dialogImage.alt = card.dataset.title || image?.alt || 'GJL Brickwork project';
    }
    if (dialogTitle) dialogTitle.textContent = card.dataset.title || 'Selected work';
    if (dialogDetail) dialogDetail.textContent = card.dataset.detail || '';
    if (dialogCount) dialogCount.textContent = `${String(dialogIndex + 1).padStart(2, '0')} / ${String(workCards.length).padStart(2, '0')}`;
  }
  function openProject(index, trigger) {
    if (!dialog) return;
    showProject(index);
    dialogReturnFocus = trigger || document.activeElement;
    previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }
    dialogClose?.focus({ preventScroll: true });
  }
  function restoreAfterDialog() {
    document.body.style.overflow = previousBodyOverflow;
    dialogReturnFocus?.focus?.({ preventScroll: true });
    dialogReturnFocus = null;
  }
  function closeProject() {
    if (!dialog) return;
    if (typeof dialog.close === 'function') dialog.close();
    else {
      dialog.removeAttribute('open');
      restoreAfterDialog();
    }
  }
  workCards.forEach((card, index) => card.addEventListener('click', () => openProject(index, card)));
  dialogClose?.addEventListener('click', closeProject);
  $('#dialog-prev')?.addEventListener('click', () => showProject(dialogIndex - 1));
  $('#dialog-next')?.addEventListener('click', () => showProject(dialogIndex + 1));
  dialog?.addEventListener('close', restoreAfterDialog);
  dialog?.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeProject();
  });
  dialog?.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      showProject(dialogIndex + (event.key === 'ArrowRight' ? 1 : -1));
    }
  });

  function updateFrame() {
    framePending = false;
    const viewport = innerHeight;
    const scrollable = root.scrollHeight - viewport;
    if (progressBar) progressBar.style.width = `${clamp(window.scrollY / Math.max(1, scrollable)) * 100}%`;

    if (hero) {
      // Keep the transparent navigation legible as it leaves the photography.
      root.classList.toggle('over-hero', hero.getBoundingClientRect().bottom > 105);
      const progress = reduced ? 0 : sectionProgress(hero);
      hero.style.setProperty('--hero-p', progress);
      if (heroLayout) heroLayout.inert = false;
    }
    if (craft) {
      const progress = sectionProgress(craft);
      craftStage?.style.setProperty('--craft-p', scrollSequenceEnabled() ? progress : 0);
      if (scrollSequenceEnabled()) selectCraft(Math.min(craftPanels.length - 1, Math.floor(progress * craftPanels.length)));
    }
    if (work && workTrack && workWindow) {
      workProgress = sectionProgress(work);
      const { max: overflow } = workOffsets();
      work.style.setProperty('--work-x', `${scrollSequenceEnabled() ? -workProgress * overflow : 0}px`);
      updateWorkButtons();
    }

    let currentSection = chapterSections[0];
    for (const section of chapterSections) {
      if (section.getBoundingClientRect().top <= viewport * 0.42) currentSection = section;
    }
    if (window.scrollY >= scrollable - 8) currentSection = chapterSections.at(-1) || currentSection;
    chapterLinks.forEach(link => {
      const current = link.dataset.section === currentSection?.id;
      if (current) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
      link.classList.toggle('is-current', current);
    });
    manifestos.forEach(({ section, words }) => {
      const rect = section.getBoundingClientRect();
      const progress = reduced ? 1 : clamp((viewport * 0.8 - rect.top) / Math.max(viewport * 0.6, rect.height * 0.6));
      section.style.setProperty('--read-p', progress);
      words.forEach((word, index) => word.classList.toggle('is-lit', reduced || index < Math.ceil(progress * words.length)));
    });
    if (contact) contact.style.setProperty('--contact-p', reduced ? 0 : clamp((viewport - contact.getBoundingClientRect().top) / (viewport + contact.offsetHeight)));
  }
  function requestFrame() {
    if (framePending) return;
    framePending = true;
    window.requestAnimationFrame(updateFrame);
  }

  function applyMotion(keepPosition = false) {
    // Preserve the reader's position within the current chapter when its height changes.
    const anchor = keepPosition ? chapterSections.find(section => {
      const rect = section.getBoundingClientRect();
      return rect.top <= 100 && rect.bottom > 100;
    }) : null;
    const oldOffset = anchor ? clamp(-anchor.getBoundingClientRect().top / Math.max(1, anchor.offsetHeight)) : 0;
    root.dataset.motion = reduced ? 'reduced' : 'full';
    if (scrollSequenceEnabled() && workWindow) workWindow.scrollLeft = 0;
    if (motionToggle) {
      motionToggle.setAttribute('aria-pressed', String(reduced));
      motionToggle.setAttribute('aria-label', reduced ? 'Enable full motion' : 'Reduce motion');
      const label = $('.motion-label', motionToggle);
      if (label) label.textContent = reduced ? 'Motion off' : 'Motion on';
    }
    if (reduced) $$('.reveal').forEach(element => element.classList.add('is-visible'));
    if (anchor) {
      const previousBehavior = root.style.scrollBehavior;
      root.style.scrollBehavior = 'auto';
      window.scrollTo({ top: pageTop(anchor) + oldOffset * Math.max(0, anchor.offsetHeight - Math.min(innerHeight * 0.5, anchor.offsetHeight)), behavior: 'instant' });
      root.style.scrollBehavior = previousBehavior;
    }
    updatePauseButton();
    refreshHeroTimer();
    requestFrame();
  }
  motionToggle?.addEventListener('click', () => {
    reduced = !reduced;
    motionPreference = reduced ? 'reduced' : 'full';
    try { sessionStorage.setItem('gjl-motion', motionPreference); } catch (_) { /* Storage is optional. */ }
    applyMotion(true);
  });
  const preferenceChanged = () => {
    if (motionPreference) return;
    reduced = reducedPreference.matches;
    applyMotion(true);
  };
  if (reducedPreference.addEventListener) reducedPreference.addEventListener('change', preferenceChanged);
  else reducedPreference.addListener(preferenceChanged);

  if ('IntersectionObserver' in window) {
    const reveals = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        reveals.unobserve(entry.target);
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -24px 0px' });
    $$('.reveal').forEach(element => reveals.observe(element));
    root.classList.add('js-reveal');
    if (hero) {
      new IntersectionObserver(entries => {
        heroVisible = entries[0].isIntersecting;
        refreshHeroTimer();
      }).observe(hero);
    }
  } else {
    $$('.reveal').forEach(element => element.classList.add('is-visible'));
  }
  window.addEventListener('scroll', requestFrame, { passive: true });
  window.addEventListener('resize', () => {
    if (!narrowViewport.matches) setMenu(false);
    if (scrollSequenceEnabled() && workWindow) workWindow.scrollLeft = 0;
    requestFrame();
  }, { passive: true });
  window.addEventListener('load', requestFrame, { once: true });
  document.fonts?.ready.then(requestFrame);
  if ('ResizeObserver' in window && workTrack) new ResizeObserver(requestFrame).observe(workTrack);
  const year = $('#year');
  if (year) year.textContent = String(new Date().getFullYear());
  selectCraft(0);
  selectHero(heroIndex);
  applyMotion();
})();
