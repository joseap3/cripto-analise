#!/bin/bash
# ================================================================
# CRYPTO ANALYZER PRO — Instalação
# ================================================================

echo ""
echo "  ╔══════════════════════════════════════════╗"
echo "  ║   CRYPTO ANALYZER PRO — Instalação       ║"
echo "  ╚══════════════════════════════════════════╝"
echo ""

# Check Python
if ! command -v python3 &> /dev/null; then
    echo "  ❌ Python 3 não encontrado. Instale em: https://python.org"
    exit 1
fi

PYTHON_VER=$(python3 --version 2>&1)
echo "  ✅ $PYTHON_VER detectado"

# Install dependencies
echo ""
echo "  📦 Instalando dependências..."
pip3 install flask flask-cors requests pandas numpy pandas-ta --quiet

if [ $? -eq 0 ]; then
    echo "  ✅ Dependências instaladas com sucesso"
else
    echo "  ⚠️  Alguns pacotes podem ter falhado, tentando método alternativo..."
    pip3 install --user flask flask-cors requests pandas numpy pandas-ta
fi

echo ""
echo "  ✅ Instalação concluída!"
echo ""
echo "  Para iniciar o servidor:"
echo "  $ python3 server.py"
echo ""
