# RomiPool

Aplicación web progresiva (PWA) gratuita para organizar el mantenimiento de una pileta doméstica durante todo el año: tareas del día, mediciones del agua, productos, compras, gastos, recordatorios y diagnóstico de problemas.

**Abrir la aplicación:** https://rominacferreyra-code.github.io/romipool/

- Funciona en el celular y se instala en la pantalla de inicio.
- No requiere registro ni cuenta.
- Todos los datos se guardan solo en el dispositivo de cada persona (IndexedDB). No hay servidores, bases de datos externas, publicidad ni rastreadores.
- Funciona sin conexión una vez abierta por primera vez.
- Costo de funcionamiento: $0 (alojada en GitHub Pages).

## Instalar en el iPhone

1. Abrí el enlace en **Safari**.
2. Tocá **Compartir** (el cuadrado con la flecha hacia arriba).
3. Elegí **Agregar a pantalla de inicio** y tocá **Agregar**.
4. Abrí RomiPool siempre desde ese ícono.

La primera vez aparece una pantalla de bienvenida para cargar el nombre de la pileta, las medidas, la capacidad, el material, el equipamiento y la fecha de llenado. Todo se puede cambiar después en **Más > Configuración**.

## Control de hoy (lo principal)

En **Hoy**, el botón **Hacer el control de hoy** guía paso a paso:

1. **pH:** escribís el valor que marca el medidor.
2. **Cloro libre:** escribís el valor. Opcional: temperatura (°C o °F), TDS y EC, y descontar una cinta reactiva del stock.
3. **Foto del agua:** RomiPool analiza el tono en el propio teléfono, sin inteligencia artificial ni internet, y dice si se ve azul, con leve tono verdoso o verde. Además pregunta si se ve el fondo, si las paredes están resbaladizas y si hay puntos verdes.
4. **Mantenimiento semanal:** el día elegido pregunta cada tarea semanal (lo hice, más tarde, no hace falta).
5. **Gel clarificador:** cuando se cumplen los días cargados, pregunta cómo está y propone reponerlo o esperar.
6. **Qué poner hoy:** cantidades exactas en orden (pH, alguicida, cloro) calculadas con la dosis de cada etiqueta cargada en **Más > Mis productos**. Si falta un dato de la etiqueta, no inventa la cantidad: lo pide.

Con **Ya lo puse** se registran los productos, se descuentan del stock y se marcan las tareas de medición.

**Medición inicial** (en Hoy o en Más) permite cargar la primera medición y los productos que ya se pusieron, con día y hora.

## Qué incluye

| Pestaña | Contenido |
|---|---|
| **Hoy** | Fecha y estación, estado del agua según las mediciones, tareas del día con su estado (realizada, pendiente, pospuesta o no necesaria), tareas vencidas, próxima tarea, progreso, alertas de productos, horario de filtrado programado y confirmación manual, resumen del día para compartir. |
| **Agua** | Registro de mediciones (pH, cloro libre y combinado, alcalinidad, dureza, ácido cianúrico, temperatura, presión del filtro, nivel, transparencia, algas, sedimentos, olor, observaciones y fotos), estados con icono y texto, gráficos por período y cambios importantes. |
| **Calendario** | Vista mensual y semanal, detalle de cada día, historial de días anteriores, vencimientos, compras previstas y mantenimiento de equipos. |
| **Productos** | Inventario con alertas de stock y vencimiento, lista de compras con presupuesto, calculadora de dosis y registro de aplicaciones que descuenta del inventario. |
| **Más** | Configuración, puesta en marcha (primeros 7 días), equipamiento, conservación del agua, rutinas, rutinas extraordinarias, recordatorios para el Calendario del iPhone, historial, estadísticas y gastos, asistente de diagnóstico, copias de seguridad, compartir, seguridad química, fuentes y ayuda. |

### Rutinas predeterminadas (todas editables)

- **Verano (diciembre a febrero):** mediciones a las 07:00 y 19:00, limpieza los sábados a las 10:00 y controles el primer sábado de cada mes.
- **Otoño y primavera:** control de pH y cloro tres veces por semana, limpieza y control de equipos semanal.
- **Invierno:** control de pH y cloro dos veces por semana, limpieza según necesidad y pileta llena.
- **Modo intensivo:** controles diarios más frecuentes para pileta climatizada o uso frecuente, en cualquier estación.
- **Puesta en marcha:** registros diarios durante los 7 días posteriores al llenado y lista de verificación inicial.
- **Rutinas extraordinarias:** lluvias intensas, tormentas, ola de calor, reuniones, uso intensivo, algas, agua turbia e interrupción del filtrado.

Las rutinas reducidas de otoño, invierno y primavera son orientativas para períodos sin uso.

## Recordatorios con la app cerrada

Una aplicación web sin servidor no puede garantizar notificaciones con la app cerrada. Por eso RomiPool exporta un archivo de calendario (`.ics`) con eventos recurrentes y alarmas, en la zona horaria de Buenos Aires, para importarlo en el Calendario del iPhone:

1. En el Calendario, creá un calendario llamado **RomiPool**.
2. En RomiPool, entrá a **Más > Recordatorios en el iPhone** y tocá **Exportar y compartir**. Guardá el archivo en **Archivos**.
3. Abrí el archivo desde la app Archivos y elegí **Agregar todo** en el calendario RomiPool.
4. Para actualizar los recordatorios sin duplicados, eliminá el calendario RomiPool, crealo de nuevo e importá un archivo nuevo.

Las alertas de stock bajo y de tareas vencidas se muestran dentro de RomiPool al abrirla.

## Copias de seguridad

Los datos pueden perderse si se borran los datos de Safari, se elimina la app de la pantalla de inicio, se cambia de teléfono o el sistema libera espacio.

- **Hacer una copia:** Más > Copias de seguridad > Exportar copia completa > Guardar en Archivos > iCloud Drive.
- **Recuperar una copia:** Más > Copias de seguridad > Elegir archivo de copia. El archivo se verifica, se muestra un resumen y se pide confirmación. Antes de reemplazar los datos se guarda una copia automática interna.
- **Exportar a Excel o Numbers:** archivos CSV de mediciones, tareas, aplicaciones, inventario, compras, gastos, movimientos de agua, incidentes y mantenimiento.

## Calculadora de productos

Usa la capacidad configurada y marca los resultados como provisionales mientras la capacidad sea estimada. No calcula si faltan datos esenciales. Para el cloro calcula el incremento teórico según la concentración de cloro activo (g/L, % p/v o % p/p con densidad). Para correctores de pH usa la dosis indicada por el fabricante y advierte que la respuesta no es lineal. Calcular no descuenta stock: se descuenta solo al registrar la aplicación.

## Aviso

RomiPool ayuda a organizar el mantenimiento de una pileta doméstica. Los rangos son orientativos y no garantizan por sí solos la seguridad sanitaria. No reemplaza las especificaciones del fabricante, las indicaciones del instalador ni una evaluación profesional cuando hay un problema de seguridad. Las fuentes de los valores de referencia figuran en **Más > Fuentes y referencias**.

## Aspectos técnicos

- HTML, CSS y JavaScript sin dependencias externas ni pasos de compilación.
- IndexedDB con versionado de esquema y migraciones que no borran datos.
- Service worker con caché versionada: una actualización reemplaza los archivos de la app y nunca toca los datos.
- Rutas relativas, compatibles con el subdirectorio de GitHub Pages.
- Pruebas automatizadas en la carpeta `tests/` (requieren Node.js y Playwright; ver `tests/README.md`).

Estructura:

```
index.html             Página principal
manifest.webmanifest   Configuración de instalación
sw.js                  Service worker (funcionamiento sin conexión)
css/app.css            Estilos (modo claro y oscuro)
icons/                 Íconos originales
js/                    Lógica: base de datos, tareas, cálculos, calendario, copias
js/views/              Pantallas
tests/                 Pruebas automatizadas
```

## Licencia

MIT. Podés usarla, copiarla y compartirla libremente.
