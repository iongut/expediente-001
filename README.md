# Expediente 001 · La última visita

Demo jugable (capítulo 01, ~15 min) de una aventura gráfica de investigación policial:
pixel art en vista isométrica (figuras altas y paleta apagada) y puzles mixtos (objetos + deducción).

## Cómo jugar
- **Doble clic en `Expediente001.html`**: todo el juego en un único archivo, sin instalar nada.
- `index.html` es la versión de desarrollo (carga `css/` y `js/` por separado).

Controles: WASD/flechas o clic para moverte · E/Espacio o clic para examinar ·
1-5 para seleccionar objetos (luego clic sobre algo para usarlo, o sobre otro objeto para combinar) ·
N tablero de corcho (arrastra un hilo de chincheta a tarjeta para deducir) · H pista (pídela dos veces para más detalle) · M sonido y música.

## Estructura
| Archivo | Contenido |
|---|---|
| `js/data.js` | Narrativa: pistas, deducciones (recetas), objetos, diálogos, cinta, preguntas finales y epílogo |
| `js/game.js` | Motor: render isométrico en pixel art (400×240, rasterizado a mano y ordenado por profundidad), movimiento y colisiones, inventario, primeros planos, sombreado del bloc, tablero de corcho con hilos, acusación, música noir procedural (WebAudio) |
| `css/style.css` | Interfaz |
| `build.sh` | Regenera `Expediente001.html` (ejecutar tras cada cambio) |

Para cambiar la historia basta con editar `js/data.js` y ejecutar `./build.sh`.

## Solución
Ver `SOLUCION.md` (spoilers).
