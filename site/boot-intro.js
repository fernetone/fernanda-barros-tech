// Opening sequence: the gallery starts only after the last cover.
const intro = document.querySelector('#boot-intro');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const covers = ['web','seo','systems','automation','dashboards','design'];
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const home = () => ['', '#inicio'].includes(location.hash);

async function opening() {
  if (!intro || motion.matches || !home()) return;
  const frame = intro.querySelector('.boot-intro-frame');
  const stack = intro.querySelector('.boot-intro-stack');
  const skip = intro.querySelector('button');
  const blocked = [...document.querySelectorAll('.site-header,#conteudo,#view-switch,.skip')].filter(el => !el.inert);
  let cancelled = false, resolveCancel;
  const cancel = new Promise(resolve => { resolveCancel = resolve; });
  const stop = () => { cancelled = true; resolveCancel(); };
  const key = e => { if (e.key === 'Escape') { e.preventDefault(); stop(); } };
  const preference = e => { if (e.matches) stop(); };
  const cleanup = () => {
    intro.hidden = true;
    blocked.forEach(el => { el.inert = false; });
    skip.removeEventListener('click', stop);
    document.removeEventListener('keydown', key);
    window.removeEventListener('hashchange', stop);
    motion.removeEventListener('change', preference);
  };
  blocked.forEach(el => { el.inert = true; });
  intro.hidden = false;
  skip.addEventListener('click', stop);
  document.addEventListener('keydown', key);
  window.addEventListener('hashchange', stop);
  motion.addEventListener('change', preference);
  const sequence = async () => {
    const images = covers.map(id => {
      const img = new Image(); img.alt = ''; img.decoding = 'async'; img.draggable = false;
      img.src = `assets/solutions/${id}.svg?v=catalog16-20261213`;
      stack.append(img); return img;
    });
    await Promise.race([Promise.allSettled(images.map(img => img.decode())), delay(1000), cancel]);
    const loaded = images.filter(img => img.complete && img.naturalWidth);
    if (cancelled || loaded.length < 2) return;
    // Fetch/parse modules in parallel with the opening, without starting WebGL until it ends.
    if (!navigator.connection?.saveData) import('./gallery.js?v=card-clarity-20261215').catch(()=>{});
    for (const [index, img] of loaded.entries()) {
      if (cancelled) return;
      img.style.zIndex = String(index + 1);
      img.style.opacity = '1';
      const animation = img.animate([{opacity:0,transform:'translateY(14%)'},{opacity:1,transform:'translateY(0)'}], {duration:180,easing:'cubic-bezier(.2,.7,.2,1)',fill:'both'});
      await Promise.race([animation.finished.catch(()=>{}), cancel]);
      animation.cancel();
      if (cancelled) return;
      intro.dataset.frame = covers[images.indexOf(img)];
      // Each cover gets its own visible dwell, even if the browser is busy.
      await Promise.race([delay(250), cancel]);
    }
    if (cancelled) return;
    const rect = frame.getBoundingClientRect();
    intro.style.setProperty('--boot-x', Math.max(0,(innerWidth-rect.width)/2)+'px');
    intro.style.setProperty('--boot-y', Math.max(0,(innerHeight-rect.height)/2)+'px');
    intro.classList.add('is-expanding');
    await Promise.race([delay(580),cancel]);
  };
  try { await sequence(); } catch (error) { console.warn('Abertura indisponível:', error.message); }
  if (cancelled || !intro.classList.contains('is-expanding')) { cleanup(); return; }
  // Let the app load behind the expanded brand panel, with a bounded wait.
  let observer;
  const sceneReady = new Promise(resolve => {
    observer = new MutationObserver(() => { if (document.body.dataset.scene) resolve(); });
    observer.observe(document.body,{attributes:true,attributeFilter:['data-scene']});
  });
  return async () => {
    try { await Promise.race([sceneReady,delay(1000),cancel]);
      if (!cancelled) { intro.classList.add('is-releasing'); await Promise.race([delay(240),cancel]); }
    } finally { observer.disconnect(); cleanup(); }
  };
}

const release = await opening();
const app = import('./app.js?v=card-clarity-20261215');
try { await Promise.all([app,release?.()]); } finally { if(intro)intro.hidden=true; }
