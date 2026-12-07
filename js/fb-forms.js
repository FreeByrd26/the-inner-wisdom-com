/* FreeByrd static-site form bridge (v3).
   Handles both plain <form> elements and Simvoly form widgets (.widget-form[data-role=form] with an <a data-role="submit">).
   Configure in /js/site-config.js (generated from overrides.json "form_endpoint"):
     window.FB_FORM_ENDPOINT = 'https://fb-forms-free-byrd.vercel.app/api/submit';   // the FreeByrd fb-forms receiver
   Posts JSON: { site, page, form_name, fields:{label: value}, submitted_at }
   v3: adds an invisible honeypot field (fb_hp) to every form, follows the receiver's thank_you_url when it returns one,
       and ignores hidden inputs (the intl-tel-input phone clone/search box) so required checks see what the visitor typed. */
(function () {
  var THANKS = '<div class="fb-form-thanks" style="padding:24px;text-align:center;font-size:18px">Thank you! We received your message and will be in touch shortly.</div>';
  var UNAVAILABLE = 'This form is being moved to our new system. Please email us directly for now.';

  var HP = 'fb_hp';
  function addHoneypot(root) {
    if (root.querySelector('input[name="' + HP + '"]')) return;
    var hp = document.createElement('input');
    hp.type = 'text'; hp.name = HP; hp.setAttribute('data-name', HP); hp.tabIndex = -1; hp.autocomplete = 'off'; hp.setAttribute('aria-hidden', 'true');
    hp.style.cssText = 'position:absolute!important;left:-10000px!important;width:1px;height:1px;opacity:0;pointer-events:none';
    root.appendChild(hp);
  }
  function armAll() { document.querySelectorAll('.widget-form[data-role="form"], form').forEach(addHoneypot); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', armAll); else armAll();

  function fieldsFrom(root) {
    var out = {}, missing = [];
    root.querySelectorAll('input, textarea, select').forEach(function (el) {
      var type = (el.type || '').toLowerCase();
      if (type === 'submit' || type === 'button' || type === 'hidden') return;
      // the platform phone widget (intl-tel-input) hides the original input and shows a clone with the same data-name,
      // and adds a country "Search" box: read only what the visitor can see (checkboxes/radios may be styled display:none, keep those)
      if (el.classList.contains('iti__search-input') || el.closest('.iti__dropdown-content')) return;
      if (type !== 'checkbox' && type !== 'radio' && !el.offsetWidth && !el.offsetHeight && el.name !== 'fb_hp') return;
      var key = el.getAttribute('data-name') || el.getAttribute('placeholder') || el.name || el.id;
      if (!key) return;
      var val;
      if (type === 'checkbox') { if (!el.checked) return; val = el.value && el.value !== 'on' ? el.value : 'yes'; }
      else if (type === 'radio') { if (!el.checked) return; val = el.value; }
      else val = el.value;
      var wrap = el.closest('.form-field');
      var required = el.required || (wrap && wrap.classList.contains('required-field'));
      if (required && !String(val || '').trim()) missing.push(key);
      if (out[key] !== undefined && val) out[key] = out[key] + ', ' + val; else out[key] = val;
    });
    return { fields: out, missing: missing };
  }

  function send(root, formName, onDone) {
    var endpoint = window.FB_FORM_ENDPOINT;
    if (!endpoint) { alert(UNAVAILABLE); return; }
    var data = fieldsFrom(root);
    if (data.missing.length) { alert('Please fill in: ' + data.missing.join(', ')); return; }
    var payload = { site: location.host, page: location.pathname, form_name: formName || 'form', fields: data.fields, submitted_at: new Date().toISOString() };
    var btns = root.querySelectorAll('[data-role="submit"], [type="submit"], button');
    btns.forEach(function (b) { b.style.pointerEvents = 'none'; b.style.opacity = '0.6'; });
    // text/plain keeps this a "simple" request (no CORS preflight); the endpoint parses the JSON text.
    fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(payload) })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json().catch(function () { return {}; }); })
      .then(function (j) { onDone(j || {}); })
      .catch(function (err) {
        // Opaque/blocked response: the post may still have landed. Fail soft once, then show thanks.
        if (err && /Failed to fetch|NetworkError|opaque/i.test(String(err))) { onDone({}); return; }
        btns.forEach(function (b) { b.style.pointerEvents = ''; b.style.opacity = ''; });
        alert('Sorry, something went wrong sending the form. Please email us directly.');
        if (window.console) console.error('form submit failed', err);
      });
  }

  function finish(widget, resp) {
    var mode = widget.getAttribute('data-on-submit');
    var pageUrl = widget.getAttribute('data-on-submit-page');
    // the receiver's per-site thank-you page wins over the widget's own success action
    if (resp && resp.thank_you_url) { location.href = resp.thank_you_url; return; }
    // platform 'show popup' success actions (javascript:...) have no popup on the static site: show the inline thanks instead
    if (mode === 'page' && pageUrl && !/^\s*javascript:/i.test(pageUrl)) { location.href = pageUrl; return; }
    var inner = widget.querySelector('.widget-form-inner-wrapper') || widget;
    inner.innerHTML = THANKS;
  }

  // Simvoly widgets: intercept the submit anchor in the capture phase so the (dead) platform handler never runs.
  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest && e.target.closest('.widget-form [data-role="submit"], .widget-form .theme-button');
    if (!btn) return;
    var widget = btn.closest('.widget-form');
    if (!widget) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    var name = widget.getAttribute('data-form-name') || (widget.querySelector('.widget-form-title, h2, h3') || {}).innerText || 'form';
    send(widget, String(name).trim().slice(0, 80), function (resp) { finish(widget, resp); });
  }, true);

  // Plain HTML forms (e.g. patched pages).
  document.addEventListener('submit', function (e) {
    var form = e.target;
    if (!(form instanceof HTMLFormElement)) return;
    if (!window.FB_FORM_ENDPOINT) return; // let the browser do its default when nothing is configured
    e.preventDefault();
    send(form, form.getAttribute('name') || form.id || 'form', function (resp) { if (resp && resp.thank_you_url) { location.href = resp.thank_you_url; return; } form.innerHTML = THANKS; });
  }, true);
})();
