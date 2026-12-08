/* Seasonal decoration only: no requests, sessions or document contents. */
(() => {
  if (window.self !== window.top) return;
  const now = new Date();
  if (!(now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= 6))) return;
  const body = document.body, key = 'cancionero_christmas_effects_v1';
  if (body.dataset.christmasReady) return;
  body.dataset.christmasReady = 'true';
  let enabled = true;
  try { enabled = localStorage.getItem(key) !== 'off'; } catch {}
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const header = document.querySelector('.legal-return-bar, header.top, header.brand, body > header, .admin-hero, main > .back') || document.querySelector('main');
  if (!header) return;
  const host = header.matches('a') ? header.parentElement : header;
  host.classList.add('holiday-header');
  if (getComputedStyle(host).position === 'static') host.classList.add('holiday-positioned');
  const wire = document.createElement('div');
  wire.className = 'holiday-wire'; wire.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 15; i++) { const bulb = document.createElement('span'); bulb.className = 'holiday-bulb'; bulb.style.setProperty('--bulb-step', String(i)); wire.append(bulb); }
  host.prepend(wire);
  document.querySelectorAll('img.crest, .reader-brand img, header.brand > img').forEach(img => {
    const wrap = document.createElement('span'); wrap.className = 'holiday-crest';
    img.before(wrap); wrap.append(img);
  });
  const toggle = document.createElement('button');
  toggle.type = 'button'; toggle.className = 'holiday-toggle';
  toggle.textContent = 'Efectos navideños';
  toggle.setAttribute('aria-label', 'Efectos navideños');
  host.append(toggle);
  const snow = document.createElement('div');
  snow.className = 'holiday-snow'; snow.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 20; i++) {
    const flake = document.createElement('span'); flake.className = 'holiday-flake';
    flake.style.setProperty('--left', ((i * 47) % 100) + '%');
    flake.style.setProperty('--delay', -(i * .7) + 's');
    flake.style.setProperty('--duration', (10 + i % 7) + 's');
    snow.append(flake);
  }
  body.append(snow);
  const welcome = document.querySelector('#inicioPremium');
  if (welcome) {
    const greeting = document.createElement('p'); greeting.className = 'holiday-greeting';
    greeting.textContent = 'Que nunca falte una canción. Música, tradición y una feliz Navidad. ¡Aúpa Tuna!';
    welcome.prepend(greeting);
  }
  document.querySelectorAll('.site-footer').forEach(footer => {
    const greeting = document.createElement('p'); greeting.className = 'holiday-footer';
    greeting.textContent = '❧ ¡Aúpa Tuna! · Felices fiestas ❧'; footer.prepend(greeting);
  });
  const quietPage = ['reader','admin','reset'].includes(body.dataset.page) || ['attendance','legal'].includes(body.dataset.ui) || location.pathname === '/mi-ficha.html';
  function refresh() {
    if (body.classList.contains('holiday-enabled') !== enabled) body.classList.toggle('holiday-enabled', enabled);
    toggle.setAttribute('aria-pressed', String(enabled));
    const reading = body.classList.contains('reading') || [...document.querySelectorAll('#vista-detalle, #detail, dialog[open], .modal-backdrop.open, .announcement-backdrop.open, .photo-viewer.open, #accessGate:not(.hidden)')].some(el => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden');
    const editing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName || '');
    snow.hidden = !enabled || quietPage || reading || editing || reduced.matches || document.hidden;
    const paused = quietPage || reduced.matches || document.hidden || reading || editing;
    if (body.classList.contains('holiday-paused') !== paused) body.classList.toggle('holiday-paused', paused);
  }
  toggle.addEventListener('click', () => {
    enabled = !enabled;
    try { localStorage.setItem(key, enabled ? 'on' : 'off'); } catch {}
    refresh();
  });
  // Observe only visibility state; decoration and render loops never trigger this observer.
  const observer = new MutationObserver(refresh);
  document.querySelectorAll('#vista-detalle, #detail, #reader, #permissionViewer, #authModal, #announcementPopup, #photoViewer, #accessGate').forEach(el => observer.observe(el, {attributes:true, attributeFilter:['class','style','hidden','open']}));
  observer.observe(body, {attributes:true, attributeFilter:['class']});
  new MutationObserver(records => {
    for (const record of records) for (const node of record.addedNodes) {
      if (node.nodeType !== 1) continue;
      const dialogs = [...node.querySelectorAll('dialog')];
      if (node.matches('dialog')) dialogs.push(node);
      for (const dialog of dialogs) observer.observe(dialog, {attributes:true, attributeFilter:['open']});
    }
    refresh();
  }).observe(body, {childList:true, subtree:true});
  // Avoid class mutations on body in the observer's callback when state is unchanged.
  document.addEventListener('focusin', refresh); document.addEventListener('focusout', refresh);
  document.addEventListener('visibilitychange', refresh);
  reduced.addEventListener?.('change', refresh);
  window.addEventListener('storage', event => { if (event.key === key) { enabled = event.newValue !== 'off'; refresh(); } });
  refresh();
})();
