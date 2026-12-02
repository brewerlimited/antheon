(() => {
  'use strict';
  const section = document.getElementById('services');
  if (!section) return;
  const orbit = section.querySelector('.service-orbit');
  const tabs = [...section.querySelectorAll('.service-node')];
  const panels = [...section.querySelectorAll('.service-detail')];
  const position = section.querySelector('.service-position');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let active = 0;
  let rotation = 0;
  let panelAnimation;
  const reduced = () => document.documentElement.dataset.motion === 'reduced' || motion.matches;

  function select(index, focus = false) {
    const next = (index + tabs.length) % tabs.length;
    if (next !== active) {
      // The shortest path keeps a nearby choice nearby, including across 01 / 08.
      let change = next - active;
      if (change > tabs.length / 2) change -= tabs.length;
      if (change < -tabs.length / 2) change += tabs.length;
      rotation -= change * 360 / tabs.length;
      active = next;
      orbit.style.setProperty('--orbit-rotation', `${rotation}deg`);
      panelAnimation?.cancel();
      tabs.forEach((tab, i) => {
        tab.setAttribute('aria-selected', String(i === active));
        tab.tabIndex = i === active ? 0 : -1;
        panels[i].hidden = i !== active;
      });
      position.textContent = `${String(active + 1).padStart(2, '0')} / 08`;
      if (!reduced()) panelAnimation = panels[active].animate([
        { opacity: 0, transform: 'translateY(13px) scale(.97)' },
        { opacity: 1, transform: 'translateY(0) scale(1)' }
      ], { duration: 580, easing: 'cubic-bezier(.2,.75,.2,1)', fill: 'none' });
    }
    if (focus) tabs[active].focus({ preventScroll: true });
    // Bring the complete wheel into view when it is selected midway through a scroll.
    if (innerWidth > 760) {
      const rect = orbit.getBoundingClientRect();
      if (rect.top < 116 || rect.bottom > innerHeight - 16) {
        section.scrollIntoView({ block: 'start', behavior: reduced() ? 'instant' : 'smooth' });
      }
    }
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => select(index));
    tab.addEventListener('keydown', event => {
      let next;
      if (['ArrowRight', 'ArrowDown'].includes(event.key)) next = active + 1;
      if (['ArrowLeft', 'ArrowUp'].includes(event.key)) next = active - 1;
      if (event.key === 'Home') next = 0;
      if (event.key === 'End') next = tabs.length - 1;
      if (next === undefined) return;
      event.preventDefault();
      select(next, true);
    });
  });
  section.querySelectorAll('[data-turn]').forEach(button => {
    button.addEventListener('click', () => select(active + Number(button.dataset.turn)));
  });
  new MutationObserver(() => { if (reduced()) panelAnimation?.cancel(); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] });
  motion.addEventListener('change', () => { if (reduced()) panelAnimation?.cancel(); });
})();
