"""
CRYPTO ANALYZER PRO - Technical Analysis Engine
Uses pandas-ta for indicator calculations
"""

import numpy as np
import pandas as pd

try:
    import pandas_ta as ta
    TA_AVAILABLE = True
except ImportError:
    TA_AVAILABLE = False
    print("  ⚠️  pandas-ta not available, using manual calculations")


def candles_to_df(candles):
    """Convert candle list to DataFrame"""
    df = pd.DataFrame(candles)
    df['time'] = pd.to_datetime(df['time'], unit='s')
    df.set_index('time', inplace=True)
    for col in ['open', 'high', 'low', 'close', 'volume']:
        df[col] = pd.to_numeric(df[col], errors='coerce')
    df.dropna(inplace=True)
    return df


# ── Manual indicator calculations (fallback) ────────────────────────────────

def calc_ema(series, period):
    return series.ewm(span=period, adjust=False).mean()


def calc_sma(series, period):
    return series.rolling(window=period).mean()


def calc_rsi(series, period=14):
    delta = series.diff()
    gain = delta.clip(lower=0)
    loss = -delta.clip(upper=0)
    avg_gain = gain.ewm(com=period - 1, adjust=False).mean()
    avg_loss = loss.ewm(com=period - 1, adjust=False).mean()
    rs = avg_gain / avg_loss.replace(0, np.nan)
    rsi = 100 - (100 / (1 + rs))
    return rsi


def calc_macd(series, fast=12, slow=26, signal=9):
    ema_fast = calc_ema(series, fast)
    ema_slow = calc_ema(series, slow)
    macd_line = ema_fast - ema_slow
    signal_line = calc_ema(macd_line, signal)
    histogram = macd_line - signal_line
    return macd_line, signal_line, histogram


def calc_bollinger_bands(series, period=20, std_dev=2):
    sma = calc_sma(series, period)
    std = series.rolling(window=period).std()
    upper = sma + std_dev * std
    lower = sma - std_dev * std
    return upper, sma, lower


def calc_atr(high, low, close, period=14):
    tr = pd.concat([
        high - low,
        (high - close.shift()).abs(),
        (low - close.shift()).abs()
    ], axis=1).max(axis=1)
    return tr.ewm(span=period, adjust=False).mean()


def find_support_resistance(df, lookback=50):
    """Simple support/resistance via pivot points"""
    recent = df.tail(lookback)
    highs = recent['high'].nlargest(3).values
    lows = recent['low'].nsmallest(3).values
    return {
        'resistance': [round(float(h), 4) for h in highs],
        'support': [round(float(l), 4) for l in lows]
    }


# ── Main analysis function ───────────────────────────────────────────────────

def calculate_indicators(candles):
    """
    Full technical analysis on candle data.
    Returns dict with all indicators and signals.
    """
    if not candles or len(candles) < 30:
        return {'error': 'Dados insuficientes para análise'}
    
    df = candles_to_df(candles)
    close = df['close']
    high = df['high']
    low = df['low']
    volume = df['volume']
    
    result = {}
    
    # ── Price info
    result['current_price'] = round(float(close.iloc[-1]), 6)
    result['price_change'] = round(float(close.pct_change(periods=1).iloc[-1] * 100), 2)
    
    # ── RSI
    rsi = calc_rsi(close, 14)
    result['rsi'] = round(float(rsi.iloc[-1]), 2)
    result['rsi_series'] = [round(float(v), 2) if not np.isnan(v) else None for v in rsi.tail(50)]
    
    # ── MACD
    macd_line, signal_line, histogram = calc_macd(close)
    result['macd'] = round(float(macd_line.iloc[-1]), 6)
    result['macd_signal'] = round(float(signal_line.iloc[-1]), 6)
    result['macd_hist'] = round(float(histogram.iloc[-1]), 6)
    result['macd_series'] = [round(float(v), 6) if not np.isnan(v) else None for v in macd_line.tail(50)]
    result['macd_signal_series'] = [round(float(v), 6) if not np.isnan(v) else None for v in signal_line.tail(50)]
    result['macd_hist_series'] = [round(float(v), 6) if not np.isnan(v) else None for v in histogram.tail(50)]
    
    # ── EMAs
    ema9 = calc_ema(close, 9)
    ema21 = calc_ema(close, 21)
    ema50 = calc_ema(close, 50)
    ema200 = calc_ema(close, 200)
    result['ema9'] = round(float(ema9.iloc[-1]), 6)
    result['ema21'] = round(float(ema21.iloc[-1]), 6)
    result['ema50'] = round(float(ema50.iloc[-1]), 6)
    result['ema200'] = round(float(ema200.iloc[-1]), 6) if len(close) >= 200 else None
    result['ema9_series'] = [round(float(v), 6) if not np.isnan(v) else None for v in ema9.tail(50)]
    result['ema21_series'] = [round(float(v), 6) if not np.isnan(v) else None for v in ema21.tail(50)]
    result['ema50_series'] = [round(float(v), 6) if not np.isnan(v) else None for v in ema50.tail(50)]
    
    # ── SMA
    sma20 = calc_sma(close, 20)
    sma50 = calc_sma(close, 50)
    result['sma20'] = round(float(sma20.iloc[-1]), 6)
    result['sma50'] = round(float(sma50.iloc[-1]), 6)
    
    # ── Bollinger Bands
    bb_upper, bb_mid, bb_lower = calc_bollinger_bands(close)
    result['bb_upper'] = round(float(bb_upper.iloc[-1]), 6)
    result['bb_mid'] = round(float(bb_mid.iloc[-1]), 6)
    result['bb_lower'] = round(float(bb_lower.iloc[-1]), 6)
    result['bb_width'] = round(float((bb_upper.iloc[-1] - bb_lower.iloc[-1]) / bb_mid.iloc[-1] * 100), 2)
    result['bb_upper_series'] = [round(float(v), 6) if not np.isnan(v) else None for v in bb_upper.tail(50)]
    result['bb_lower_series'] = [round(float(v), 6) if not np.isnan(v) else None for v in bb_lower.tail(50)]
    
    # ── Volume analysis
    vol_sma = calc_sma(volume, 20)
    result['volume'] = round(float(volume.iloc[-1]), 2)
    result['volume_sma'] = round(float(vol_sma.iloc[-1]), 2)
    result['volume_ratio'] = round(float(volume.iloc[-1] / vol_sma.iloc[-1]), 2) if vol_sma.iloc[-1] > 0 else 1.0
    result['volume_series'] = [round(float(v), 2) if not np.isnan(v) else 0 for v in volume.tail(50)]
    
    # ── ATR (volatility)
    atr = calc_atr(high, low, close)
    result['atr'] = round(float(atr.iloc[-1]), 6)
    result['volatility_pct'] = round(float(atr.iloc[-1] / close.iloc[-1] * 100), 2)
    
    # ── Support / Resistance
    sr = find_support_resistance(df)
    result['resistance'] = sr['resistance']
    result['support'] = sr['support']
    
    # ── Stochastic
    low_min = low.rolling(14).min()
    high_max = high.rolling(14).max()
    stoch_k = 100 * (close - low_min) / (high_max - low_min).replace(0, np.nan)
    stoch_d = stoch_k.rolling(3).mean()
    result['stoch_k'] = round(float(stoch_k.iloc[-1]), 2) if not np.isnan(stoch_k.iloc[-1]) else 50.0
    result['stoch_d'] = round(float(stoch_d.iloc[-1]), 2) if not np.isnan(stoch_d.iloc[-1]) else 50.0
    
    # ── Signal generation
    signal_data = generate_signal(result, close, ema9, ema21, ema50, macd_line, signal_line, rsi, bb_upper, bb_lower)
    result.update(signal_data)
    
    # ── Candle data for chart (last 100)
    result['candles'] = candles[-100:]
    result['timestamps'] = [c['time'] for c in candles[-100:]]
    
    return result


def generate_signal(ind, close, ema9, ema21, ema50, macd, macd_sig, rsi, bb_up, bb_low):
    """Generate trading signal based on multiple indicators"""
    score = 0
    max_score = 0
    signals = []
    
    current_price = float(close.iloc[-1])
    rsi_val = float(rsi.iloc[-1]) if not np.isnan(rsi.iloc[-1]) else 50
    
    # RSI signals
    max_score += 20
    if rsi_val < 30:
        score += 20
        signals.append(('RSI Sobrevendido', 'buy', rsi_val))
    elif rsi_val < 40:
        score += 10
        signals.append(('RSI Neutro-Bullish', 'neutral', rsi_val))
    elif rsi_val > 70:
        score -= 20
        signals.append(('RSI Sobrecomprado', 'sell', rsi_val))
    elif rsi_val > 60:
        score -= 10
        signals.append(('RSI Neutro-Bearish', 'neutral', rsi_val))
    else:
        signals.append(('RSI Neutro', 'neutral', rsi_val))
    
    # MACD signals
    max_score += 20
    macd_val = float(macd.iloc[-1])
    macd_sig_val = float(macd_sig.iloc[-1])
    macd_prev = float(macd.iloc[-2]) if len(macd) > 1 else macd_val
    macd_sig_prev = float(macd_sig.iloc[-2]) if len(macd_sig) > 1 else macd_sig_val
    
    if macd_val > macd_sig_val and macd_prev <= macd_sig_prev:
        score += 20
        signals.append(('MACD Cruzamento Alta', 'buy', macd_val))
    elif macd_val < macd_sig_val and macd_prev >= macd_sig_prev:
        score -= 20
        signals.append(('MACD Cruzamento Baixa', 'sell', macd_val))
    elif macd_val > macd_sig_val:
        score += 10
        signals.append(('MACD Bullish', 'buy', macd_val))
    else:
        score -= 10
        signals.append(('MACD Bearish', 'sell', macd_val))
    
    # EMA alignment
    max_score += 20
    ema9_v = float(ema9.iloc[-1])
    ema21_v = float(ema21.iloc[-1])
    ema50_v = float(ema50.iloc[-1])
    
    if current_price > ema9_v > ema21_v > ema50_v:
        score += 20
        signals.append(('EMA Alinhamento Alta', 'buy', ema9_v))
    elif current_price < ema9_v < ema21_v < ema50_v:
        score -= 20
        signals.append(('EMA Alinhamento Baixa', 'sell', ema9_v))
    elif current_price > ema21_v:
        score += 10
        signals.append(('Preço acima EMA21', 'buy', ema21_v))
    else:
        score -= 10
        signals.append(('Preço abaixo EMA21', 'sell', ema21_v))
    
    # Bollinger Bands
    max_score += 15
    bb_up_v = float(bb_up.iloc[-1])
    bb_low_v = float(bb_low.iloc[-1])
    bb_mid_v = ind['bb_mid']
    
    if current_price < bb_low_v:
        score += 15
        signals.append(('Preço abaixo BB Inferior', 'buy', current_price))
    elif current_price > bb_up_v:
        score -= 15
        signals.append(('Preço acima BB Superior', 'sell', current_price))
    elif current_price > bb_mid_v:
        score += 5
        signals.append(('Preço acima BB Médio', 'neutral', current_price))
    
    # Volume confirmation
    max_score += 10
    vol_ratio = ind.get('volume_ratio', 1.0)
    if vol_ratio > 1.5:
        if score > 0:
            score += 10
            signals.append(('Volume Alto (confirmação)', 'buy', vol_ratio))
        else:
            score -= 5
            signals.append(('Volume Alto (pressão)', 'sell', vol_ratio))
    
    # Price momentum (short-term)
    max_score += 15
    changes = close.pct_change(periods=5).iloc[-1] * 100
    if not np.isnan(changes):
        if changes > 3:
            score += 15
            signals.append(('Momentum Forte Alta', 'buy', changes))
        elif changes > 1:
            score += 7
            signals.append(('Momentum Positivo', 'buy', changes))
        elif changes < -3:
            score -= 15
            signals.append(('Momentum Forte Baixa', 'sell', changes))
        elif changes < -1:
            score -= 7
            signals.append(('Momentum Negativo', 'sell', changes))
    
    # Normalize score to percentage
    total_possible = max_score
    strength = round((score / total_possible * 100 + 100) / 2, 1)  # 0-100
    strength = max(0, min(100, strength))
    
    # Determine signal
    if strength >= 65:
        signal = 'COMPRA'
        signal_color = 'buy'
    elif strength <= 35:
        signal = 'VENDA'
        signal_color = 'sell'
    else:
        signal = 'NEUTRO'
        signal_color = 'neutral'
    
    # Trend
    if ema9_v > ema21_v > ema50_v:
        trend = 'ALTA'
        trend_short = 'ALTA'
    elif ema9_v < ema21_v < ema50_v:
        trend = 'BAIXA'
        trend_short = 'BAIXA'
    else:
        trend = 'LATERAL'
        trend_short = 'LATERAL'
    
    # Risk assessment
    volatility = ind.get('volatility_pct', 0)
    if volatility > 5:
        risk = 'ALTO'
    elif volatility > 2:
        risk = 'MÉDIO'
    else:
        risk = 'BAIXO'
    
    # Long-term trend (using price vs ema50 and ema200)
    ema200_v = ind.get('ema200')
    if ema200_v:
        trend_long = 'ALTA' if current_price > ema200_v else 'BAIXA'
    else:
        trend_long = trend
    
    # Probability estimates
    prob_up = round(strength, 1)
    prob_down = round(100 - strength, 1)
    
    # Market strength
    market_strength = round(abs(score) / max_score * 100, 1)
    
    return {
        'signal': signal,
        'signal_color': signal_color,
        'strength': strength,
        'trend': trend,
        'trend_short': trend_short,
        'trend_long': trend_long,
        'risk': risk,
        'prob_up': prob_up,
        'prob_down': prob_down,
        'market_strength': market_strength,
        'signals': [{'label': s[0], 'type': s[1], 'value': round(float(s[2]), 4)} for s in signals],
        'rsi_status': 'Sobrecomprado' if rsi_val > 70 else 'Sobrevendido' if rsi_val < 30 else 'Neutro',
        'score': score,
    }


def check_alerts(indicators, alerts):
    """Check which alerts should be triggered"""
    triggered = []
    rsi = indicators.get('rsi', 50)
    price = indicators.get('current_price', 0)
    
    for alert in alerts:
        if not alert.get('active') or alert.get('triggered'):
            continue
        
        alert_type = alert.get('alert_type', '')
        condition = alert.get('condition', '')
        value = float(alert.get('value', 0))
        symbol = alert.get('symbol', '')
        
        fire = False
        if alert_type == 'rsi' and condition == 'above' and rsi > value:
            fire = True
        elif alert_type == 'rsi' and condition == 'below' and rsi < value:
            fire = True
        elif alert_type == 'price' and condition == 'above' and price > value:
            fire = True
        elif alert_type == 'price' and condition == 'below' and price < value:
            fire = True
        
        if fire:
            triggered.append({
                'id': alert.get('id'),
                'symbol': symbol,
                'message': f"{symbol}: {alert_type.upper()} {condition} {value}",
                'alert_type': alert_type,
            })
    
    return triggered
