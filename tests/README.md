# Pruebas de RomiPool

Requieren Node.js y Playwright (`npm install playwright` y `npx playwright install chromium`).

1. Desde la carpeta que contiene `romipool`, iniciá un servidor local: `python3 -m http.server 8080`
2. Ejecutá cada prueba desde la carpeta `romipool`:
   - `node tests/unit.mjs`: fechas, zona horaria, estaciones, recurrencias, cálculos, ICS, CSV y validación de copias.
   - `node tests/e2e.mjs`: bienvenida, tareas, mediciones, navegación y persistencia.
   - `node tests/integration.mjs`: inventario, calculadora, copias, importación, funcionamiento sin conexión y actualización.
   - `node tests/flows.mjs`: diagnóstico, rutinas, configuración, compartir y revisión de textos.

Para probar otra dirección: `ROMIPOOL_URL=https://.../romipool/ node tests/e2e.mjs`.
La prueba de actualización (`integration.mjs`) modifica temporalmente `sw.js` y solo funciona con el servidor local.
