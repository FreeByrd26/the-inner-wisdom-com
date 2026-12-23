/* FreeByrd visit counter. Cookieless: sends the page path, the outside site that linked here (host only) and utm tags,
   plus taps on phone, email and directions links.
   Copied into each site's /js/ at build time. Needs window.FB_FORM_ENDPOINT from js/site-config.js.
   Leave your own visits out on a device: open any page once with ?fb_ignore=1 (undo with ?fb_ignore=0). */
(function () {
  var endpoint = String(window.FB_FORM_ENDPOINT || '').replace(/\/submit$/, '/visit');
  if (!/\/visit$/.test(endpoint) || navigator.webdriver) return;
  var q = new URLSearchParams(location.search);
  try {
    if (q.get('fb_ignore') === '1') localStorage.setItem('fb_ignore', '1');
    if (q.get('fb_ignore') === '0') localStorage.removeItem('fb_ignore');
    if (localStorage.getItem('fb_ignore')) return;
  } catch (e) {}
  function send(kind) {
    var ref = '';
    try { var h = new URL(document.referrer).hostname; if (h !== location.hostname) ref = h; } catch (e) {}
    var body = JSON.stringify({ kind: kind, path: location.pathname, referrer: ref, utm_source: q.get('utm_source'), utm_medium: q.get('utm_medium'), utm_campaign: q.get('utm_campaign') });
    if (navigator.sendBeacon && navigator.sendBeacon(endpoint, body)) return;
    fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: body, keepalive: true }).catch(function () {});
  }
  if (document.prerendering) document.addEventListener('prerenderingchange', function () { send('view'); }, { once: true }); else send('view');
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var h = a.getAttribute('href');
    if (/^tel:/i.test(h)) send('call');
    else if (/^mailto:/i.test(h)) send('email');
    else if (/^https?:\/\/((www\.)?google\.[a-z.]+\/maps|maps\.google\.|maps\.app\.goo\.gl|goo\.gl\/maps|maps\.apple\.com)/i.test(h)) send('directions');
  }, true);
})();
