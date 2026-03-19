/* ═══════════════════════════════════════════════════════════════
   CRYPTO ANALYZER PRO — Charts Module
   Candlestick, RSI, MACD, Volume charts using Chart.js
═══════════════════════════════════════════════════════════════ */

let priceChart = null;
let volumeChart = null;
let rsiChart = null;
let macdChart = null;

let currentChartType = 'candlestick';
let lastCandles = null;
let lastIndicators = null;

// ── Color helpers ────────────────────────────────────────────────

function getCSSVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function getColors() {
  return {
    bg: getCSSVar('--surface'),
    text: getCSSVar('--text'),
    text3: getCSSVar('--text3'),
    border: getCSSVar('--border'),
    accent: getCSSVar('--accent'),
    buy: getCSSVar('--buy'),
    sell: getCSSVar('--sell'),
    neutral: getCSSVar('--neutral'),
  };
}

// ── Chart.js defaults ────────────────────────────────────────────

Chart.defaults.animation.duration = 400;
Chart.defaults.responsive = true;
Chart.defaults.maintainAspectRatio = false;

// ── Custom Candlestick Plugin ────────────────────────────────────

const candlestickPlugin = {
  id: 'candlestick',
  beforeDatasetsDraw(chart) {
    if (chart.config._type !== 'candlestick') return;
    
    const ctx = chart.ctx;
    const xScale = chart.scales.x;
    const yScale = chart.scales.y;
    const data = chart.config._candleData;
    const colors = getColors();
    
    if (!data || !data.length) return;
    
    const barWidth = Math.max(2, (xScale.width / data.length) * 0.7);
    
    ctx.save();
    data.forEach((candle, i) => {
      const x = xScale.getPixelForValue(i);
      const openY = yScale.getPixelForValue(candle.open);
      const closeY = yScale.getPixelForValue(candle.close);
      const highY = yScale.getPixelForValue(candle.high);
      const lowY = yScale.getPixelForValue(candle.low);
      const isBull = candle.close >= candle.open;
      const color = isBull ? colors.buy : colors.sell;
      
      // Wick
      ctx.beginPath();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.moveTo(x, highY);
      ctx.lineTo(x, lowY);
      ctx.stroke();
      
      // Body
      const bodyTop = Math.min(openY, closeY);
      const bodyH = Math.max(1, Math.abs(openY - closeY));
      ctx.fillStyle = color;
      ctx.fillRect(x - barWidth / 2, bodyTop, barWidth, bodyH);
    });
    ctx.restore();
  }
};

Chart.register(candlestickPlugin);

// ── Build Candlestick Chart ──────────────────────────────────────

function buildPriceChart(candles, indicators) {
  lastCandles = candles;
  lastIndicators = indicators;
  
  const ctx = document.getElementById('priceChart');
  if (!ctx) return;
  
  if (priceChart) { priceChart.destroy(); priceChart = null; }
  
  const colors = getColors();
  const labels = candles.map((c, i) => {
    const d = new Date(c.time * 1000);
    return d.toLocaleDateString('pt-BR', { month: '2-digit', day: '2-digit' }) +
           ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  });
  
  const closePrices = candles.map(c => c.close);
  
  const datasets = [
    // Invisible line for scale reference
    {
      label: 'Preço',
      data: closePrices,
      borderColor: 'transparent',
      backgroundColor: 'transparent',
      pointRadius: 0,
      order: 10,
    }
  ];
  
  // EMA overlays
  if (indicators && indicators.ema9_series) {
    datasets.push({
      label: 'EMA 9',
      data: [...new Array(Math.max(0, closePrices.length - indicators.ema9_series.length)), ...indicators.ema9_series],
      borderColor: '#f59e0b',
      backgroundColor: 'transparent',
      borderWidth: 1.5,
      pointRadius: 0,
      tension: 0.2,
      order: 2,
    });
  }
  
  if (indicators && indicators.ema21_series) {
    datasets.push({
      label: 'EMA 21',
      data: [...new Array(Math.max(0, closePrices.length - indicators.ema21_series.length)), ...indicators.ema21_series],
      borderColor: '#a78bfa',
      backgroundColor: 'transparent',
      borderWidth: 1.5,
      pointRadius: 0,
      tension: 0.2,
      order: 2,
    });
  }
  
  if (indicators && indicators.bb_upper_series) {
    const pad = Math.max(0, closePrices.length - indicators.bb_upper_series.length);
    const upperData = [...new Array(pad), ...indicators.bb_upper_series];
    const lowerData = [...new Array(pad), ...indicators.bb_lower_series];
    
    datasets.push({
      label: 'BB Superior',
      data: upperData,
      borderColor: 'rgba(0,102,255,0.4)',
      backgroundColor: 'transparent',
      borderWidth: 1,
      borderDash: [4, 4],
      pointRadius: 0,
      order: 3,
    });
    datasets.push({
      label: 'BB Inferior',
      data: lowerData,
      borderColor: 'rgba(0,102,255,0.4)',
      backgroundColor: 'rgba(0,102,255,0.05)',
      fill: '-1',
      borderWidth: 1,
      borderDash: [4, 4],
      pointRadius: 0,
      order: 3,
    });
  }
  
  const minPrice = Math.min(...candles.map(c => c.low));
  const maxPrice = Math.max(...candles.map(c => c.high));
  const padding = (maxPrice - minPrice) * 0.05;
  
  const config = {
    type: 'line',
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          display: true,
          position: 'top',
          labels: {
            color: colors.text3,
            font: { size: 11, family: 'JetBrains Mono' },
            boxWidth: 12,
            padding: 12,
            filter: (item) => item.text !== 'Preço',
          }
        },
        tooltip: {
          backgroundColor: colors.bg,
          titleColor: colors.text,
          bodyColor: colors.text3,
          borderColor: colors.border,
          borderWidth: 1,
          titleFont: { family: 'JetBrains Mono', size: 11 },
          bodyFont: { family: 'JetBrains Mono', size: 11 },
          callbacks: {
            label: (ctx) => {
              if (ctx.datasetIndex === 0) return null;
              return `${ctx.dataset.label}: ${formatPrice(ctx.raw)}`;
            }
          }
        }
      },
      scales: {
        x: {
          grid: { color: colors.border, lineWidth: 0.5 },
          ticks: { color: colors.text3, font: { size: 9, family: 'JetBrains Mono' }, maxTicksLimit: 8, maxRotation: 0 },
          border: { color: colors.border },
        },
        y: {
          position: 'right',
          grid: { color: colors.border, lineWidth: 0.5 },
          ticks: { color: colors.text3, font: { size: 9, family: 'JetBrains Mono' }, callback: (v) => formatPrice(v) },
          border: { color: colors.border },
          min: minPrice - padding,
          max: maxPrice + padding,
        }
      }
    },
    plugins: [candlestickPlugin],
  };
  
  if (currentChartType === 'candlestick') {
    config.config = { _type: 'candlestick', _candleData: candles };
    config._type = 'candlestick';
    config._candleData = candles;
  }
  
  priceChart = new Chart(ctx, config);
  priceChart.config._type = currentChartType === 'candlestick' ? 'candlestick' : 'line';
  priceChart.config._candleData = candles;
  
  // Update legend
  updateChartLegend(indicators);
}

function buildLineChart(candles, indicators) {
  const ctx = document.getElementById('priceChart');
  if (!ctx) return;
  
  if (priceChart) { priceChart.destroy(); priceChart = null; }
  
  const colors = getColors();
  const labels = candles.map(c => {
    const d = new Date(c.time * 1000);
    return d.toLocaleDateString('pt-BR', { month: '2-digit', day: '2-digit' }) +
           ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  });
  const closePrices = candles.map(c => c.close);
  
  const gradient = ctx.getContext('2d').createLinearGradient(0, 0, 0, 300);
  gradient.addColorStop(0, 'rgba(0,102,255,0.15)');
  gradient.addColorStop(1, 'rgba(0,102,255,0.00)');
  
  const datasets = [{
    label: 'Preço',
    data: closePrices,
    borderColor: colors.accent,
    backgroundColor: gradient,
    fill: true,
    borderWidth: 2,
    pointRadius: 0,
    tension: 0.3,
  }];
  
  if (indicators && indicators.ema9_series) {
    const pad = Math.max(0, closePrices.length - indicators.ema9_series.length);
    datasets.push({
      label: 'EMA 9',
      data: [...new Array(pad), ...indicators.ema9_series],
      borderColor: '#f59e0b',
      backgroundColor: 'transparent',
      borderWidth: 1.5,
      pointRadius: 0,
      tension: 0.2,
    });
  }
  
  priceChart = new Chart(ctx, {
    type: 'line',
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          display: true,
          labels: { color: colors.text3, font: { size: 11, family: 'JetBrains Mono' }, boxWidth: 12 }
        },
        tooltip: {
          backgroundColor: colors.bg,
          titleColor: colors.text,
          bodyColor: colors.text3,
          borderColor: colors.border,
          borderWidth: 1,
          titleFont: { family: 'JetBrains Mono', size: 11 },
          bodyFont: { family: 'JetBrains Mono', size: 11 },
          callbacks: { label: (ctx) => `${ctx.dataset.label}: ${formatPrice(ctx.raw)}` }
        }
      },
      scales: {
        x: {
          grid: { color: colors.border, lineWidth: 0.5 },
          ticks: { color: colors.text3, font: { size: 9, family: 'JetBrains Mono' }, maxTicksLimit: 8, maxRotation: 0 },
        },
        y: {
          position: 'right',
          grid: { color: colors.border, lineWidth: 0.5 },
          ticks: { color: colors.text3, font: { size: 9, family: 'JetBrains Mono' }, callback: (v) => formatPrice(v) },
        }
      }
    }
  });
}

// ── Volume Chart ─────────────────────────────────────────────────

function buildVolumeChart(candles) {
  const ctx = document.getElementById('volumeChart');
  if (!ctx) return;
  
  if (volumeChart) { volumeChart.destroy(); volumeChart = null; }
  
  const colors = getColors();
  const labels = candles.map(c => '');
  const volumes = candles.map(c => c.volume);
  const volColors = candles.map(c => c.close >= c.open ? 'rgba(0,168,84,0.6)' : 'rgba(224,60,60,0.6)');
  
  volumeChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Volume',
        data: volumes,
        backgroundColor: volColors,
        borderWidth: 0,
        borderRadius: 1,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: { enabled: false } },
      scales: {
        x: { display: false },
        y: {
          position: 'right',
          grid: { display: false },
          ticks: { color: colors.text4, font: { size: 8, family: 'JetBrains Mono' }, maxTicksLimit: 3, callback: v => formatVolume(v) },
          border: { display: false },
        }
      }
    }
  });
}

// ── RSI Chart ────────────────────────────────────────────────────

function buildRsiChart(rsiSeries) {
  const ctx = document.getElementById('rsiChart');
  if (!ctx) return;
  
  if (rsiChart) { rsiChart.destroy(); rsiChart = null; }
  
  const colors = getColors();
  const data = rsiSeries.filter(v => v !== null);
  const labels = data.map((_, i) => i);
  
  rsiChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          data: data,
          borderColor: '#a78bfa',
          borderWidth: 1.5,
          backgroundColor: 'rgba(167,139,250,0.08)',
          fill: true,
          pointRadius: 0,
          tension: 0.3,
        },
        { data: labels.map(() => 70), borderColor: 'rgba(224,60,60,0.4)', borderWidth: 1, borderDash: [3,3], pointRadius: 0, fill: false },
        { data: labels.map(() => 30), borderColor: 'rgba(0,168,84,0.4)', borderWidth: 1, borderDash: [3,3], pointRadius: 0, fill: false },
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: { legend: { display: false }, tooltip: { enabled: false } },
      scales: {
        x: { display: false },
        y: {
          min: 0, max: 100,
          grid: { display: false },
          ticks: { display: false },
          border: { display: false },
        }
      }
    }
  });
}

// ── MACD Chart ───────────────────────────────────────────────────

function buildMacdChart(macdSeries, signalSeries, histSeries) {
  const ctx = document.getElementById('macdChart');
  if (!ctx) return;
  
  if (macdChart) { macdChart.destroy(); macdChart = null; }
  
  const colors = getColors();
  const labels = macdSeries.map((_, i) => i);
  const histColors = histSeries.map(v => v >= 0 ? 'rgba(0,168,84,0.6)' : 'rgba(224,60,60,0.6)');
  
  macdChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          type: 'line',
          label: 'MACD',
          data: macdSeries,
          borderColor: '#0066ff',
          borderWidth: 1.5,
          pointRadius: 0,
          tension: 0.2,
          order: 1,
        },
        {
          type: 'line',
          label: 'Signal',
          data: signalSeries,
          borderColor: '#f59e0b',
          borderWidth: 1.5,
          pointRadius: 0,
          tension: 0.2,
          order: 1,
        },
        {
          type: 'bar',
          label: 'Histograma',
          data: histSeries,
          backgroundColor: histColors,
          borderWidth: 0,
          order: 2,
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: { legend: { display: false }, tooltip: { enabled: false } },
      scales: {
        x: { display: false },
        y: { grid: { display: false }, ticks: { display: false }, border: { display: false } }
      }
    }
  });
}

// ── Chart helpers ────────────────────────────────────────────────

function setChartType(type, btn) {
  currentChartType = type;
  document.querySelectorAll('.chart-type-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  
  if (!lastCandles) return;
  if (type === 'candlestick') {
    buildPriceChart(lastCandles, lastIndicators);
  } else {
    buildLineChart(lastCandles, lastIndicators);
  }
  if (lastCandles) buildVolumeChart(lastCandles);
}

function updateChartLegend(indicators) {
  const el = document.getElementById('chartLegend');
  if (!el || !indicators) return;
  el.innerHTML = `
    <div class="legend-item"><div class="legend-dot" style="background:#f59e0b"></div>EMA9</div>
    <div class="legend-item"><div class="legend-dot" style="background:#a78bfa"></div>EMA21</div>
    <div class="legend-item"><div class="legend-dot" style="background:rgba(0,102,255,0.5)"></div>BB</div>
  `;
}

function destroyAllCharts() {
  [priceChart, volumeChart, rsiChart, macdChart].forEach(c => { if (c) c.destroy(); });
  priceChart = volumeChart = rsiChart = macdChart = null;
}

// ── Format helpers ───────────────────────────────────────────────

function formatPrice(price) {
  if (!price && price !== 0) return '—';
  if (price >= 1000) return price.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (price >= 1) return price.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  return price.toLocaleString('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 8 });
}

function formatVolume(vol) {
  if (!vol) return '0';
  if (vol >= 1e9) return (vol / 1e9).toFixed(1) + 'B';
  if (vol >= 1e6) return (vol / 1e6).toFixed(1) + 'M';
  if (vol >= 1e3) return (vol / 1e3).toFixed(1) + 'K';
  return vol.toFixed(0);
}

// ── Rebuild on theme change ──────────────────────────────────────

function rebuildChartsForTheme() {
  if (lastCandles) {
    setTimeout(() => {
      if (currentChartType === 'candlestick') buildPriceChart(lastCandles, lastIndicators);
      else buildLineChart(lastCandles, lastIndicators);
      buildVolumeChart(lastCandles);
      if (lastIndicators) {
        if (lastIndicators.rsi_series) buildRsiChart(lastIndicators.rsi_series);
        if (lastIndicators.macd_series) buildMacdChart(lastIndicators.macd_series, lastIndicators.macd_signal_series, lastIndicators.macd_hist_series);
      }
    }, 100);
  }
}
