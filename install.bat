@echo off
echo.
echo   CRYPTO ANALYZER PRO - Instalacao Windows
echo.

python --version > nul 2>&1
if %errorlevel% neq 0 (
    echo   ERRO: Python nao encontrado. Instale em: https://python.org
    pause
    exit /b 1
)

echo   Instalando dependencias...
pip install flask flask-cors requests pandas numpy pandas-ta

echo.
echo   Instalacao concluida!
echo.
echo   Para iniciar:
echo   python server.py
echo.
pause
