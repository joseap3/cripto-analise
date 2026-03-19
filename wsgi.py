"""
CRYPTO ANALYZER PRO - WSGI Entry Point
Used by Gunicorn on Render / production servers

Run locally:  python server.py
Run prod:     gunicorn wsgi:app
"""

import sys
import os

# Add backend to Python path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'backend'))

from app import create_app

app = create_app()

if __name__ == '__main__':
    app.run()
