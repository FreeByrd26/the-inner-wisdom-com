/* FreeByrd static-site commerce bridge.
   Configure in /js/site-config.js:
     window.FB_STRIPE_LINKS = { "1 Hour Photo Session": "https://buy.stripe.com/...", "Drop-in Class": "https://buy.stripe.com/..." };
     window.FB_STRIPE_DEFAULT = "https://buy.stripe.com/..." (optional: used when a page has a buy button but no title match)
   On every page: finds platform buy / add-to-cart / book buttons, matches the nearest product title to a Payment Link,
   and turns the button into a direct link to Stripe Checkout. Cart icons and cart links are hidden. */
(function () {
  var links = window.FB_STRIPE_LINKS || {};
  var BUY = /add to cart|buy now|book now|purchase|buy|checkout|register|sign up|enroll|get tickets?/i;
  function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
  var keys = Object.keys(links).map(function (k) { return { key: k, n: norm(k) }; });

  function titleNear(el) {
    var node = el;
    for (var i = 0; i < 8 && node; i++) {
      var h = node.querySelector && node.querySelector('h1, h2, h3, .product-title, .product-name, [class*="title"]');
      if (h && h.innerText.trim()) return h.innerText.trim();
      node = node.parentElement;
    }
    var p = document.querySelector('h1'); return p ? p.innerText.trim() : document.title;
  }
  function linkFor(title) {
    var t = norm(title);
    for (var i = 0; i < keys.length; i++) if (t === keys[i].n) return links[keys[i].key];
    for (var j = 0; j < keys.length; j++) if (t.indexOf(keys[j].n) >= 0 || keys[j].n.indexOf(t) >= 0) return links[keys[j].key];
    return window.FB_STRIPE_DEFAULT || null;
  }
  function wire() {
    var buttons = Array.prototype.slice.call(document.querySelectorAll('a, button, [data-role="add-to-cart"], [data-role="buy"], .store-add-to-cart, .product-buy, .add-to-cart'));
    buttons.forEach(function (b) {
      var txt = (b.innerText || b.value || '').trim();
      var isBuy = BUY.test(txt) || /add-to-cart|buy|purchase/.test(String(b.className) + ' ' + (b.getAttribute('data-role') || ''));
      if (!isBuy || b.getAttribute('data-fb-stripe')) return;
      var url = linkFor(titleNear(b));
      if (!url) return;
      var a = document.createElement('a');
      a.href = url; a.target = '_self'; a.className = b.className; a.setAttribute('data-fb-stripe', '1');
      a.textContent = txt || 'Buy now'; a.style.cssText = b.style.cssText; a.style.cursor = 'pointer';
      b.parentNode.replaceChild(a, b);
    });
    // hide platform cart UI
    Array.prototype.slice.call(document.querySelectorAll('.shopping-cart, .cart-button, a[href*="/store/cart"], .store-cart-button, .cart-items-number')).forEach(function (c) { c.style.display = 'none'; });
    // quantity steppers no longer apply (Checkout has its own)
    Array.prototype.slice.call(document.querySelectorAll('.product-quantity, .quantity-wrapper, [class*="quantity"]')).forEach(function (q) { if (q.querySelector('input')) q.style.display = 'none'; });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
  // platform runtime may re-render widgets after load
  setTimeout(wire, 1500);
})();
