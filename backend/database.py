"""
CRYPTO ANALYZER PRO - Database Layer
"""

import sqlite3
import json
from datetime import datetime


def get_db(db_path):
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    return conn


def init_db(db_path):
    conn = get_db(db_path)
    cursor = conn.cursor()
    
    cursor.executescript('''
        CREATE TABLE IF NOT EXISTS favorites (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            symbol TEXT NOT NULL UNIQUE,
            added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS analysis_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            symbol TEXT NOT NULL,
            timeframe TEXT NOT NULL,
            signal TEXT,
            strength REAL,
            trend TEXT,
            risk TEXT,
            rsi REAL,
            macd REAL,
            analysis_data TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS alerts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            symbol TEXT NOT NULL,
            alert_type TEXT NOT NULL,
            condition TEXT NOT NULL,
            value REAL,
            active INTEGER DEFAULT 1,
            triggered INTEGER DEFAULT 0,
            triggered_at TIMESTAMP,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS price_cache (
            symbol TEXT NOT NULL,
            timeframe TEXT NOT NULL,
            data TEXT NOT NULL,
            cached_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (symbol, timeframe)
        );
    ''')
    
    # Insert default settings
    defaults = [
        ('theme', 'light'),
        ('update_interval', '5'),
        ('default_symbol', 'BTCUSDT'),
        ('default_timeframe', '1h'),
        ('alert_sound', 'true'),
    ]
    
    for key, value in defaults:
        cursor.execute(
            'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)',
            (key, value)
        )
    
    # Insert default favorites
    default_favs = ['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'SOLUSDT', 'XRPUSDT']
    for sym in default_favs:
        cursor.execute('INSERT OR IGNORE INTO favorites (symbol) VALUES (?)', (sym,))
    
    conn.commit()
    conn.close()
    print("  ✅ Banco de dados inicializado")


def get_favorites(db_path):
    conn = get_db(db_path)
    rows = conn.execute('SELECT symbol FROM favorites ORDER BY added_at DESC').fetchall()
    conn.close()
    return [r['symbol'] for r in rows]


def add_favorite(db_path, symbol):
    conn = get_db(db_path)
    try:
        conn.execute('INSERT INTO favorites (symbol) VALUES (?)', (symbol,))
        conn.commit()
        return True
    except sqlite3.IntegrityError:
        return False
    finally:
        conn.close()


def remove_favorite(db_path, symbol):
    conn = get_db(db_path)
    conn.execute('DELETE FROM favorites WHERE symbol = ?', (symbol,))
    conn.commit()
    conn.close()


def save_analysis(db_path, symbol, timeframe, result):
    conn = get_db(db_path)
    conn.execute('''
        INSERT INTO analysis_history 
        (symbol, timeframe, signal, strength, trend, risk, rsi, macd, analysis_data)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ''', (
        symbol, timeframe,
        result.get('signal'),
        result.get('strength'),
        result.get('trend'),
        result.get('risk'),
        result.get('rsi'),
        result.get('macd'),
        json.dumps(result)
    ))
    conn.commit()
    conn.close()


def get_history(db_path, limit=50):
    conn = get_db(db_path)
    rows = conn.execute('''
        SELECT * FROM analysis_history 
        ORDER BY created_at DESC LIMIT ?
    ''', (limit,)).fetchall()
    conn.close()
    return [dict(r) for r in rows]


def get_alerts(db_path):
    conn = get_db(db_path)
    rows = conn.execute('SELECT * FROM alerts ORDER BY created_at DESC').fetchall()
    conn.close()
    return [dict(r) for r in rows]


def add_alert(db_path, symbol, alert_type, condition, value):
    conn = get_db(db_path)
    cursor = conn.execute('''
        INSERT INTO alerts (symbol, alert_type, condition, value)
        VALUES (?, ?, ?, ?)
    ''', (symbol, alert_type, condition, value))
    alert_id = cursor.lastrowid
    conn.commit()
    conn.close()
    return alert_id


def delete_alert(db_path, alert_id):
    conn = get_db(db_path)
    conn.execute('DELETE FROM alerts WHERE id = ?', (alert_id,))
    conn.commit()
    conn.close()


def get_setting(db_path, key, default=None):
    conn = get_db(db_path)
    row = conn.execute('SELECT value FROM settings WHERE key = ?', (key,)).fetchone()
    conn.close()
    return row['value'] if row else default


def update_setting(db_path, key, value):
    conn = get_db(db_path)
    conn.execute('''
        INSERT INTO settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at
    ''', (key, value))
    conn.commit()
    conn.close()


def get_all_settings(db_path):
    conn = get_db(db_path)
    rows = conn.execute('SELECT key, value FROM settings').fetchall()
    conn.close()
    return {r['key']: r['value'] for r in rows}
