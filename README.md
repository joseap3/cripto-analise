# Crypto Analyzer Pro

Plataforma local de analise tecnica profissional de criptomoedas com graficos em tempo real, indicadores tecnicos, analise automatica de sinais e PWA instalavel no celular.

[![Python](https://img.shields.io/badge/Python-3.8+-3776AB?logo=python&logoColor=white)](https://python.org)
[![Flask](https://img.shields.io/badge/Flask-2.3+-000000?logo=flask)](https://flask.palletsprojects.com)
[![PWA](https://img.shields.io/badge/PWA-Instalavel-5A0FC8?logo=googlechrome&logoColor=white)](https://web.dev/progressive-web-apps/)
[![License](https://img.shields.io/badge/Licenca-MIT-22c55e)](LICENSE)

---

## Funcionalidades

| Recurso | Descricao |
|---------|-----------|
| Grafico Candlestick | Grafico profissional com EMA e Bollinger Bands sobrepostos |
| Analise Automatica | Sinal COMPRA / VENDA / NEUTRO com forca % e nivel de risco |
| Indicadores Tecnicos | RSI, MACD, EMA 9/21/50/200, SMA, Bollinger Bands, Stochastic, Volume |
| Analise Completa | Multi-timeframe 1h + 4h + 1d com probabilidades de alta/baixa |
| Alertas | RSI e Preco com notificacoes visuais na tela |
| Favoritos | Pares favoritos com precos em tempo real |
| Historico | Historico de todas as analises salvo em SQLite |
| PWA | Instalavel no celular Android e iOS como app nativo |
| Rede Local | Acesse de qualquer dispositivo na mesma rede Wi-Fi |
| Tema | Modo claro padrao e modo escuro |

---

## Instalacao Rapida

**Pre-requisito:** Python 3.8 ou superior &rarr; [python.org/downloads](https://python.org/downloads)

**1. Clone o repositorio**

```bash
git clone https://github.com/SEU_USUARIO/crypto-analyzer-pro.git
cd crypto-analyzer-pro
```

**2. Instale as dependencias**

```bash
pip install -r requirements.txt
```

**3. Inicie o servidor**

```bash
python server.py
```

**4. Abra no navegador**

```
http://localhost:5000
```

---

## Instalar como App no Celular (PWA)

**Android (Chrome)**

1. Abra `http://SEU_IP:5000` no Chrome
2. Um banner aparece automaticamente com o botao **Instalar**
3. Toque em Instalar e o app aparece na tela inicial

**iPhone / iPad (Safari)**

1. Abra `http://SEU_IP:5000` no Safari
2. Toque no icone **Compartilhar**
3. Selecione **Adicionar a Tela de Inicio**
4. Confirme e o app aparece na tela inicial

**Como descobrir seu IP local**

```bash
# Windows
ipconfig

# Linux / macOS
ip addr
# ou
ifconfig
```

Exemplo de acesso pela rede: `http://192.168.1.100:5000`

---

## Estrutura do Projeto

```
crypto-analyzer-pro/
|
+-- server.py                    Ponto de entrada, inicia tudo
+-- requirements.txt             Dependencias Python
+-- Dockerfile                   Deploy com Docker
|
+-- backend/
|   +-- app.py                   Fabrica Flask
|   +-- routes.py                Rotas da API REST
|   +-- analysis.py              Motor de analise tecnica
|   +-- crypto_api.py            Binance API + CoinGecko fallback
|   +-- database.py              SQLite: favoritos, alertas, historico
|
+-- frontend/
    +-- templates/
    |   +-- index.html           SPA, interface completa
    +-- static/
        +-- css/style.css        Design system, tema claro e escuro
        +-- js/app.js            Logica principal
        +-- js/charts.js         Graficos Chart.js
        +-- js/pwa.js            Gerenciador PWA
        +-- manifest.json        Web App Manifest
        +-- sw.js                Service Worker, cache offline
        +-- icons/               Icones PWA de 72px ate 512px
```

---

## APIs Utilizadas

| API | Chave necessaria |
|-----|-----------------|
| Binance API | Nao |
| CoinGecko API | Nao |

Ambas sao **100% gratuitas e publicas**, sem necessidade de cadastro.

---

## Indicadores Tecnicos

| Indicador | Parametros |
|-----------|-----------|
| RSI | Periodo 14 |
| MACD | 12 / 26 / 9 |
| EMA | 9, 21, 50, 200 |
| SMA | 20, 50 |
| Bollinger Bands | 20 periodos, 2 desvios |
| Stochastic | 14 / 3 |
| ATR | 14 |
| Volume | SMA 20 |

---

## Timeframes

```
1m   5m   15m   30m   1h   4h   1d   1w
```

---

## Banco de Dados Local

O arquivo `database.db` e criado automaticamente na primeira execucao. Ele armazena:

- Favoritos salvos pelo usuario
- Historico das ultimas analises
- Alertas de RSI e preco configurados
- Configuracoes de tema e atualizacao

O arquivo esta no `.gitignore` e nao e versionado. Cada instalacao cria o seu proprio.

---

## Docker

```bash
docker build -t crypto-analyzer-pro .
docker run -p 5000:5000 crypto-analyzer-pro
```

---

## Licenca

MIT. Use, modifique e distribua livremente.
