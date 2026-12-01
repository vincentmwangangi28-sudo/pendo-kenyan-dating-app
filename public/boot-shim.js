// Pendo boot environment & iframe-safe WebSocket HMR guard (loaded externally for strict XSS CSP)
(function () {
  window.global = window;
  window.process = window.process || {
    env: {
      NODE_ENV: window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1' ? 'development' : 'production',
      API_KEY: '',
      GEMINI_API_KEY: '',
    },
    versions: {},
    platform: 'browser',
  };

  var OrigWebSocket = window.WebSocket;
  if (OrigWebSocket) {
    var PatchedWebSocket = function (url, protocols) {
      var protoStr = Array.isArray(protocols) ? protocols.join(',') : String(protocols || '');
      if (protoStr.indexOf('vite-hmr') !== -1 || protoStr.indexOf('vite-ping') !== -1) {
        var dummy = new EventTarget();
        dummy.url = url;
        dummy.readyState = 1;
        dummy.protocol = protoStr;
        dummy.extensions = '';
        dummy.bufferedAmount = 0;
        dummy.binaryType = 'blob';
        dummy.send = function () {};
        dummy.close = function () {
          dummy.readyState = 3;
        };
        setTimeout(function () {
          if (typeof dummy.onopen === 'function') dummy.onopen(new Event('open'));
          dummy.dispatchEvent(new Event('open'));
        }, 10);
        return dummy;
      }
      return protocols !== undefined ? new OrigWebSocket(url, protocols) : new OrigWebSocket(url);
    };
    PatchedWebSocket.prototype = OrigWebSocket.prototype;
    PatchedWebSocket.CONNECTING = OrigWebSocket.CONNECTING;
    PatchedWebSocket.OPEN = OrigWebSocket.OPEN;
    PatchedWebSocket.CLOSING = OrigWebSocket.CLOSING;
    PatchedWebSocket.CLOSED = OrigWebSocket.CLOSED;
    window.WebSocket = PatchedWebSocket;
  }

  // Suppress transient iframe HMR WebSocket errors cleanly
  window.addEventListener(
    'error',
    function (e) {
      if (e && e.message && (e.message.indexOf('WebSocket') !== -1 || e.message.indexOf('closed without opened') !== -1)) {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    },
    true
  );
  window.addEventListener(
    'unhandledrejection',
    function (e) {
      if (e && e.reason && (String(e.reason).indexOf('WebSocket') !== -1 || String(e.reason).indexOf('closed without opened') !== -1)) {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    },
    true
  );

  // Defer Ahrefs Analytics strictly on public production hosts after first engagement or 8s idle
  var host = window.location.hostname;
  if (host !== 'localhost' && host !== '127.0.0.1') {
    var ahrefsLoaded = false;
    var loadAhrefs = function () {
      if (ahrefsLoaded) return;
      ahrefsLoaded = true;
      ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(function (ev) {
        window.removeEventListener(ev, loadAhrefs, { passive: true });
      });
      var s = document.createElement('script');
      s.src = 'https://analytics.ahrefs.com/analytics.js';
      s.dataset.key = 'e3R4siP2DYpD0XoWG15Rew';
      s.async = true;
      document.head.appendChild(s);
    };
    ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(function (ev) {
      window.addEventListener(ev, loadAhrefs, { passive: true, once: true });
    });
    window.addEventListener('load', function () {
      setTimeout(loadAhrefs, 8000);
    });
  }

  // Promote non-blocking Google Fonts stylesheet externally (avoids inline onload CSP violation)
  var promoteFonts = function () {
    var gf = document.getElementById('pendo-google-fonts');
    if (gf && gf.media !== 'all') {
      gf.media = 'all';
    }
  };
  document.addEventListener('DOMContentLoaded', function () {
    var gf = document.getElementById('pendo-google-fonts');
    if (!gf) return;
    if (gf.sheet) {
      gf.media = 'all';
    } else {
      gf.addEventListener('load', promoteFonts, { once: true });
      window.addEventListener('load', promoteFonts, { once: true });
    }
  });
})();
