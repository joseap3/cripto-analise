/* ═══════════════════════════════════════════════════════════════
   CRYPTO ANALYZER PRO — PWA Manager
   Service Worker registration, install prompt, offline handling
═══════════════════════════════════════════════════════════════ */

let swRegistration = null;
let deferredInstallPrompt = null;
let isOnline = navigator.onLine;

// ── Service Worker Registration ───────────────────────────────────

async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) {
    console.log('[PWA] Service Workers not supported');
    return;
  }

  try {
    swRegistration = await navigator.serviceWorker.register('/sw.js', {
      scope: '/',
      updateViaCache: 'none',
    });

    console.log('[PWA] Service Worker registered, scope:', swRegistration.scope);

    // Check for updates
    swRegistration.addEventListener('updatefound', () => {
      const newWorker = swRegistration.installing;
      console.log('[PWA] New Service Worker installing...');

      newWorker.addEventListener('statechange', () => {
        if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
          console.log('[PWA] New version available');
          showUpdateBanner();
        }
      });
    });

    // Handle controller change (after update)
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      console.log('[PWA] Service Worker updated, reloading...');
      window.location.reload();
    });

    // Listen for messages from SW
    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data?.type === 'ONLINE') {
        setOnlineStatus(true);
      }
      if (event.data?.type === 'CACHE_CLEARED') {
        showToast('Cache limpo', 'info');
      }
    });

    // Periodic update check (every 60 min)
    setInterval(() => swRegistration.update(), 60 * 60 * 1000);

  } catch (err) {
    console.warn('[PWA] Service Worker registration failed:', err);
  }
}

// ── Install Prompt ────────────────────────────────────────────────

window.addEventListener('beforeinstallprompt', (event) => {
  // Prevent the mini-infobar from appearing
  event.preventDefault();
  deferredInstallPrompt = event;

  // Show custom install banner (only if not dismissed recently)
  const dismissed = localStorage.getItem('pwa-install-dismissed');
  const dismissedAt = parseInt(dismissed || '0');
  const daysSinceDismissed = (Date.now() - dismissedAt) / (1000 * 60 * 60 * 24);

  if (!dismissed || daysSinceDismissed > 7) {
    setTimeout(() => showInstallBanner(), 3000); // Show after 3s
  }

  console.log('[PWA] Install prompt captured');
});

window.addEventListener('appinstalled', () => {
  console.log('[PWA] App installed!');
  deferredInstallPrompt = null;
  hideInstallBanner();
  showToast('App instalado com sucesso! ✓', 'success');
  localStorage.setItem('pwa-installed', 'true');
});

function showInstallBanner() {
  const banner = document.getElementById('pwaInstallBanner');
  if (banner && deferredInstallPrompt) {
    banner.style.display = 'flex';
    banner.classList.add('pwa-banner-slide-in');
  }
}

function hideInstallBanner() {
  const banner = document.getElementById('pwaInstallBanner');
  if (banner) {
    banner.style.display = 'none';
  }
}

// (install/dismiss buttons wired in DOMContentLoaded)

// ── Update Banner ─────────────────────────────────────────────────

function showUpdateBanner() {
  const banner = document.getElementById('pwaUpdateBanner');
  if (banner) banner.style.display = 'flex';
}

function updateSW() {
  if (swRegistration?.waiting) {
    swRegistration.waiting.postMessage('SKIP_WAITING');
  }
  document.getElementById('pwaUpdateBanner').style.display = 'none';
}

// ── Online / Offline Handling ─────────────────────────────────────

function setOnlineStatus(online) {
  isOnline = online;
  const bar = document.getElementById('networkOfflineBar');
  const dot = document.querySelector('.status-dot');
  const label = document.getElementById('connLabel');

  if (online) {
    if (bar) bar.style.display = 'none';
    if (dot) { dot.className = 'status-dot online'; }
    if (label) label.textContent = 'Online';
    document.body.classList.remove('offline-mode');
  } else {
    if (bar) bar.style.display = 'flex';
    if (dot) { dot.className = 'status-dot offline'; }
    if (label) label.textContent = 'Offline';
    document.body.classList.add('offline-mode');
  }
}

window.addEventListener('online', () => {
  console.log('[PWA] Back online');
  setOnlineStatus(true);
  showToast('Conexão restaurada', 'success');
  // Try to sync
  if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
    navigator.serviceWorker.ready.then(reg => {
      if ('sync' in reg) reg.sync.register('check-alerts').catch(() => {});
    });
  }
});

window.addEventListener('offline', () => {
  console.log('[PWA] Gone offline');
  setOnlineStatus(false);
  showToast('Sem conexão — modo offline', 'info');
});

// ── iOS PWA Detection & Instructions ─────────────────────────────

function isIos() {
  return /iphone|ipad|ipod/.test(navigator.userAgent.toLowerCase());
}

function isInStandaloneMode() {
  return window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;
}

function showIosInstallInstructions() {
  if (isIos() && !isInStandaloneMode()) {
    const dismissed = localStorage.getItem('ios-install-dismissed');
    if (dismissed) return;

    setTimeout(() => {
      const banner = document.getElementById('pwaInstallBanner');
      if (banner) {
        // Replace install button with iOS instructions
        banner.querySelector('.pwa-install-text strong').textContent = 'Instalar no iPhone/iPad';
        banner.querySelector('.pwa-install-text span').textContent =
          'Toque em ⬆ Compartilhar → "Adicionar à Tela de Início"';
        const installBtn = document.getElementById('pwaInstallBtn');
        if (installBtn) installBtn.style.display = 'none';
        banner.style.display = 'flex';
      }
    }, 2000);
  }
}

// ── Standalone mode enhancements ─────────────────────────────────

function handleStandaloneMode() {
  if (isInStandaloneMode()) {
    document.body.classList.add('pwa-standalone');
    console.log('[PWA] Running in standalone mode');

    // Update theme-color dynamically based on current theme
    const updateThemeColor = () => {
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      const meta = document.getElementById('themeColorMeta');
      if (meta) meta.content = isDark ? '#0a0c10' : '#0066ff';
    };

    updateThemeColor();
    // Watch for theme changes
    const observer = new MutationObserver(updateThemeColor);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }
}

// ── URL param handling (shortcuts) ───────────────────────────────

function handleStartupParams() {
  const params = new URLSearchParams(window.location.search);
  const sym = params.get('symbol');
  const tf = params.get('tf');

  if (sym) {
    const dashSym = document.getElementById('dashSymbol');
    if (dashSym) dashSym.value = sym.toUpperCase();
  }
  if (tf) {
    const dashTf = document.getElementById('dashTimeframe');
    if (dashTf) dashTf.value = tf;
  }
}

// ── Init ──────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  registerServiceWorker();
  handleStandaloneMode();
  showIosInstallInstructions();
  handleStartupParams();
  setOnlineStatus(navigator.onLine);

  // Wire up install/dismiss buttons (DOM is ready now)
  document.getElementById('pwaInstallBtn')?.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    hideInstallBanner();
    if (outcome === 'accepted') showToast('Instalando app... ✓', 'success');
  });

  document.getElementById('pwaDismissBtn')?.addEventListener('click', () => {
    hideInstallBanner();
    localStorage.setItem('pwa-install-dismissed', Date.now().toString());
  });
});
