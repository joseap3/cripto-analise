"""
CRYPTO ANALYZER PRO - Flask Application Factory
"""

from flask import Flask
from flask_cors import CORS
import os


def create_app():
    app = Flask(
        __name__,
        template_folder=os.path.join(os.path.dirname(os.path.dirname(__file__)), 'frontend', 'templates'),
        static_folder=os.path.join(os.path.dirname(os.path.dirname(__file__)), 'frontend', 'static')
    )

    # ── Secret key: usa variavel de ambiente no Render, fallback local
    app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', 'crypto-analyzer-pro-local-2024')

    # ── Banco de dados: /tmp no Render (unico dir gravavel), local na raiz
    if os.environ.get('RENDER'):
        db_path = '/tmp/database.db'
    else:
        db_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'database.db')

    app.config['DATABASE'] = db_path

    CORS(app)

    # Initialize database
    from database import init_db
    with app.app_context():
        init_db(app.config['DATABASE'])

    # Register blueprints
    from routes import main_bp, api_bp
    app.register_blueprint(main_bp)
    app.register_blueprint(api_bp, url_prefix='/api')

    return app
