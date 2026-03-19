#!/usr/bin/env python3
"""
CRYPTO ANALYZER PRO - Servidor Local
Use este arquivo para rodar no seu computador:

    python server.py

Para acesso pela rede: http://SEU_IP:5000
"""

import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'backend'))

from app import create_app

if __name__ == '__main__':
    app = create_app()

    print("\n" + "="*55)
    print("  CRYPTO ANALYZER PRO v1.0")
    print("="*55)
    print("  Servidor rodando!")
    print("  Local:  http://localhost:5000")

    # Descobre IP da rede local automaticamente
    try:
        import socket
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        local_ip = s.getsockname()[0]
        s.close()
        print(f"  Rede:   http://{local_ip}:5000")
    except Exception:
        print("  Rede:   http://0.0.0.0:5000")

    print("\n  Pressione CTRL+C para encerrar")
    print("="*55 + "\n")

    app.run(
        host='0.0.0.0',
        port=5000,
        debug=False,
        threaded=True
    )
