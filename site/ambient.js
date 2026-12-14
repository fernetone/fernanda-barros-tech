'use strict';
(() => {
  const opening = document.querySelector('.spatial-opening');
  const stage = document.querySelector('.spatial-stage');
  const control = document.getElementById('motion-toggle');
  if (!opening || !stage || !control) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const caseDialog = document.getElementById('case-dialog');
  let userPaused = false, inView = true, frame = 0;
  let x = 0, y = 0;

  const active = () => inView && !document.hidden && !reduced.matches && !userPaused && !caseDialog?.open;
  const sync = () => {
    const moving = active();
    opening.classList.toggle('is-moving', moving);
    opening.classList.toggle('is-paused', !moving);
    control.hidden = reduced.matches;
    control.setAttribute('aria-pressed', String(userPaused));
    control.querySelector('.motion-label').textContent = userPaused ? 'Ativar movimento' : 'Pausar movimento';
    if (!moving && frame) { cancelAnimationFrame(frame); frame = 0; }
    if (reduced.matches) {
      stage.style.setProperty('--pointer-x', '0');
      stage.style.setProperty('--pointer-y', '0');
      document.querySelectorAll('.reveal-ready').forEach(element => element.classList.add('is-visible'));
    }
  };
  control.addEventListener('click', () => { userPaused = !userPaused; sync(); });
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', sync);
  new IntersectionObserver(entries => { inView = entries[0].isIntersecting; sync(); }, {threshold: 0.05}).observe(opening);
  if (caseDialog) new MutationObserver(sync).observe(caseDialog, {attributes: true, attributeFilter: ['open']});

  const updatePointer = () => {
    frame = 0;
    if (!active()) return;
    stage.style.setProperty('--pointer-x', x.toFixed(3));
    stage.style.setProperty('--pointer-y', y.toFixed(3));
  };
  opening.addEventListener('pointermove', event => {
    if (!finePointer.matches || !active() || event.target.closest('button, a')) return;
    const box = opening.getBoundingClientRect();
    x = Math.max(-1, Math.min(1, (event.clientX - box.left) / box.width * 2 - 1));
    y = Math.max(-1, Math.min(1, (event.clientY - box.top) / box.height * 2 - 1));
    if (!frame) frame = requestAnimationFrame(updatePointer);
  }, {passive: true});
  opening.addEventListener('pointerleave', () => { x = 0; y = 0; if (!frame && active()) frame = requestAnimationFrame(updatePointer); });

  // CSS handles continuous movement; JS only reacts to input and visibility.
  if (!reduced.matches && 'IntersectionObserver' in window) {
    const reveal = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) { entry.target.classList.add('is-visible'); reveal.unobserve(entry.target); }
      }
    }, {threshold: 0.08});
    document.querySelectorAll('.project-tile, .service-matrix article, .about-grid, .method').forEach(element => {
      element.classList.add('reveal-ready'); reveal.observe(element);
    });
  }
  sync();
})();
