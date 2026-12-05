# 32.DP

Motor de videojuegos pixel-art ultraligero (2D + 3D) y su sistema de construcción con IAs.

## Estructura
- `app/`      PARTE 1 · 32.DP Studio (motor 640x360 + interfaz con 5 pestañas)
- `rayz-os/`  PARTE 2 · Rayz OS (orquestador multi-IA: failover, cola, memoria, backups)
- `docs/`     Hoja de ruta a 12 meses

## Arrancar (Termux o PC)
Opción A, solo la app (Rayz OS corre dentro de la página):
    python -m http.server 8080
    -> abre http://localhost:8080/app/

Opción B, con el daemon Node (Rayz OS en segundo plano real):
    node rayz-os/daemon.js
    -> abre http://localhost:8080/app/   (la consola se conecta sola al daemon)
    Claves reales por variables de entorno (sin ellas: modo simulación):
    ANTHROPIC_API_KEY XAI_API_KEY GEMINI_API_KEY DEEPSEEK_API_KEY PERPLEXITY_API_KEY OPENAI_API_KEY

## Notas honestas
- GamesRise (GitHub + APK) es una SIMULACIÓN: deja los puntos de enganche para GitHub REST API + GitHub Actions.
- Los nombres de modelo son editables en la pestaña APIs; verifícalos en la documentación de cada proveedor.
- Las claves en el navegador viven en localStorage: úsalo solo en tu dispositivo.
