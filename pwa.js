/* 手感实验室 — PWA glue (service worker + install prompt + offline status) */
(function () {
  var root = document.documentElement;
  var isWeb = location.protocol === 'http:' || location.protocol === 'https:';

  function broadcast(name, detail) {
    try { window.dispatchEvent(new CustomEvent(name, { detail: detail })); } catch (e) {}
  }

  /* offline status */
  function syncOnline() {
    root.dataset.online = navigator.onLine ? 'yes' : 'no';
    broadcast('handfeel:online', navigator.onLine);
  }
  window.addEventListener('online', syncOnline);
  window.addEventListener('offline', syncOnline);
  syncOnline();

  /* install prompt */
  var deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    root.dataset.install = 'ready';
    broadcast('handfeel:installable', true);
  });
  window.addEventListener('appinstalled', function () {
    deferredPrompt = null;
    root.dataset.install = 'done';
    broadcast('handfeel:installed', true);
  });

  window.HandfeelPWA = {
    async promptInstall() {
      if (!deferredPrompt) return 'unavailable';
      var promptEvent = deferredPrompt;
      deferredPrompt = null;
      root.dataset.install = 'prompted';
      promptEvent.prompt();
      try {
        var choice = await promptEvent.userChoice;
        return choice && choice.outcome ? choice.outcome : 'dismissed';
      } catch (e) {
        return 'dismissed';
      }
    },
    isInstalled() {
      return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    }
  };
  root.dataset.standalone = window.HandfeelPWA.isInstalled() ? 'yes' : 'no';

  /* service worker */
  if (isWeb && 'serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js', { scope: './' })
        .then(function (reg) {
          root.dataset.sw = 'registered';
          if (reg.active) {
            root.dataset.sw = 'active';
            broadcast('handfeel:offline-ready', true);
          }
          reg.addEventListener('updatefound', function () {
            var worker = reg.installing;
            if (!worker) return;
            worker.addEventListener('statechange', function () {
              if (worker.state === 'activated') {
                root.dataset.sw = 'active';
                broadcast('handfeel:offline-ready', true);
              }
            });
          });
          if (navigator.serviceWorker.ready) {
            navigator.serviceWorker.ready.then(function () {
              root.dataset.sw = 'active';
              broadcast('handfeel:offline-ready', true);
            });
          }
        })
        .catch(function (err) {
          root.dataset.sw = 'failed';
          console.warn('[handfeel] service worker failed', err);
        });
    });
  } else {
    root.dataset.sw = 'unsupported';
  }
})();
