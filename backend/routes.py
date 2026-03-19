"""
CRYPTO ANALYZER PRO - Flask Routes
"""

from flask import Blueprint, render_template, jsonify, request, current_app
from datetime import datetime
import json

import crypto_api
import analysis
import database

main_bp = Blueprint('main', __name__)
api_bp = Blueprint('api', __name__)


def db_path():
    return current_app.config['DATABASE']


# ── Main page + PWA files ────────────────────────────────────────────────────

@main_bp.route('/')
def index():
    return render_template('index.html')

@main_bp.route('/sw.js')
def service_worker():
    """Serve Service Worker from root scope — required for PWA full-scope caching"""
    from flask import send_from_directory, make_response
    import os
    static_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'frontend', 'static')
    response = make_response(send_from_directory(static_dir, 'sw.js'))
    response.headers['Content-Type'] = 'application/javascript'
    response.headers['Service-Worker-Allowed'] = '/'
    response.headers['Cache-Control'] = 'no-cache, no-store, must-revalidate'
    return response

@main_bp.route('/manifest.json')
def manifest():
    """Serve manifest from root"""
    from flask import send_from_directory
    import os
    static_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'frontend', 'static')
    return send_from_directory(static_dir, 'manifest.json',
                               mimetype='application/manifest+json')

@main_bp.route('/offline')
def offline():
    return render_template('offline.html')


# ── API: Market Data ─────────────────────────────────────────────────────────

@api_bp.route('/klines')
def get_klines():
    symbol = request.args.get('symbol', 'BTCUSDT').upper()
    interval = request.args.get('interval', '1h')
    limit = int(request.args.get('limit', 200))
    
    candles, source = crypto_api.get_klines(symbol, interval, limit)
    if not candles:
        return jsonify({'error': 'Não foi possível obter dados de mercado'}), 503
    
    return jsonify({
        'symbol': symbol,
        'interval': interval,
        'source': source,
        'candles': candles,
        'count': len(candles)
    })


@api_bp.route('/ticker/<symbol>')
def get_ticker(symbol):
    data = crypto_api.get_24h_ticker(symbol.upper())
    if not data:
        price = crypto_api.get_ticker_price(symbol.upper())
        if price:
            data = {'price': price, 'change': 0, 'high': price, 'low': price, 'volume': 0, 'quote_volume': 0}
        else:
            return jsonify({'error': 'Símbolo não encontrado'}), 404
    return jsonify(data)


@api_bp.route('/prices')
def get_prices():
    symbols_str = request.args.get('symbols', 'BTCUSDT,ETHUSDT,BNBUSDT,SOLUSDT,XRPUSDT')
    symbols = [s.strip().upper() for s in symbols_str.split(',')]
    prices = crypto_api.get_multiple_prices(symbols)
    return jsonify(prices)


@api_bp.route('/symbols')
def get_symbols():
    syms = crypto_api.get_available_symbols()
    return jsonify(syms[:200])  # Limit to 200


# ── API: Analysis ────────────────────────────────────────────────────────────

@api_bp.route('/analyze')
def analyze():
    symbol = request.args.get('symbol', 'BTCUSDT').upper()
    interval = request.args.get('interval', '1h')
    
    candles, source = crypto_api.get_klines(symbol, interval, 200)
    if not candles:
        return jsonify({'error': 'Falha ao obter dados de mercado. Verifique sua conexão.'}), 503
    
    indicators = analysis.calculate_indicators(candles)
    if 'error' in indicators:
        return jsonify(indicators), 400
    
    indicators['symbol'] = symbol
    indicators['interval'] = interval
    indicators['source'] = source
    indicators['analyzed_at'] = datetime.now().isoformat()
    
    # Save to history
    try:
        database.save_analysis(db_path(), symbol, interval, indicators)
    except Exception as e:
        print(f"  ⚠️  Could not save analysis: {e}")
    
    # Check alerts
    try:
        alerts = database.get_alerts(db_path())
        triggered = analysis.check_alerts(indicators, alerts)
        indicators['triggered_alerts'] = triggered
    except:
        indicators['triggered_alerts'] = []
    
    return jsonify(indicators)


@api_bp.route('/deep-analyze')
def deep_analyze():
    symbol = request.args.get('symbol', 'BTCUSDT').upper()
    
    # Fetch multiple timeframes for deep analysis
    results = {}
    for tf in ['1h', '4h', '1d']:
        candles, _ = crypto_api.get_klines(symbol, tf, 200)
        if candles:
            ind = analysis.calculate_indicators(candles)
            results[tf] = ind
    
    if not results:
        return jsonify({'error': 'Falha na análise profunda'}), 503
    
    # Aggregate signals across timeframes
    signals = []
    for tf, data in results.items():
        signals.append({
            'timeframe': tf,
            'signal': data.get('signal'),
            'strength': data.get('strength'),
            'trend': data.get('trend'),
            'rsi': data.get('rsi'),
        })
    
    # Overall consensus
    buy_count = sum(1 for s in signals if s['signal'] == 'COMPRA')
    sell_count = sum(1 for s in signals if s['signal'] == 'VENDA')
    avg_strength = sum(s['strength'] for s in signals) / len(signals) if signals else 50
    
    if buy_count > sell_count:
        consensus = 'COMPRA'
    elif sell_count > buy_count:
        consensus = 'VENDA'
    else:
        consensus = 'NEUTRO'
    
    base = results.get('1h', results.get('4h', {}))
    
    return jsonify({
        'symbol': symbol,
        'consensus': consensus,
        'consensus_strength': round(avg_strength, 1),
        'timeframe_signals': signals,
        'volatility': base.get('volatility_pct'),
        'market_strength': base.get('market_strength'),
        'trend_short': results.get('1h', {}).get('trend', 'N/A'),
        'trend_medium': results.get('4h', {}).get('trend', 'N/A'),
        'trend_long': results.get('1d', {}).get('trend', 'N/A'),
        'prob_up': base.get('prob_up'),
        'prob_down': base.get('prob_down'),
        'support': base.get('support', []),
        'resistance': base.get('resistance', []),
        'analyzed_at': datetime.now().isoformat(),
    })


# ── API: Favorites ───────────────────────────────────────────────────────────

@api_bp.route('/favorites')
def get_favorites():
    favs = database.get_favorites(db_path())
    return jsonify(favs)


@api_bp.route('/favorites', methods=['POST'])
def add_favorite():
    data = request.get_json()
    symbol = data.get('symbol', '').upper()
    if not symbol:
        return jsonify({'error': 'Símbolo obrigatório'}), 400
    ok = database.add_favorite(db_path(), symbol)
    return jsonify({'success': ok, 'symbol': symbol})


@api_bp.route('/favorites/<symbol>', methods=['DELETE'])
def remove_favorite(symbol):
    database.remove_favorite(db_path(), symbol.upper())
    return jsonify({'success': True})


# ── API: Alerts ──────────────────────────────────────────────────────────────

@api_bp.route('/alerts')
def get_alerts():
    alerts = database.get_alerts(db_path())
    return jsonify(alerts)


@api_bp.route('/alerts', methods=['POST'])
def create_alert():
    data = request.get_json()
    alert_id = database.add_alert(
        db_path(),
        data.get('symbol', 'BTCUSDT').upper(),
        data.get('alert_type', 'rsi'),
        data.get('condition', 'above'),
        float(data.get('value', 70))
    )
    return jsonify({'success': True, 'id': alert_id})


@api_bp.route('/alerts/<int:alert_id>', methods=['DELETE'])
def delete_alert(alert_id):
    database.delete_alert(db_path(), alert_id)
    return jsonify({'success': True})


# ── API: History ─────────────────────────────────────────────────────────────

@api_bp.route('/history')
def get_history():
    limit = int(request.args.get('limit', 20))
    history = database.get_history(db_path(), limit)
    return jsonify(history)


# ── API: Settings ────────────────────────────────────────────────────────────

@api_bp.route('/settings')
def get_settings():
    settings = database.get_all_settings(db_path())
    return jsonify(settings)


@api_bp.route('/settings', methods=['POST'])
def update_settings():
    data = request.get_json()
    for key, value in data.items():
        database.update_setting(db_path(), key, str(value))
    return jsonify({'success': True})


# ── API: Health ──────────────────────────────────────────────────────────────

@api_bp.route('/health')
def health():
    return jsonify({
        'status': 'ok',
        'version': '1.0',
        'timestamp': datetime.now().isoformat()
    })
