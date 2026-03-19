/* ═══════════════════════════════════════════════════════════════
   CRYPTO ANALYZER PRO — Main Application Logic
═══════════════════════════════════════════════════════════════ */

// ── State ────────────────────────────────────────────────────────
let autoUpdateTimer = null;
let updateIntervalSec = 5;
let currentSymbol = 'BTCUSDT';
let currentTimeframe = '1h';
let currentTheme = 'light';
let isAnalyzing = false;
let tickerTimer = null;

const API = '';  // Relative base URL

// ── Init ─────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', async () => {
  initClock();
  await loadSettings();
  await loadFavorites();
  await loadAlerts();
  startTickerLoop();
  checkServerConnection();
  showView('dashboard', document.querySelector('.nav-item[data-view="dashboard"]'));
  
  // Auto-analyze on load
  setTimeout(() => {
    const sym = document.getElementById('dashSymbol').value;
    const tf = document.getElementById('dashTimeframe').value;
    if (sym) doAnalyze(sym, tf);
  }, 500);
});

// ── Clock ────────────────────────────────────────────────────────

function initClock() {
  const el = document.getElementById('liveTime');
  setInterval(() => {
    const now = new Date();
    el.textContent = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }, 1000);
}

// ── Settings ─────────────────────────────────────────────────────

async function loadSettings() {
  try {
    const res = await fetch(`${API}/api/settings`);
    const settings = await res.json();
    
    currentTheme = settings.theme || 'light';
    updateIntervalSec = parseInt(settings.update_interval || '5');
    currentSymbol = settings.default_symbol || 'BTCUSDT';
    currentTimeframe = settings.default_timeframe || '1h';
    
    applyTheme(currentTheme);
    
    // Set form defaults
    const sym = document.getElementById('dashSymbol');
    if (sym) sym.value = currentSymbol;
    const tf = document.getElementById('dashTimeframe');
    if (tf) tf.value = currentTimeframe;
    const intEl = document.getElementById('updateInterval');
    if (intEl) intEl.value = updateIntervalSec.toString();
    const settInt = document.getElementById('settingInterval');
    if (settInt) settInt.value = updateIntervalSec;
    const settSym = document.getElementById('settingSymbol');
    if (settSym) settSym.value = currentSymbol;
    const settTf = document.getElementById('settingTf');
    if (settTf) settTf.value = currentTimeframe;
    
    startAutoUpdate();
  } catch (e) {
    console.warn('Settings load failed', e);
  }
}

async function saveSettings() {
  const interval = document.getElementById('settingInterval')?.value || '5';
  const symbol = document.getElementById('settingSymbol')?.value || 'BTCUSDT';
  const tf = document.getElementById('settingTf')?.value || '1h';
  
  updateIntervalSec = parseInt(interval);
  
  try {
    await fetch(`${API}/api/settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ update_interval: interval, default_symbol: symbol.toUpperCase(), default_timeframe: tf, theme: currentTheme })
    });
    showToast('Configurações salvas', 'success');
    startAutoUpdate();
  } catch (e) {
    showToast('Erro ao salvar configurações', 'error');
  }
}

// ── Theme ─────────────────────────────────────────────────────────

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  currentTheme = theme;
  
  const icon = document.getElementById('themeIcon');
  const label = document.getElementById('themeLabel');
  if (icon) icon.textContent = theme === 'dark' ? '☾' : '☀';
  if (label) label.textContent = theme === 'dark' ? 'Modo Claro' : 'Modo Escuro';
  
  const lightBtn = document.getElementById('themeLight');
  const darkBtn = document.getElementById('themeDark');
  if (lightBtn) lightBtn.classList.toggle('active', theme === 'light');
  if (darkBtn) darkBtn.classList.toggle('active', theme === 'dark');
  
  rebuildChartsForTheme();
}

function toggleTheme() {
  const newTheme = currentTheme === 'light' ? 'dark' : 'light';
  applyTheme(newTheme);
  fetch(`${API}/api/settings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ theme: newTheme })
  }).catch(() => {});
}

function setTheme(theme) {
  applyTheme(theme);
  fetch(`${API}/api/settings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ theme })
  }).catch(() => {});
}

// ── Navigation ────────────────────────────────────────────────────

function showView(viewId, btn) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
  
  const view = document.getElementById(`view-${viewId}`);
  if (view) view.classList.add('active');
  if (btn) btn.classList.add('active');
  
  // Lazy-load view data
  if (viewId === 'history') loadHistory();
  if (viewId === 'alerts') loadAlerts();
  if (viewId === 'analyzer') loadFavorites();
  
  // Close mobile sidebar
  document.getElementById('sidebar')?.classList.remove('mobile-open');
}

function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  const main = document.getElementById('mainContent');
  
  if (window.innerWidth <= 900) {
    sidebar?.classList.toggle('mobile-open');
  } else {
    sidebar?.classList.toggle('collapsed');
  }
}

// Initialize sidebar toggle button
document.getElementById('sidebarToggle')?.addEventListener('click', () => {
  document.getElementById('sidebar')?.classList.toggle('collapsed');
});

// ── Connection Status ─────────────────────────────────────────────

async function checkServerConnection() {
  try {
    const res = await fetch(`${API}/api/health`, { signal: AbortSignal.timeout(3000) });
    const data = await res.json();
    setConnectionStatus(data.status === 'ok');
  } catch {
    setConnectionStatus(false);
  }
}

function setConnectionStatus(online) {
  const dot = document.querySelector('.status-dot');
  const label = document.getElementById('connLabel');
  if (dot) { dot.className = 'status-dot ' + (online ? 'online' : 'offline'); }
  if (label) label.textContent = online ? 'Online' : 'Offline';
}

// ── Market Ticker ─────────────────────────────────────────────────

const TICKER_SYMBOLS = ['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'SOLUSDT', 'XRPUSDT'];
let lastTickerPrices = {};

async function updateTicker() {
  try {
    const promises = TICKER_SYMBOLS.map(sym =>
      fetch(`${API}/api/ticker/${sym}`, { signal: AbortSignal.timeout(4000) })
        .then(r => r.json())
        .then(d => ({ sym, ...d }))
        .catch(() => null)
    );
    
    const results = await Promise.all(promises);
    const ticker = document.getElementById('marketTicker');
    if (!ticker) return;
    
    let html = '';
    results.forEach(r => {
      if (!r || r.error) return;
      const change = r.change || 0;
      const dir = change >= 0 ? 'up' : 'down';
      const arrow = change >= 0 ? '▲' : '▼';
      const sym = r.sym.replace('USDT', '');
      html += `<div class="ticker-item">
        <span class="ticker-sym">${sym}</span>
        <span class="ticker-price">$${formatPrice(r.price)}</span>
        <span class="ticker-change ${dir}">${arrow}${Math.abs(change).toFixed(2)}%</span>
      </div>`;
    });
    
    if (html) ticker.innerHTML = html;
    setConnectionStatus(true);
  } catch (e) {
    setConnectionStatus(false);
  }
}

function startTickerLoop() {
  updateTicker();
  if (tickerTimer) clearInterval(tickerTimer);
  tickerTimer = setInterval(updateTicker, 15000);
}

// ── Auto Update ───────────────────────────────────────────────────

function startAutoUpdate() {
  if (autoUpdateTimer) clearInterval(autoUpdateTimer);
  if (updateIntervalSec <= 0) return;
  
  autoUpdateTimer = setInterval(() => {
    const sym = document.getElementById('dashSymbol')?.value;
    const tf = document.getElementById('dashTimeframe')?.value;
    if (sym && tf && !isAnalyzing) doAnalyze(sym, tf, true);
  }, updateIntervalSec * 1000);
}

function changeUpdateInterval() {
  const val = parseInt(document.getElementById('updateInterval')?.value || '5');
  updateIntervalSec = val;
  startAutoUpdate();
  showToast(`Atualização a cada ${val > 0 ? val + 's' : 'manual'}`, 'info');
}

// ── Analysis ──────────────────────────────────────────────────────

function quickAnalyze() {
  const sym = document.getElementById('dashSymbol')?.value;
  const tf = document.getElementById('dashTimeframe')?.value;
  if (sym && tf) doAnalyze(sym, tf);
}

function refreshDashboard() {
  quickAnalyze();
  updateTicker();
}

async function doAnalyze(symbol, timeframe, silent = false) {
  if (isAnalyzing) return;
  isAnalyzing = true;
  
  currentSymbol = symbol;
  currentTimeframe = timeframe;
  
  if (!silent) {
    document.getElementById('chartLoading').style.display = 'flex';
    document.getElementById('chartEmpty').style.display = 'none';
    document.getElementById('signalBanner').style.display = 'none';
    document.getElementById('indicatorsGrid').style.display = 'none';
    document.getElementById('signalsSection').style.display = 'none';
  }
  
  try {
    const res = await fetch(`${API}/api/analyze?symbol=${symbol}&interval=${timeframe}`, {
      signal: AbortSignal.timeout(15000)
    });
    
    if (!res.ok) {
      const err = await res.json();
      showToast(err.error || 'Erro na análise', 'error');
      isAnalyzing = false;
      return;
    }
    
    const data = await res.json();
    renderAnalysis(data);
    setConnectionStatus(true);
    
    // Handle triggered alerts
    if (data.triggered_alerts && data.triggered_alerts.length > 0) {
      data.triggered_alerts.forEach(alert => showAlertNotification(alert));
    }
    
  } catch (e) {
    if (!silent) showToast('Erro de conexão com o servidor', 'error');
    setConnectionStatus(false);
  }
  
  isAnalyzing = false;
}

function renderAnalysis(data) {
  // Chart
  document.getElementById('chartLoading').style.display = 'none';
  document.getElementById('chartEmpty').style.display = 'none';
  document.getElementById('chartTitle').textContent = `${data.symbol} · ${data.interval} · ${data.source || 'binance'}`;
  
  if (data.candles && data.candles.length > 0) {
    if (currentChartType === 'candlestick') buildPriceChart(data.candles, data);
    else buildLineChart(data.candles, data);
    buildVolumeChart(data.candles);
  }
  
  if (data.rsi_series) buildRsiChart(data.rsi_series);
  if (data.macd_series) buildMacdChart(data.macd_series, data.macd_signal_series, data.macd_hist_series);
  
  // Signal Banner
  const banner = document.getElementById('signalBanner');
  banner.style.display = 'flex';
  banner.className = 'signal-banner signal-' + (data.signal_color || 'neutral');
  
  const badge = document.getElementById('signalBadge');
  badge.textContent = data.signal || '—';
  badge.className = 'signal-badge ' + (data.signal_color || 'neutral');
  
  document.getElementById('signalSymbol').textContent = data.symbol;
  document.getElementById('signalStrength').textContent = (data.strength || 0).toFixed(1) + '%';
  document.getElementById('signalTrend').textContent = data.trend || '—';
  document.getElementById('signalRisk').textContent = data.risk || '—';
  
  document.getElementById('signalPrice').textContent = '$' + formatPrice(data.current_price);
  const chEl = document.getElementById('signalChange');
  const chg = data.price_change || 0;
  chEl.textContent = (chg >= 0 ? '+' : '') + chg.toFixed(2) + '%';
  chEl.className = 'price-change ' + (chg >= 0 ? 'up' : 'down');
  
  // Indicators Grid
  document.getElementById('indicatorsGrid').style.display = 'grid';
  
  // RSI with progress bar
  const rsiVal = data.rsi || 0;
  const rsiEl = document.getElementById('indRsi');
  rsiEl.textContent = rsiVal.toFixed(1);
  rsiEl.className = 'ind-value rsi-value ' + (rsiVal > 70 ? 'rsi-overbought' : rsiVal < 30 ? 'rsi-oversold' : 'rsi-neutral');
  const rsiFill = document.getElementById('indRsiFill');
  if (rsiFill) {
    rsiFill.style.width = rsiVal + '%';
    rsiFill.style.background = rsiVal > 70 ? 'var(--sell)' : rsiVal < 30 ? 'var(--buy)' : 'var(--accent)';
  }
  const rsiSt = document.getElementById('indRsiStatus');
  if (rsiVal > 70) { rsiSt.textContent = '⚠ Sobrecomprado'; rsiSt.className = 'ind-status down'; }
  else if (rsiVal < 30) { rsiSt.textContent = '⚠ Sobrevendido'; rsiSt.className = 'ind-status up'; }
  else { rsiSt.textContent = 'Neutro (' + rsiVal.toFixed(0) + ')'; rsiSt.className = 'ind-status neutral'; }
  
  // MACD
  document.getElementById('indMacd').textContent = (data.macd || 0).toFixed(4);
  const macdDir = (data.macd || 0) > (data.macd_signal || 0);
  const macdSt = document.getElementById('indMacdStatus');
  macdSt.textContent = macdDir ? 'Bullish' : 'Bearish';
  macdSt.className = 'ind-status ' + (macdDir ? 'up' : 'down');
  
  // EMA - display on two rows for space
  const emaEl = document.getElementById('indEma');
  emaEl.innerHTML = '<span style="font-size:12px;opacity:.7">EMA9 </span>' + formatPrice(data.ema9)
    + '<br><span style="font-size:12px;opacity:.7">EMA21 </span>' + formatPrice(data.ema21);
  const emaAbove = (data.ema9 || 0) > (data.ema21 || 0);
  const emaSt = document.getElementById('indEmaStatus');
  emaSt.textContent = emaAbove ? 'EMA9 > EMA21 ▲' : 'EMA9 < EMA21 ▼';
  emaSt.className = 'ind-status ' + (emaAbove ? 'up' : 'down');
  
  // BB - show concise range
  const bbEl = document.getElementById('indBB');
  bbEl.innerHTML = '<span style="font-size:11px;opacity:.7">Sup </span>' + formatPrice(data.bb_upper)
    + '<br><span style="font-size:11px;opacity:.7">Inf </span>' + formatPrice(data.bb_lower);
  const price = data.current_price || 0;
  const bbSt = document.getElementById('indBBStatus');
  if (price > (data.bb_upper || Infinity)) { bbSt.textContent = 'Acima da banda ▲'; bbSt.className = 'ind-status down'; }
  else if (price < (data.bb_lower || 0)) { bbSt.textContent = 'Abaixo da banda ▼'; bbSt.className = 'ind-status up'; }
  else { bbSt.textContent = 'Largura: ' + (data.bb_width || 0).toFixed(1) + '%'; bbSt.className = 'ind-status neutral'; }
  
  // Volume
  document.getElementById('indVolume').textContent = formatVolume(data.volume);
  const volRatio = data.volume_ratio || 1;
  const volSt = document.getElementById('indVolStatus');
  volSt.textContent = `${volRatio.toFixed(1)}x média`;
  volSt.className = 'ind-status ' + (volRatio > 1.5 ? 'up' : 'neutral');
  
  // Stochastic
  document.getElementById('indStoch').textContent = `${(data.stoch_k || 0).toFixed(1)} / ${(data.stoch_d || 0).toFixed(1)}`;
  const stochSt = document.getElementById('indStochStatus');
  const sk = data.stoch_k || 50;
  stochSt.textContent = sk > 80 ? 'Sobrecomprado' : sk < 20 ? 'Sobrevendido' : 'Neutro';
  stochSt.className = 'ind-status ' + (sk > 80 ? 'down' : sk < 20 ? 'up' : 'neutral');
  
  // Support / Resistance
  const sup = data.support && data.support[0] ? '$' + formatPrice(data.support[0]) : '—';
  const res = data.resistance && data.resistance[0] ? '$' + formatPrice(data.resistance[0]) : '—';
  document.getElementById('indSupport').textContent = sup;
  document.getElementById('indResist').textContent = res;
  
  // Signals List
  if (data.signals && data.signals.length > 0) {
    document.getElementById('signalsSection').style.display = 'block';
    const list = document.getElementById('signalsList');
    list.innerHTML = data.signals.map(s =>
      `<div class="signal-pill ${s.type}">${s.label}</div>`
    ).join('');
  }
}

// ── Deep Analysis ─────────────────────────────────────────────────

async function deepAnalyze() {
  const sym = document.getElementById('dashSymbol')?.value || currentSymbol;
  await runDeepAnalysisFor(sym);
}

async function runDeepAnalysis() {
  const sym = document.getElementById('analyzerSymbol')?.value || currentSymbol;
  await runDeepAnalysisFor(sym);
}

async function runDeepAnalysisFor(symbol) {
  const modal = document.getElementById('deepModal');
  const content = document.getElementById('deepModalContent');
  
  modal.classList.add('open');
  content.innerHTML = '<div class="loading-spinner" style="margin:40px auto;display:block"></div><p style="text-align:center;margin-top:16px;color:var(--text3)">Analisando múltiplos timeframes...</p>';
  
  try {
    const res = await fetch(`${API}/api/deep-analyze?symbol=${symbol}`, {
      signal: AbortSignal.timeout(30000)
    });
    const data = await res.json();
    
    if (data.error) {
      content.innerHTML = `<p style="color:var(--sell)">${data.error}</p>`;
      return;
    }
    
    const consensusCls = data.consensus === 'COMPRA' ? 'buy' : data.consensus === 'VENDA' ? 'sell' : 'neutral';
    
    content.innerHTML = `
      <div class="deep-grid">
        <div class="deep-stat">
          <div class="deep-stat-label">Consenso</div>
          <div class="deep-stat-value ${consensusCls}" style="color:var(--${consensusCls})">${data.consensus}</div>
        </div>
        <div class="deep-stat">
          <div class="deep-stat-label">Força</div>
          <div class="deep-stat-value">${data.consensus_strength?.toFixed(1)}%</div>
        </div>
        <div class="deep-stat">
          <div class="deep-stat-label">Volatilidade</div>
          <div class="deep-stat-value">${data.volatility?.toFixed(2)}%</div>
        </div>
        <div class="deep-stat">
          <div class="deep-stat-label">Força Mercado</div>
          <div class="deep-stat-value">${data.market_strength?.toFixed(1)}%</div>
        </div>
      </div>

      <h4 style="font-size:13px;font-weight:700;color:var(--text);margin-bottom:10px">Sinais por Timeframe</h4>
      <div class="deep-tf-grid">
        ${(data.timeframe_signals || []).map(s => {
          const cls = s.signal === 'COMPRA' ? 'buy' : s.signal === 'VENDA' ? 'sell' : 'neutral';
          return `<div class="tf-card">
            <div class="tf-label">${s.timeframe}</div>
            <div class="tf-signal ${cls}">${s.signal}</div>
            <div class="tf-strength">RSI: ${s.rsi?.toFixed(1)}</div>
            <div class="tf-strength">${s.strength?.toFixed(1)}%</div>
          </div>`;
        }).join('')}
      </div>

      <h4 style="font-size:13px;font-weight:700;color:var(--text);margin:16px 0 10px">Tendências</h4>
      <div class="deep-grid">
        <div class="deep-stat">
          <div class="deep-stat-label">Curto Prazo (1h)</div>
          <div class="deep-stat-value" style="font-size:14px">${data.trend_short}</div>
        </div>
        <div class="deep-stat">
          <div class="deep-stat-label">Médio Prazo (4h)</div>
          <div class="deep-stat-value" style="font-size:14px">${data.trend_medium}</div>
        </div>
        <div class="deep-stat">
          <div class="deep-stat-label">Suporte</div>
          <div class="deep-stat-value" style="font-size:13px;color:var(--buy)">$${data.support?.[0] ? formatPrice(data.support[0]) : '—'}</div>
        </div>
        <div class="deep-stat">
          <div class="deep-stat-label">Resistência</div>
          <div class="deep-stat-value" style="font-size:13px;color:var(--sell)">$${data.resistance?.[0] ? formatPrice(data.resistance[0]) : '—'}</div>
        </div>
      </div>

      <h4 style="font-size:13px;font-weight:700;color:var(--text);margin:16px 0 10px">Probabilidades</h4>
      <div class="prob-bars">
        <div class="prob-row">
          <div class="prob-label" style="color:var(--buy)">Alta</div>
          <div class="prob-bar-wrap"><div class="prob-bar up" style="width:${data.prob_up}%"></div></div>
          <div class="prob-val" style="color:var(--buy)">${data.prob_up?.toFixed(1)}%</div>
        </div>
        <div class="prob-row">
          <div class="prob-label" style="color:var(--sell)">Baixa</div>
          <div class="prob-bar-wrap"><div class="prob-bar down" style="width:${data.prob_down}%"></div></div>
          <div class="prob-val" style="color:var(--sell)">${data.prob_down?.toFixed(1)}%</div>
        </div>
      </div>
    `;
    
  } catch (e) {
    content.innerHTML = '<p style="color:var(--sell)">Erro na análise profunda. Verifique a conexão.</p>';
  }
}

function closeDeepModal(event) {
  if (!event || event.target.id === 'deepModal' || event.target.classList.contains('modal-close')) {
    document.getElementById('deepModal')?.classList.remove('open');
  }
}

// ── Analyzer View ─────────────────────────────────────────────────

async function runAnalysis() {
  const sym = document.getElementById('analyzerSymbol')?.value?.toUpperCase() || 'BTCUSDT';
  const tf = document.getElementById('analyzerTf')?.value || '1h';
  
  // Switch to dashboard with this symbol
  const dashSym = document.getElementById('dashSymbol');
  const dashTf = document.getElementById('dashTimeframe');
  if (dashSym) dashSym.value = sym;
  if (dashTf) dashTf.value = tf;
  
  showView('dashboard', document.querySelector('.nav-item[data-view="dashboard"]'));
  await doAnalyze(sym, tf);
  
  // Also show in analyzer result
  const resultEl = document.getElementById('analyzerResult');
  if (resultEl && lastIndicators) renderAnalyzerResult(lastIndicators);
}

function renderAnalyzerResult(data) {
  const el = document.getElementById('analyzerResult');
  if (!el || !data) return;
  
  const sigCls = data.signal_color || 'neutral';
  el.innerHTML = `
    <div class="analysis-result-content">
      <div class="result-header">
        <div>
          <div class="result-signal-badge ${sigCls}">${data.signal}</div>
        </div>
        <div style="text-align:right">
          <div style="font-size:20px;font-family:var(--font-mono);font-weight:700">$${formatPrice(data.current_price)}</div>
          <div style="font-size:12px;color:var(--text3);margin-top:4px">${data.symbol} · ${data.interval}</div>
        </div>
      </div>
      
      <div class="strength-meter">
        <div class="strength-label">
          <span>Força do Sinal</span>
          <span>${(data.strength || 0).toFixed(1)}%</span>
        </div>
        <div class="strength-bar-wrap">
          <div class="strength-bar" style="width:${data.strength || 0}%"></div>
        </div>
      </div>
      
      <div class="result-stats">
        <div class="result-stat">
          <div class="result-stat-label">Tendência</div>
          <div class="result-stat-value">${data.trend}</div>
        </div>
        <div class="result-stat">
          <div class="result-stat-label">Risco</div>
          <div class="result-stat-value">${data.risk}</div>
        </div>
        <div class="result-stat">
          <div class="result-stat-label">RSI</div>
          <div class="result-stat-value">${(data.rsi || 0).toFixed(1)}</div>
        </div>
        <div class="result-stat">
          <div class="result-stat-label">Volatilidade</div>
          <div class="result-stat-value">${(data.volatility_pct || 0).toFixed(2)}%</div>
        </div>
      </div>
    </div>
  `;
}

// ── Favorites ─────────────────────────────────────────────────────

async function loadFavorites() {
  try {
    const res = await fetch(`${API}/api/favorites`);
    const favs = await res.json();
    renderFavorites(favs);
  } catch (e) {}
}

function renderFavorites(favs) {
  const el = document.getElementById('favoritesList');
  if (!el) return;
  
  if (!favs.length) {
    el.innerHTML = '<div style="color:var(--text4);font-size:13px">Nenhum favorito ainda</div>';
    return;
  }
  
  el.innerHTML = favs.map(sym => `
    <div class="fav-card" onclick="analyzeFav('${sym}')">
      <div>
        <div class="fav-sym">${sym.replace('USDT', '')}/USDT</div>
        <div class="fav-price" id="fav-price-${sym}">—</div>
      </div>
      <button class="fav-remove" onclick="removeFavorite(event,'${sym}')" title="Remover">✕</button>
    </div>
  `).join('');
  
  // Load prices for favorites
  loadFavPrices(favs);
}

async function loadFavPrices(favs) {
  try {
    const res = await fetch(`${API}/api/prices?symbols=${favs.join(',')}`);
    const prices = await res.json();
    Object.entries(prices).forEach(([sym, price]) => {
      const el = document.getElementById(`fav-price-${sym}`);
      if (el && price) el.textContent = '$' + formatPrice(price);
    });
  } catch (e) {}
}

function analyzeFav(symbol) {
  const dashSym = document.getElementById('dashSymbol');
  if (dashSym) dashSym.value = symbol;
  showView('dashboard', document.querySelector('.nav-item[data-view="dashboard"]'));
  doAnalyze(symbol, currentTimeframe);
}

async function addToFavorites() {
  const sym = document.getElementById('analyzerSymbol')?.value?.toUpperCase() || currentSymbol;
  try {
    const res = await fetch(`${API}/api/favorites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ symbol: sym })
    });
    const data = await res.json();
    if (data.success) {
      showToast(`${sym} adicionado aos favoritos`, 'success');
      loadFavorites();
    } else {
      showToast(`${sym} já é favorito`, 'info');
    }
  } catch (e) {
    showToast('Erro ao adicionar favorito', 'error');
  }
}

async function removeFavorite(event, symbol) {
  event.stopPropagation();
  try {
    await fetch(`${API}/api/favorites/${symbol}`, { method: 'DELETE' });
    loadFavorites();
    showToast(`${symbol} removido`, 'info');
  } catch (e) {}
}

// ── Alerts ────────────────────────────────────────────────────────

async function loadAlerts() {
  try {
    const res = await fetch(`${API}/api/alerts`);
    const alerts = await res.json();
    renderAlerts(alerts);
  } catch (e) {}
}

function renderAlerts(alerts) {
  const el = document.getElementById('alertsList');
  if (!el) return;
  
  if (!alerts.length) {
    el.innerHTML = '<div style="color:var(--text4);font-size:13px;padding:20px 0">Nenhum alerta configurado</div>';
    return;
  }
  
  el.innerHTML = alerts.map(a => `
    <div class="alert-item">
      <div class="alert-info">
        <div class="alert-sym">${a.symbol}</div>
        <div class="alert-desc">${a.alert_type.toUpperCase()} ${a.condition === 'above' ? '>' : '<'} ${a.value}</div>
      </div>
      <span class="alert-type-badge">${a.alert_type}</span>
      <button class="btn btn-danger btn-sm" onclick="deleteAlert(${a.id})">✕</button>
    </div>
  `).join('');
}

async function createAlert() {
  const symbol = document.getElementById('alertSymbol')?.value?.toUpperCase() || 'BTCUSDT';
  const alert_type = document.getElementById('alertType')?.value || 'rsi';
  const condition = document.getElementById('alertCondition')?.value || 'above';
  const value = parseFloat(document.getElementById('alertValue')?.value || '70');
  
  try {
    await fetch(`${API}/api/alerts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ symbol, alert_type, condition, value })
    });
    showToast('Alerta criado com sucesso', 'success');
    loadAlerts();
  } catch (e) {
    showToast('Erro ao criar alerta', 'error');
  }
}

async function deleteAlert(id) {
  try {
    await fetch(`${API}/api/alerts/${id}`, { method: 'DELETE' });
    loadAlerts();
    showToast('Alerta removido', 'info');
  } catch (e) {}
}

function setAlertPreset(type, condition, value) {
  if (document.getElementById('alertType')) document.getElementById('alertType').value = type;
  if (document.getElementById('alertCondition')) document.getElementById('alertCondition').value = condition;
  if (document.getElementById('alertValue')) document.getElementById('alertValue').value = value;
}

function showAlertNotification(alert) {
  const container = document.getElementById('alertNotifications');
  if (!container) return;
  
  const div = document.createElement('div');
  div.className = 'alert-notif';
  div.innerHTML = `
    <div style="font-weight:700;font-size:13px;margin-bottom:4px">⚠ Alerta Disparado</div>
    <div style="font-size:12px;color:var(--text3)">${alert.message}</div>
  `;
  container.appendChild(div);
  setTimeout(() => div.remove(), 8000);
}

// ── History ───────────────────────────────────────────────────────

async function loadHistory() {
  try {
    const res = await fetch(`${API}/api/history?limit=50`);
    const history = await res.json();
    renderHistory(history);
  } catch (e) {}
}

function renderHistory(items) {
  const tbody = document.getElementById('historyBody');
  if (!tbody) return;
  
  if (!items.length) {
    tbody.innerHTML = '<tr><td colspan="8" class="td-empty">Nenhuma análise realizada ainda</td></tr>';
    return;
  }
  
  tbody.innerHTML = items.map(h => {
    const sigCls = h.signal === 'COMPRA' ? 'buy' : h.signal === 'VENDA' ? 'sell' : 'neutral';
    const riskCls = h.risk === 'ALTO' ? 'high' : h.risk === 'MÉDIO' ? 'medium' : 'low';
    const date = h.created_at ? new Date(h.created_at).toLocaleString('pt-BR') : '—';
    return `<tr>
      <td>${h.symbol}</td>
      <td>${h.timeframe}</td>
      <td><span class="tag tag-${sigCls}">${h.signal || '—'}</span></td>
      <td>${h.strength ? h.strength.toFixed(1) + '%' : '—'}</td>
      <td>${h.trend || '—'}</td>
      <td>${h.rsi ? h.rsi.toFixed(1) : '—'}</td>
      <td><span class="tag tag-${riskCls}">${h.risk || '—'}</span></td>
      <td>${date}</td>
    </tr>`;
  }).join('');
}

// ── Toast ─────────────────────────────────────────────────────────

function showToast(message, type = '') {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(30px)';
    toast.style.transition = '0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// ── Server address in settings ────────────────────────────────────

const addrEl = document.getElementById('serverAddr');
if (addrEl) addrEl.textContent = window.location.href.replace(/\/$/, '');


/* ═══════════════════════════════════════════════════════════════
   PWA INTEGRATION
═══════════════════════════════════════════════════════════════ */

// ── Splash Screen ─────────────────────────────────────────────

function hideSplash() {
  const splash = document.getElementById('pwaSplash');
  if (!splash) return;
  setTimeout(() => {
    splash.classList.add('hidden');
    setTimeout(() => splash.remove(), 500);
  }, 1200); // Show for 1.2s minimum
}

// ── Bottom Nav Sync ───────────────────────────────────────────

function syncBottomNav(activeBtn) {
  document.querySelectorAll('.pwa-bottom-nav-item').forEach(b => b.classList.remove('active'));
  if (activeBtn) activeBtn.classList.add('active');
}

// Keep sidebar nav and bottom nav in sync
const _origShowView = window.showView;
window.showView = function(viewId, btn) {
  _origShowView(viewId, btn);
  // Sync bottom nav
  const bottomBtn = document.querySelector(`.pwa-bottom-nav-item[data-view="${viewId}"]`);
  syncBottomNav(bottomBtn);
};

// ── Handle URL params from PWA shortcuts ──────────────────────

function applyUrlParams() {
  const params = new URLSearchParams(window.location.search);
  const sym = params.get('symbol');
  const tf  = params.get('tf');
  if (sym) {
    const el = document.getElementById('dashSymbol');
    if (el) el.value = sym.toUpperCase();
  }
  if (tf) {
    const el = document.getElementById('dashTimeframe');
    if (el) el.value = tf;
  }
  if (sym || tf) {
    const s = document.getElementById('dashSymbol')?.value || 'BTCUSDT';
    const t = document.getElementById('dashTimeframe')?.value || '1h';
    setTimeout(() => doAnalyze(s, t), 800);
  }
}

// ── Extend DOMContentLoaded ───────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  hideSplash();
  applyUrlParams();
});
