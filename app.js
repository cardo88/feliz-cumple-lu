(function () {
  'use strict';

  // ---------- Utilidades ----------
  var $ = function (id) { return document.getElementById(id); };
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Debe coincidir con normalize() de encrypt.py
  function normalize(s) {
    return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }
  function b64ToBytes(b64) {
    var bin = atob(b64), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  // ---------- Avisos (ntfy.sh) ----------
  // Sin datos personales ni lo que se escribe en la respuesta.
  // Modo silencio: abrir una vez con #<clave>; queda guardado en ese navegador. Solo se publica el SHA-256 de la clave.
  var NTFY = 'https://ntfy.sh/regalo-g12yb4r2jk1izc51tnrp';
  var MUTE_HASH = '5daec4d08e3b4728515f4fe42478f67c7ee2b173ee5cd74ef190a28b253faad9';
  var MUTE_KEY = 'regalo-silencio';
  var silent = false;
  try { silent = localStorage.getItem(MUTE_KEY) === '1'; } catch (e) {}
  var muteReady = (function () {
    var h = location.hash.slice(1);
    if (!h || silent || !window.crypto || !crypto.subtle) return Promise.resolve();
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(h)).then(function (d) {
      var hex = Array.prototype.map.call(new Uint8Array(d), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      if (hex === MUTE_HASH) {
        silent = true;
        try { localStorage.setItem(MUTE_KEY, '1'); } catch (e) {}
        history.replaceState(null, '', location.pathname + location.search);
      }
    }).catch(function () {});
  })();
  function device() {
    var ua = navigator.userAgent, os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android'
      : /Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'Otro';
    var br = /Edg\//.test(ua) ? 'Edge' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /FxiOS|Firefox\//.test(ua) ? 'Firefox'
      : /Safari\//.test(ua) ? 'Safari' : 'navegador';
    if (/WhatsApp|FBAN|FBAV|Instagram/.test(ua)) br = 'navegador de una app';
    return os + ' · ' + br;
  }
  var sent = {};
  function notify(key, title, tag, once) {
    if (silent || (once && sent[key])) return;
    sent[key] = true;
    var hora = new Date().toLocaleTimeString('es-UY', { hour: '2-digit', minute: '2-digit', hour12: false });
    var url = NTFY + '?title=' + encodeURIComponent(title) + '&tags=' + tag;
    var body = device() + ' · ' + hora;
    // sendBeacon: POST text/plain sin depender de CORS y sobrevive al cierre de la pestaña. Fallback: fetch no-cors.
    var ok = false;
    try { ok = !!(navigator.sendBeacon && navigator.sendBeacon(url, body)); } catch (e) {}
    if (!ok) { try { fetch(url, { method: 'POST', body: body, mode: 'no-cors', keepalive: true }).catch(function () {}); } catch (e) {} }
  }
  muteReady.then(function () { notify('visit', 'Regalo: abrió el link', 'eyes', true); });

  // ---------- Descifrado (PBKDF2-SHA256 + AES-256-GCM) ----------
  var payloadP = fetch('assets/regalo.enc.json', { cache: 'no-store' }).then(function (r) { return r.json(); });

  function decrypt(answer) {
    return payloadP.then(function (p) {
      var enc = new TextEncoder();
      return crypto.subtle.importKey('raw', enc.encode(normalize(answer)), 'PBKDF2', false, ['deriveKey'])
        .then(function (base) {
          return crypto.subtle.deriveKey(
            { name: 'PBKDF2', salt: b64ToBytes(p.salt), iterations: p.iter, hash: 'SHA-256' },
            base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
        })
        .then(function (key) {
          return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64ToBytes(p.iv) }, key, b64ToBytes(p.ct));
        })
        .then(function (buf) { return JSON.parse(new TextDecoder().decode(buf)); });
    });
  }

  // ---------- Pregunta ----------
  var form = $('gate-form'), input = $('answer'), btn = $('gate-btn'), msg = $('gate-msg');
  var wrong = ['Mmm, ese no es. Probá de nuevo.', 'Casi... intentá otra vez.', 'Nop. Pensalo bien.'], tries = 0;

  if (!window.crypto || !crypto.subtle) {
    msg.textContent = 'Este navegador no puede abrir el regalo. Probá con Chrome o Safari actualizados.';
    btn.disabled = true;
  }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (!normalize(input.value)) return;
    btn.disabled = true; btn.textContent = 'Abriendo...'; msg.textContent = '';
    decrypt(input.value).then(function (data) {
      mount(data);
      notify('ok', 'Regalo: respuesta correcta' + (tries ? ' (tras ' + tries + ' intento' + (tries > 1 ? 's' : '') + ' fallido' + (tries > 1 ? 's' : '') + ')' : ''), 'key', true);
      input.blur();
      $('gate').classList.add('gone');
      $('intro').classList.remove('wait');
    }).catch(function () {
      msg.textContent = wrong[tries++ % wrong.length];
      form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake');
      btn.disabled = false; btn.textContent = 'Abrir';
      input.select();
    });
  });

  // ---------- Inserta el contenido descifrado ----------
  var imgUrl = null;
  function mount(data) {
    var bytes = b64ToBytes(data.img);
    imgUrl = URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }));
    $('content').innerHTML = data.html.split('{{IMG}}').join(imgUrl);
    bindCard();
  }

  // ---------- Confeti ----------
  var cv = $('confetti'), cx = cv.getContext('2d'), parts = [], raf = null;
  var colors = ['#e2be6e', '#f3dca3', '#b8913f', '#f6ecd6', '#ffffff'];
  function size() { var d = window.devicePixelRatio || 1; cv.width = innerWidth * d; cv.height = innerHeight * d; cx.setTransform(d, 0, 0, d, 0, 0); }
  size(); addEventListener('resize', size);
  function burst(x, y, n) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, s = 4 + Math.random() * 9;
      parts.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 7, w: 6 + Math.random() * 6, h: 3 + Math.random() * 5,
        r: Math.random() * 6, vr: (Math.random() - .5) * .35, c: colors[i % colors.length], life: 0, ttl: 150 + Math.random() * 90,
        ribbon: Math.random() < .25 });
    }
    if (!raf) tick();
  }
  function rain(n) {
    for (var i = 0; i < n; i++) {
      parts.push({ x: Math.random() * innerWidth, y: -20 - Math.random() * innerHeight * .6, vx: (Math.random() - .5) * 1.5, vy: 1 + Math.random() * 2,
        w: 6 + Math.random() * 5, h: 3 + Math.random() * 4, r: Math.random() * 6, vr: (Math.random() - .5) * .2,
        c: colors[i % colors.length], life: 0, ttl: 420, ribbon: Math.random() < .2 });
    }
    if (!raf) tick();
  }
  function tick() {
    cx.clearRect(0, 0, innerWidth, innerHeight);
    parts = parts.filter(function (p) { return p.life < p.ttl && p.y < innerHeight + 40; });
    parts.forEach(function (p) {
      p.life++; p.vx *= .985; p.vy = p.vy * .985 + .18; p.x += p.vx + Math.sin(p.life / 12) * .6; p.y += p.vy; p.r += p.vr;
      cx.save(); cx.globalAlpha = Math.min(1, (p.ttl - p.life) / 40); cx.translate(p.x, p.y); cx.rotate(p.r); cx.fillStyle = p.c;
      if (p.ribbon) { cx.fillRect(-1.5, -p.w, 3, p.w * 2); }
      else { cx.scale(1, Math.cos(p.life / 6)); cx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); }
      cx.restore();
    });
    raf = parts.length ? requestAnimationFrame(tick) : (cx.clearRect(0, 0, innerWidth, innerHeight), null);
  }

  // ---------- Apertura del regalo ----------
  var gift = $('gift'), opened = false;
  gift.addEventListener('click', function () {
    if (opened) return; opened = true;
    notify('gift', 'Regalo: abrió la caja', 'gift', true);
    gift.classList.add('open');
    if (navigator.vibrate) navigator.vibrate([30, 40, 30]);
    var b = gift.getBoundingClientRect();
    if (!reduce) { burst(b.left + b.width / 2, b.top + b.height * .35, 160); setTimeout(function () { rain(120); }, 500); }
    setTimeout(function () {
      $('intro').classList.add('gone'); $('content').classList.add('show'); document.body.classList.remove('locked');
      window.scrollTo(0, 0); observe();
    }, reduce ? 50 : 1100);
  });

  function observe() {
    var els = document.querySelectorAll('.reveal');
    if (!('IntersectionObserver' in window)) { els.forEach(function (e) { e.classList.add('in'); }); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { threshold: .15 });
    els.forEach(function (e, i) { e.style.transitionDelay = (i < 2 ? i * 0.25 : 0) + 's'; io.observe(e); });
  }

  // ---------- Inclinación del certificado ----------
  function bindCard() {
    var card = $('card'); if (!card) return;
    card.addEventListener('pointermove', function (e) {
      if (reduce) return;
      var r = card.getBoundingClientRect(), px = (e.clientX - r.left) / r.width - .5, py = (e.clientY - r.top) / r.height - .5;
      card.style.transform = 'rotateY(' + (px * 10) + 'deg) rotateX(' + (-py * 10) + 'deg)';
    });
    card.addEventListener('pointerleave', function () { card.style.transform = ''; });
  }
})();
