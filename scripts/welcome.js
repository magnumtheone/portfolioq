(() => {
  'use strict';
  const dialog = document.getElementById('visitor-welcome');
  if (!dialog || typeof dialog.showModal !== 'function') return;
  // Keep a simple local preference, never an identity or tracking identifier.
  const key = 'dw-welcome-seen-v1';
  let storage = null;
  for (const name of ['localStorage', 'sessionStorage']) {
    try {
      const candidate = window[name];
      if (candidate.getItem(key) === '1') return;
      candidate.setItem(key + '-probe', '1');
      candidate.removeItem(key + '-probe');
      if (!storage) storage = candidate;
    } catch (_) { /* Private/restricted contexts may deny storage. */ }
  }
  // If nothing can remember the invitation, do not repeatedly interrupt visitors.
  // Respect intentional deep links (for example, a link to #about or #contact).
  if (!storage || location.hash && location.hash !== '#top') return;
  let destination = null;
  const close = () => {
    document.documentElement.classList.remove('welcome-open');
    if (dialog.open) dialog.close();
  };
  dialog.querySelectorAll('[data-welcome-close]').forEach(button => button.addEventListener('click', close));
  dialog.querySelectorAll('a[href]').forEach(link => link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const href = link.getAttribute('href');
    destination = href.startsWith('#') ? document.getElementById(href.slice(1)) : null;
    close(); // Existing website navigation and smooth scrolling remain in charge.
  }));
  dialog.addEventListener('close', () => {
    document.documentElement.classList.remove('welcome-open');
    const next = destination || document.querySelector('.hero-title');
    if (next) {
      if (!next.hasAttribute('tabindex')) next.setAttribute('tabindex','-1');
      next.focus({ preventScroll: true });
    }
  });
  dialog.addEventListener('click', event => {
    // Backdrop only, not clicks inside the padded dialog.
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) close();
  });
  function openOnce() {
    if (location.hash && location.hash !== '#top') return;
    if (document.documentElement.classList.contains('is-intro') || document.querySelector('.curtain')) return false;
    try {
      if (storage.getItem(key) === '1') return;
      dialog.showModal();
      document.documentElement.classList.add('welcome-open');
      storage.setItem(key, '1');
      document.getElementById('welcome-title').focus({ preventScroll: true });
    } catch (_) { close(); }
    return true;
  }
  // Independent from the site's existing cinematic intro; this is not a loader.
  if (openOnce() === false) {
    const observer = new MutationObserver(() => {
      if (openOnce() !== false) observer.disconnect();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    setTimeout(() => observer.disconnect(), 7500);
  }
})();
