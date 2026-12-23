/* FreeByrd static-site form bridge (v4).
   Handles both plain <form> elements and Simvoly form widgets (.widget-form[data-role=form] with an <a data-role="submit">).
   Configure in /js/site-config.js (generated from overrides.json "form_endpoint"):
     window.FB_FORM_ENDPOINT = 'https://fb-forms-free-byrd.vercel.app/api/submit';   // the FreeByrd fb-forms receiver
   Posts JSON: { site, page, form_name, fields:{label: value}, submitted_at }
   v3: adds an invisible honeypot field (fb_hp) to every form, follows the receiver's thank_you_url when it returns one,
       and ignores hidden inputs (the intl-tel-input phone clone/search box) so required checks see what the visitor typed.
   v4 (2026-12-15): quizzes with steps. Next no longer submits (the platform script moves the steps), and answers from the
       earlier, now hidden, steps are included. Questions with no label use the step heading. */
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

  // Hidden for its own reasons, not because an earlier quiz step is folded away.
  function hiddenInStep(el, step) {
    for (var n = el; n && n !== step; n = n.parentElement) if (getComputedStyle(n).display === 'none') return true;
    return false;
  }
  function fieldsFrom(root) {
    var out = {}, missing = [], badEmail = false;
    root.querySelectorAll('input, textarea, select').forEach(function (el) {
      var type = (el.type || '').toLowerCase();
      if (type === 'submit' || type === 'button' || type === 'hidden') return;
      // the platform phone widget (intl-tel-input) hides the original input and shows a clone with the same data-name,
      // and adds a country "Search" box: read only what the visitor can see (checkboxes/radios may be styled display:none, keep those)
      if (el.classList.contains('iti__search-input') || el.closest('.iti__dropdown-content')) return;
      var step = el.closest('[data-role="quiz-step"]');
      var stepOpen = !step || step.offsetWidth || step.offsetHeight;
      if (type !== 'checkbox' && type !== 'radio' && el.name !== 'fb_hp' && (stepOpen ? !el.offsetWidth && !el.offsetHeight : hiddenInStep(el, step))) return;
      var heading = step && step.querySelector('.step-heading');
      var key = el.getAttribute('data-name') || el.getAttribute('placeholder') || (heading && heading.textContent.trim().slice(0, 120)) || el.name || el.id;
      if (!key) return;
      var val;
      if (type === 'checkbox') { if (!el.checked) return; val = el.value && el.value !== 'on' ? el.value : 'yes'; }
      else if (type === 'radio') { if (!el.checked) return; val = el.value; }
      else val = el.value;
      if (!stepOpen && !String(val || '').trim()) return;   // a step the visitor skipped
      var wrap = el.closest('.form-field');
      var required = el.required || (wrap && wrap.classList.contains('required-field'));
      if (required && !String(val || '').trim()) missing.push(key);
      if (type === 'file') { if (!val) return; val = val.split(/[\\/]/).pop() + ' (file not received: ask for it by email)'; }
      if (val && type !== 'checkbox' && type !== 'radio' && (type === 'email' || /^\s*e-?mail/i.test(key)) && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(val).trim())) badEmail = true;
      if (out[key] === val) return;   // the phone widget keeps a second copy of the same number
      if (out[key] !== undefined && val) out[key] = out[key] + ', ' + val; else out[key] = val;
    });
    // required questions answered with tiles, radios or tick boxes
    root.querySelectorAll('.form-field.required-field').forEach(function (f) {
      var opts = f.querySelectorAll('input[type="radio"], input[type="checkbox"]');
      if (!opts.length || f.querySelector('input:checked') || !(f.offsetWidth || f.offsetHeight)) return;
      var t = f.querySelector('.title');
      var q = (opts[0].getAttribute('data-name') || (t && t.textContent) || 'the required question').trim().slice(0, 90);
      if (missing.indexOf(q) < 0) missing.push(q);
    });
    return { fields: out, missing: missing, badEmail: badEmail };
  }

  function send(root, formName, onDone) {
    var endpoint = window.FB_FORM_ENDPOINT;
    if (!endpoint) { alert(UNAVAILABLE); return; }
    var data = fieldsFrom(root);
    if (data.missing.length) { alert('Please fill in: ' + data.missing.join(', ')); return; }
    if (data.badEmail) { alert('Please check the email address. It looks like something is missing.'); return; }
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
    var btn = e.target && e.target.closest && e.target.closest('.widget-form [data-role="submit"], .widget-form .theme-button:not([data-role])');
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
