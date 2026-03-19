"""
CRYPTO ANALYZER PRO - API Data Fetcher
Supports Binance (primary) and CoinGecko (fallback)
"""

import requests
import time
from datetime import datetime
import json

BINANCE_BASE = "https://api.binance.com/api/v3"
COINGECKO_BASE = "https://api.coingecko.com/api/v3"

TIMEFRAME_MAP = {
    '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m',
    '1h': '1h', '4h': '4h', '1d': '1d', '1w': '1w'
}

COINGECKO_IDS = {
    'BTCUSDT': 'bitcoin', 'ETHUSDT': 'ethereum', 'BNBUSDT': 'binancecoin',
    'SOLUSDT': 'solana', 'XRPUSDT': 'ripple', 'ADAUSDT': 'cardano',
    'DOGEUSDT': 'dogecoin', 'AVAXUSDT': 'avalanche-2', 'DOTUSDT': 'polkadot',
    'MATICUSDT': 'matic-network', 'LINKUSDT': 'chainlink', 'LTCUSDT': 'litecoin',
    'UNIUSDT': 'uniswap', 'ATOMUSDT': 'cosmos', 'NEARUSDT': 'near',
}

HEADERS = {
    'User-Agent': 'CryptoAnalyzerPro/1.0',
    'Accept': 'application/json'
}


def fetch_klines_binance(symbol, interval, limit=200):
    """Fetch candlestick data from Binance"""
    try:
        url = f"{BINANCE_BASE}/klines"
        params = {'symbol': symbol.upper(), 'interval': interval, 'limit': limit}
        resp = requests.get(url, params=params, headers=HEADERS, timeout=10)
        resp.raise_for_status()
        raw = resp.json()
        
        candles = []
        for k in raw:
            candles.append({
                'time': int(k[0]) // 1000,
                'open': float(k[1]),
                'high': float(k[2]),
                'low': float(k[3]),
                'close': float(k[4]),
                'volume': float(k[5]),
            })
        return candles
    except Exception as e:
        print(f"  ⚠️  Binance klines error ({symbol}): {e}")
        return None


def fetch_klines_coingecko(symbol, interval, limit=200):
    """Fallback: fetch from CoinGecko - builds synthetic OHLCV from price data"""
    try:
        cg_id = COINGECKO_IDS.get(symbol.upper())
        if not cg_id:
            return None
        
        days_map = {'1m': 1, '5m': 1, '15m': 2, '30m': 3, '1h': 7, '4h': 30, '1d': 90, '1w': 365}
        days = days_map.get(interval, 7)
        
        url = f"{COINGECKO_BASE}/coins/{cg_id}/ohlc"
        params = {'vs_currency': 'usd', 'days': days}
        resp = requests.get(url, params=params, headers=HEADERS, timeout=10)
        resp.raise_for_status()
        raw = resp.json()
        
        candles = []
        for k in raw[-limit:]:
            candles.append({
                'time': int(k[0]) // 1000,
                'open': float(k[1]),
                'high': float(k[2]),
                'low': float(k[3]),
                'close': float(k[4]),
                'volume': 0,
            })
        return candles if candles else None
    except Exception as e:
        print(f"  ⚠️  CoinGecko klines error ({symbol}): {e}")
        return None


def get_klines(symbol, interval, limit=200):
    """Get klines with Binance primary, CoinGecko fallback"""
    data = fetch_klines_binance(symbol, interval, limit)
    if data:
        return data, 'binance'
    
    data = fetch_klines_coingecko(symbol, interval, limit)
    if data:
        return data, 'coingecko'
    
    return None, None


def get_ticker_price(symbol):
    """Get current price for a symbol"""
    try:
        url = f"{BINANCE_BASE}/ticker/price"
        resp = requests.get(url, params={'symbol': symbol.upper()}, headers=HEADERS, timeout=5)
        resp.raise_for_status()
        data = resp.json()
        return float(data['price'])
    except:
        pass
    
    try:
        cg_id = COINGECKO_IDS.get(symbol.upper())
        if cg_id:
            url = f"{COINGECKO_BASE}/simple/price"
            resp = requests.get(url, params={'ids': cg_id, 'vs_currencies': 'usd'}, headers=HEADERS, timeout=5)
            resp.raise_for_status()
            data = resp.json()
            return float(data[cg_id]['usd'])
    except:
        pass
    
    return None


def get_24h_ticker(symbol):
    """Get 24h stats for a symbol"""
    try:
        url = f"{BINANCE_BASE}/ticker/24hr"
        resp = requests.get(url, params={'symbol': symbol.upper()}, headers=HEADERS, timeout=5)
        resp.raise_for_status()
        d = resp.json()
        return {
            'price': float(d['lastPrice']),
            'change': float(d['priceChangePercent']),
            'high': float(d['highPrice']),
            'low': float(d['lowPrice']),
            'volume': float(d['volume']),
            'quote_volume': float(d['quoteVolume']),
        }
    except Exception as e:
        print(f"  ⚠️  24h ticker error ({symbol}): {e}")
        return None


def get_multiple_prices(symbols):
    """Get prices for multiple symbols at once"""
    try:
        url = f"{BINANCE_BASE}/ticker/price"
        resp = requests.get(url, headers=HEADERS, timeout=10)
        resp.raise_for_status()
        all_prices = {d['symbol']: float(d['price']) for d in resp.json()}
        return {s: all_prices.get(s.upper()) for s in symbols}
    except:
        results = {}
        for s in symbols:
            results[s] = get_ticker_price(s)
            time.sleep(0.1)
        return results


def get_available_symbols():
    """Get list of available trading pairs from Binance"""
    try:
        url = f"{BINANCE_BASE}/exchangeInfo"
        resp = requests.get(url, headers=HEADERS, timeout=10)
        resp.raise_for_status()
        data = resp.json()
        usdt_pairs = [
            s['symbol'] for s in data['symbols']
            if s['quoteAsset'] == 'USDT' and s['status'] == 'TRADING'
        ]
        return sorted(usdt_pairs)
    except:
        return [
            'BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'SOLUSDT', 'XRPUSDT',
            'ADAUSDT', 'DOGEUSDT', 'AVAXUSDT', 'DOTUSDT', 'MATICUSDT',
            'LINKUSDT', 'LTCUSDT', 'UNIUSDT', 'ATOMUSDT', 'NEARUSDT',
        ]
