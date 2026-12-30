# Las Tres Olas · Del naufragio a la corona

Versión 21. Solo A1 es jugable. Al completar el octavo cofre aparece la playa con la apertura de A2, Una noche en seco. Desde allí se puede consultar la bitácora o retroceder para mejorar notas.

## Cómo se guarda el viaje

Cada tema, en el orden de THEMES de src/data.js, representa un hito del CSV. Sus 800 tarjetas actuales se mantienen aunque el presupuesto del guion fuera 497. No se modifica la base de datos. El mejor resultado islandBest se guarda en la primera palabra del tema y se conserva la compatibilidad con los temas ya dominados. No cambies los identificadores, el orden de temas ni la primera palabra de cada tema sin migrar las notas.

En src/app.js, voyage calcula los tramos aprobados consecutivos a partir de checkpoints-v3 y añade los hitos consecutivos del tramo abierto con al menos dos estrellas. Repetir un tema con peor nota no retira objetos. Cada seis temas se exige un cofre con doce aciertos seguidos. El 100 % de actividades y la prueba final son indicadores distintos. Una recompensa permite pasar al siguiente reto y explica su utilidad en el relato. No hay un inventario consumible ni un segundo guardado de objetos.

## Guion y arte

Conserva el PDF y el CSV originales en privado. Para regenerar src/story.js desde la raíz usa Python 3 con las comprobaciones activadas.

```sh
python3 scripts/viaje.py "Hitos_675(1).csv"
node scripts/test-viaje.mjs
```

El importador comprueba la numeración, las 75 escenas y los 48 objetos distintos de A1. Exporta únicamente los hitos 1–48 y la apertura del 49. El cierre de la playa viene del PDF, página impresa 08, en renderCheckpointSession. Los capítulos empiezan en 1, 10, 19, 28, 37 y 46. La bitácora conserva las escenas ya vividas y el encabezado sigue el capítulo del próximo reto.

| Tramo | Hitos | Bitácora WebP | Cambio visible |
|---|---|---|---|
| 1 | 1–6 | scene0 | Mano, tabla, cabo, balsa y bote |
| 2 | 7–12 | scene1 | Remo y rescate |
| 3 | 13–18 | scene2 | Pesca y Miga |
| 4 | 19–24 | scene3 | Mástil y vela |
| 5 | 25–30 | scene4 | Boya y campana |
| 6 | 31–36 | scene5 | Farol y navegación nocturna |
| 7 | 37–42 | scene6 | Tormenta y reparaciones |
| 8 | 43–48 | scene7 | Canal entre arrecifes |
| Llegada | Tras el cofre 8 | scene8 | Playa, primera tabla y bosque |

Las ilustraciones de voyage/ se consultan en la bitácora. El marcador de src/atlas.js dibuja el equipo ya ganado en canvas. Los símbolos de los hitos se asignan por posición en src/app.js. styles.css controla el oleaje, los colores y el movimiento reducido. Al cambiar recursos actualiza ASSETS y la versión de caché en sw.js.

## Ampliación prevista

| Etapa | Globales | Entradas previstas | Evolución |
|---|---|---|---|
| A2 | 49–126 | 803 | Refugio, fuego, Valdebrasa y salida hacia la ciudad |
| B1 | 127–232 | 1100 | Altaclara, comercio y baronía |
| B2 | 233–415 | 1897 | Castillo en ruinas, tierras y regencia |
| C1 | 416–675 | 2693 | Cinco sellos, castillo y coronación |

1. Incorporar el vocabulario validado de cada etapa, con identificadores estables y únicos, artículos, ejemplos traducidos, fotos y ejercicios. Las cifras del guion son estimaciones. Asignar explícitamente cada tema a su número global.
2. Ampliar el corte del importador y añadir escenas, iconos y objetos por etapa. Separar el nivel seleccionado de CURRENT_LEVEL. Filtrar THEMES, el porcentaje, la memoria y las pruebas por etapa. Mantener el repaso de lo anterior.
3. Definir los tramos dentro de cada etapa. A2 tiene 13 de seis. En las siguientes etapas admitir grupos finales más cortos o redistribuirlos. Sustituir las posiciones fijas de seis y los límites 48 y 8 en app.js por la configuración de cada etapa. Conservar checkpoint-1 a checkpoint-8 de A1 y usar claves nuevas por etapa para los siguientes cofres. Revisar la sincronización de esas claves en cloud.js.
4. Cambiar el marcador por un campamento que crece en A2, un puesto y un barrio en B1, una fortaleza en B2 y los sellos en C1. Mantener la tabla hasta el banco de la playa y la astilla de la corona. Preparar fondos horizontales con el motivo cerca del centro, comprimir a WebP y cargar las etapas futuras bajo demanda.
5. Ampliar las pruebas con cada frontera. Verificar invitado y cuenta por separado, recarga, sincronización entre dispositivos, intentos fallidos, retroceso, vista móvil, movimiento reducido y arranque sin red tras instalar la caché. El test incluido simula el estado en memoria con Node 24 y comprueba el dibujo con un contexto simulado. No escribe datos de usuarios.

## Mapa cenital de la versión 21

El fondo es un canvas fijo de pantalla completa. src/ocean.js calcula el color y el relieve del lecho en función de los hitos ya obtenidos en el tramo visitado. Los valores 0 a 48 representan el océano. El valor 49 es la playa, solo tras la última prueba. La superficie se anima por separado con reflejos, peces y espuma. Al salir del mapa se cancelan los fotogramas y el observador de tamaño. El modo de movimiento reducido mantiene la vista estática.

En src/atlas.js la función crossing genera los puntos de la curva tanto para el recorrido punteado como para los fotogramas del barco. El barco se dibuja en un canvas independiente a partir del número de recompensas. El avance se reproduce al volver al mapa con un desbloqueo nuevo. Al repetir un nivel o redimensionar la ventana se sitúa directamente en su posición. La llegada usa la animación landfall de styles.css. No se guarda una segunda posición en el navegador.
