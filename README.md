# CrashDetector

**Reconstructor forense de accidentes de tránsito** — Proyecto de simulación, FUN-18 Física I, Universidad CENFOTEC (III C 2026).

Grupo B: Kai Leiva Chavarría, Josué Morales Quirós, Paz Naranjo Bonilla, Braden

Simulación educativa que reconstruye la rapidez de dos vehículos que chocan en una intersección. A partir de las masas,
las marcas de frenado, las distancias de deslizamiento, los ángulos de salida y el coeficiente de fricción, el motor
trabaja hacia atrás (trabajo de la fricción + conservación del momento lineal en 2D) para estimar la rapidez antes del
impacto, y luego simula hacia adelante para verificar que se reproduce la evidencia.

> Los resultados son estimaciones basadas en el modelo y no constituyen un dictamen pericial.

- **Aplicación desplegada:** https://crash-detector.netlify.app
- **Repositorio:** https://github.com/B0W3YYY/CrashDetector-Fisica

## Requisitos

- Node.js 18 o superior (probado con Node 22).
- La **física** (`src/physics`, pruebas y script headless) no tiene dependencias: usa solo módulos nativos de Node.
- La **interfaz** usa Vite + Svelte 5 + PixiJS 8 + D3 (se instalan con `npm install`; las tipografías van empaquetadas, no se carga nada desde CDN).

## Comandos

| Acción | Comando |
|---|---|
| Instalar dependencias | `npm install` |
| Abrir la app en desarrollo | `npm run dev` → <http://localhost:5173> |
| Compilar para producción | `npm run build` → carpeta `dist/` |
| Probar la compilación | `npm run preview` |
| Correr las pruebas | `npm test` |
| Ejecución headless (CSV) | `npm run simulate` → crea `output/simulacion.csv` |

## Qué hace la aplicación

| Requisito de la consigna | Dónde está |
|---|---|
| Formulario de evidencia (masas, marcas, μ, ángulos, rango de μ) | `src/components/Formulario.svelte` |
| Reconstrucción hacia atrás (fricción → momento 2D → v₀) | `src/physics/crash.js` |
| Dictamen legible «A circulaba a 78 ± 4 km/h en una vía de 50 km/h» | `Dictamen.svelte`, `src/physics/informe.js` |
| Razonamiento paso a paso, auditable | `Pasos.svelte` (8 pasos con fórmula → sustitución → resultado) |
| Simulación hacia adelante que debe terminar en las posiciones de la evidencia | `Escena.svelte` (PixiJS) + `verificarReconstruccion` |
| Banda de incertidumbre en función del rango de μ | `BandaIncertidumbre.svelte` (curva v(μ) continua) |
| Incertidumbre en masas, distancias y ángulos (pendiente del Avance 2) | `src/physics/incertidumbre.js`, `Incertidumbre.svelte` |
| Clasificación del choque y fracción de energía disipada | `Energia.svelte` |
| Diagrama vectorial de momento (antes/después, 2 componentes, escala 1:1) | `DiagramaMomento.svelte` |
| Energía y rapidez vs tiempo | `GraficaTiempo.svelte` |
| Pestaña **Ejemplo de prueba**: caso precargado con respuesta conocida | `src/physics/casoPrueba.js`, `src/lib/estado.svelte.js` |
| Pestaña **Su propio caso**: el usuario ingresa su evidencia y obtiene el informe completo | `Formulario.svelte`, `src/lib/estado.svelte.js` |

### Pestañas del formulario

El formulario tiene dos pestañas. En las dos el informe muestra las mismas secciones: dictamen pericial, contraste con
las declaraciones (quién tiene razón), reconstrucción hacia adelante, gráficas de la reconstrucción, conservación del
momento en el impacto, tipo de colisión y energía disipada, razonamiento paso a paso y confiabilidad de las conclusiones.

| Pestaña | Qué carga | Para qué sirve |
|---|---|---|
| **Ejemplo de prueba** (velocidades reales conocidas) | `CASO_PRUEBA`: evidencia generada hacia adelante a partir de velocidades elegidas | Comprobar que el programa acierta: un cuadro compara la velocidad real con la banda reconstruida. Si se cambia un dato, el título dice «(modificado)», el cuadro se oculta y aparece «Restablecer el caso». |
| **Su propio caso** | Un formulario en blanco | Reconstruir un caso propio. La reconstrucción aparece cuando todos los datos son válidos; mientras tanto, el formulario indica qué dato falta. Las declaraciones son opcionales: si se llenan, el informe dice quién tiene razón. |

En **Su propio caso**, el botón «Partir de datos de ejemplo» carga `ESCENARIO_EJEMPLO` (el escenario del Avance 2,
con declaraciones de 40 y 30 km/h) para editarlo, y «Borrar todo» deja el formulario en blanco. Los datos se conservan
al cambiar de pestaña y volver.

### Evidencia vs declaración de los conductores

Cada conductor declara con qué rapidez iba. El software corre **dos simulaciones sincronizadas** (mismo reloj, mismo
instante de impacto): la **evidencia** (lo que reconstruye el pavimento) y la **declaración** (lo que dice el
conductor, con las mismas marcas de frenado y el mismo μ). Del choque real se deduce la **normal de contacto** y el
**factor de impulso** (restitución); esa misma ley se aplica a la versión del conductor. Se comparan en
**lado a lado** o **superpuestas** (la declaración como fantasma), y se informa:

- si la declaración cae dentro de la banda reconstruida (compatible / contradice);
- si con esa rapidez el vehículo ni siquiera llega al punto de impacto;
- a cuántos metros de la posición real terminaría cada vehículo (vectores Δ en la escena).

Propiedad verificada por prueba: **si el conductor declara exactamente la rapidez reconstruida, la simulación declarada
reproduce la evidencia con error < 1e-9 m.**

### Caso de prueba con respuesta conocida (pestaña «Ejemplo de prueba»)

`CASO_PRUEBA` se genera *hacia adelante* a partir de velocidades elegidas (A: 78 km/h, B: 52 km/h, μ real 0,72,
restitución 0,2, normal de contacto a 15°). Las marcas y posiciones se redondean como las mediría un perito (0,1 m y 1°) y **solo eso** entra al
software, que debe recuperar las velocidades: A 74–82 km/h y B 50–55 km/h (ambas contienen el valor real). Cada
conductor declara 50 km/h: A es contradicho (con 50 km/h se habría detenido antes del impacto); B es compatible y su
rango contiene el límite, por lo que el veredicto es «indeterminado».

### Cuerpo rígido con giro (v5)

El motor del Avance 2 (`crash.js`) trata cada vehículo como un punto. Eso no puede describir un choque descentrado, y
hacía que los autos se dibujaran uno encima del otro. `src/physics/rigido.js` y `reconstruccion.js` lo reemplazan en la
interfaz por un **cuerpo rígido plano**, y `crash.js` queda como primera estimación y como referencia de pruebas:

- Cada vehículo es un rectángulo de 4,5 × 1,9 m con masa e inercia I = m(L² + a²)/12, que desliza con **fricción de
  Coulomb en sus cuatro ruedas**. Sin giro se reduce exactamente al modelo de partícula (prueba incluida).
- El **momento lineal se conserva** en el impacto aunque haya giro, así que las velocidades previas siguen saliendo de la
  conservación del momento y del frenado previo, como pide la consigna. Lo que el giro cambia es la rapidez de salida:
  un cuerpo que gira desliza más lejos, y por eso, para la misma distancia medida, la rapidez real es menor.
- El impulso actúa en un punto de contacto: además de Δv = J/m produce un **impulso angular r × J** que hace girar al
  vehículo. La evidencia no fija el punto del golpe; se buscan todos los golpes posibles (los cuerpos se separan,
  0 ≤ e ≤ 1, rozamiento entre carrocerías ≤ 0,8) y se elige el que menos hace girar. Si hay un golpe central, no hay giro.
- La velocidad de salida se **corrige iterativamente** hasta que el deslizamiento con giro termine exactamente donde se
  midió, por lo que la verificación hacia adelante sigue siendo exacta (error de décimas de milímetro).
- Los cuerpos se tocan en el impacto y **un recorrido SAT comprueba que nunca se solapan**, tampoco mientras giran.
  Si el único golpe posible haría que se atravesaran después, se prueban otros golpes antes de rechazar los datos.
- Se predice la **orientación final** de cada vehículo: es comprobable contra las fotos de la escena.

Cuando los datos no admiten ningún choque posible, el programa lo dice arriba de todo, explica el motivo en números
(por ejemplo, «los puntos de contacto seguirían acercándose a x m/s»), sugiere ángulos cercanos que sí lo permitirían,
marca el dictamen como «No concluyente» y resalta en rojo cualquier solape en la animación.

Validación: un choque **con giro generado hacia adelante** con el modelo rígido se reconstruye hacia atrás recuperando las
velocidades originales con menos de 1 % de error (y el modelo de partícula no las recupera).

La versión de los conductores se muestra como **hipótesis** («si fuera cierto lo que declaran…»): si con su rapidez no
llegarían al lugar del choque, la versión es imposible porque el choque sí ocurrió.

Límites: no se modela deformación geométrica ni vuelco; la restitución y el rozamiento entre carrocerías se deducen de la
evidencia; el punto del golpe no está determinado y se elige el de menor giro (el programa muestra el rango de giros
posibles); la inercia es la de un rectángulo homogéneo.

### Visualización y diseño

El diseño es un **croquis pericial**: una hoja de levantamiento sobre papel milimetrado, con tinta azul-negra y un único
amarillo, reservado para los marcadores de evidencia. Tipografías: Archivo (rotulado técnico condensado) y Source Serif 4
(texto del dictamen), ambas empaquetadas.

- **Escala fija y 1:1.** El plano usa una sola escala metros→píxeles en X e Y y **ejes numerados en metros** con el mismo
  paso en ambos. La vista no se reajusta a cada caso: se elige el menor de tres niveles fijos (semilado de 20, 40 u 80 m,
  con retícula y barra de escala de 5, 10 o 20 m), así que un frenado de 30 m se ve más largo que uno de 8 m.
- **Tiendas de evidencia numeradas** en lugar de etiquetas de texto: 1 punto de impacto, 2 y 3 posición final medida de A y B.
  Las velocidades y límites van en la cabecera del plano y los avisos en su pie.
- Capas (se activan en los controles): trayectoria punteada, huellas de frenado (dibujadas al ocurrir), **distancias**
  (longitud de cada huella en metros), posiciones medidas, vectores de velocidad y **centro de masa** (el de cada vehículo
  con su masa en kg, y el del sistema). Por defecto se ven trayectoria, huellas, distancias, posiciones y centros de masa.
- Impacto: destello, onda expansiva, chispas, vidrios, humo y temblor, con cámara lenta opcional. El **zoom de cámara**
  tras el impacto es opcional («Seguir con la cámara») y viene apagado, porque cambia la escala aparente; con él
  encendido se ocultan los ejes numerados. Todo es función del tiempo, así que la línea de tiempo se puede arrastrar
  hacia atrás y adelante.

## Ejecución headless

`npm run simulate` corre el escenario fijo `ESCENARIO_EJEMPLO` sin interfaz con `dt = 0,01 s` e imprime en consola el
intervalo de rapideces, el balance de energía, el momento total antes y después del impacto, la incertidumbre de
medición y la banda total (μ + mediciones). El CSV tiene una fila por
paso de tiempo con estas columnas (todas en SI):

`t_s`, `xA_m`, `yA_m`, `vA_m_s`, `pxA_kg_m_s`, `pyA_kg_m_s`, `EkA_J`, las mismas para B, `px_total_kg_m_s`,
`py_total_kg_m_s`, `Ek_total_J` y `fase` (`pre` / `post` impacto). Con él se puede auditar el modelo sin abrir la
interfaz: el momento total no salta en el cambio de fase y la energía solo disminuye.

## Pruebas

`npm test` ejecuta `node --test`, que corre todos los archivos `tests/*.test.js`:

- `tests/physics.test.js` — pruebas unitarias de cada función, entradas inválidas, rangos y determinismo.
- `tests/rigido.test.js` — cuerpo rígido: equivalencia con la partícula sin giro, energía que nunca aumenta, impacto con giro y reconstrucción de un choque generado hacia adelante.
- `tests/geometria.test.js` — rectángulos, SAT y que los cuerpos nunca se solapan.
- `tests/declaracion.test.js` — versión de los conductores y su contraste con la evidencia.
- `tests/incertidumbre.test.js` — incertidumbre de las mediciones (ver «Incertidumbre de las mediciones»).
- `tests/validacion-analitica.test.js` — validación contra soluciones exactas conocidas:

| # | Escenario | Fórmula cerrada | Tolerancia |
|---|---|---|---|
| 1 | Distancia de frenado | d = v² / (2μg) | 1e-9 relativa |
| 2 | Tiempo de frenado | t = v / (μg) | un paso dt (resolución de muestreo) |
| 3 | Choque perfectamente inelástico perpendicular | u = √((mA·vA)² + (mB·vB)²) / (mA + mB) | 1e-9 relativa |
| 4 | Conservación del momento en el impacto | Σp antes = Σp después (X y Y) | 1e-9; en la simulación muestreada (mA+mB)·μ·g·dt |
| 5 | Teorema trabajo–energía | Ek inicial = W fricción previa + pérdida en choque + W fricción posterior | 1e-9 relativa |
| 6 | Sistema sin disipación durante 10 s | Ek(t) = Ek(0) | 1 % (criterio de la consigna) |
| 7 | Escalamiento con μ | v ∝ √μ | 1e-9 relativa |
| — | Casos límite | dPre = 0, vehículo detenido tras el choque, μ = 0,40 y 0,90 | 1e-9 relativa |

**Justificación de las tolerancias:** las fórmulas cerradas y el motor hacen las mismas operaciones en distinto
orden, por lo que solo difieren por redondeo de punto flotante (~1e-15); 1e-9 deja margen sin ocultar errores de
modelo, que serían del orden de 1e-2. Los eventos que la simulación solo puede ubicar entre muestras se comparan con
una tolerancia de un paso `dt` o del impulso de fricción de un paso.

## Decisiones de modelado

### Método de integración y paso de tiempo

El proyecto usa **dos estrategias**, una para cada modelo, y la elección está medida:

| Modelo | Dónde | Método | Paso | Por qué |
|---|---|---|---|---|
| Partícula (Avance 2) | `crash.js` → `simularHaciaAdelante` | **Solución exacta** de la cinemática con aceleración constante, evaluada en cada paso: s += v·dt − ½μg·dt², v −= μg·dt, y el último paso se corta en el instante exacto de parada (`avanzarFrenado`) | `dt = 0,01 s` | Con fricción de Coulomb y sin giro, la aceleración es constante (−μg) y hay solución cerrada. Integrar numéricamente solo agregaría error. El `dt` solo define cada cuánto se muestrea el CSV, no la precisión. |
| Cuerpo rígido con giro | `rigido.js` → `deslizar` | **Euler semi-implícito (simpléctico)**: primero v, ω con las fuerzas del instante, y luego x, ψ con las velocidades **ya actualizadas** | `dt = 1e-3 s` | Con giro, cada rueda tiene su propia velocidad y la fricción cambia de dirección todo el tiempo: no hay solución cerrada. |

**Por qué Euler semi-implícito y no RK4 o Euler explícito:**

- La fricción de Coulomb es **discontinua** en v = 0 (cambia de signo al detenerse). RK4 supone que la fuerza es suave
  dentro del paso. Justo en el tramo que importa (el final del deslizamiento) pierde su orden 4 y cuesta 4 evaluaciones
  de fuerza por paso en vez de 1.
- Euler semi-implícito es igual de barato que Euler explícito, pero no inyecta energía. El deslizamiento solo puede
  perder energía, y eso lo comprueba una prueba (`El deslizamiento nunca aumenta la energía mecánica`).
- La parada se detecta por energía (Ek < 0,1 J). Así se evita que la fuerza de fricción haga oscilar el vehículo
  alrededor de v = 0.

**Error medido contra la solución exacta** (deslizamiento sin giro, d = u²/(2μg), u = 10 m/s, μ = 0,72):

| dt | Error relativo | Tiempo por deslizamiento |
|---|---|---|
| 1e-2 s | 2,3 % | ~0,1 ms |
| **1e-3 s (usado)** | **0,07 %** | **~0,6 ms** |
| 1e-4 s | 0,007 % | ~4 ms |

El error baja en proporción a dt, que es el orden 1 esperado. Se eligió 1e-3 s porque el error (0,07 %, unos
5 mm en 7 m) es menor que la precisión de la cinta del perito (±0,1 m). En cambio, 1e-4 s haría la reconstrucción
unas 7 veces más lenta: la reconstrucción inversa simula decenas de deslizamientos por cada dato que cambia el usuario.

**Por qué el error del integrador no llega al dictamen:** la reconstrucción inversa (`refinar`) corrige la velocidad de
salida, iterando, hasta que el deslizamiento *simulado con el mismo integrador* termine en la posición medida, con un
residuo menor que 5e-5 m. Cualquier sesgo del método se compensa en la velocidad de salida, y la verificación hacia
adelante reproduce la evidencia con error menor que 0,5 mm.

**Estabilidad numérica:** pasos fijos (resultados deterministas y repetibles), validación de rangos antes de calcular
(`validarNumero`, `validarEscenario`), `atan2` para todos los ángulos (sin divisiones por cero en 90°), un tope de
tiempo (`tMax = 40 s`) en cada deslizamiento y un tope de 80 iteraciones en `refinar`, con aviso si no converge.

### Supuestos y dominio de validez

| Supuesto | Justificación | Fuera de este dominio el modelo falla |
|---|---|---|
| Fricción cinética de Coulomb con μ constante (0,40–0,90) | Rango de asfalto seco a mojado de la literatura de reconstrucción; la incertidumbre de μ se propaga como banda | Hielo, grava, μ que cambia a lo largo de la huella, vehículos con ABS (no dejan huella continua) |
| Superficie plana y horizontal | Intersección urbana típica | Pendientes: habría que sumar m·g·sen(α) al trabajo de la fricción |
| Choque instantáneo (impulso) | El contacto dura ~0,1 s, mucho menos que el deslizamiento (1–3 s); las fuerzas externas (fricción) son despreciables frente a la del choque, así que se conserva el momento lineal | Choques prolongados o con arrastre (un vehículo empuja al otro varios metros en contacto) |
| Las ruedas deslizan desde el impacto hasta el reposo | Lo que mide el perito son las huellas de deslizamiento | Si un vehículo sigue rodando o frenando con el motor, la rapidez queda subestimada |
| Vehículo = rectángulo rígido homogéneo de 4,5 × 1,9 m, I = m(L² + a²)/12 | Turismo mediano; la masa se reparte por igual en las 4 ruedas | Camiones, motos o vehículos con carga muy descentrada |
| Sin deformación geométrica ni vuelco | La energía de deformación aparece como energía disipada en el choque | Vuelcos y choques muy violentos donde la geometría cambia mucho |
| El punto del golpe lo elige el modelo (el de menor giro) | La evidencia no lo fija; se informa el rango de giros posibles | Si se conoce el punto real del golpe, conviene fijarlo |
| A circula en +X y B en +Y (choque perpendicular en el cruce) | Es el caso del proyecto | Choques frontales, por alcance u oblicuos con otro ángulo de llegada |

### Incertidumbre de las mediciones

Además de μ, cada medición del perito tiene un margen de error. `src/physics/incertidumbre.js` lo propaga:

- **Márgenes por defecto** (`MARGENES_MEDICION`): masa ±3 % (ficha técnica más ocupantes y carga), distancias ±0,1 m
  (cinta sobre huellas de borde difuso; el caso de prueba redondea a 0,1 m) y ángulos ±1° (transportador sobre el
  croquis; el caso de prueba redondea a 1°).
- **Método:** sensibilidad uno a uno. Cada medición se mueve ± su margen dejando las demás fijas, y se reconstruye
  con el **modelo rígido** al μ nominal. Se evalúan los dos lados porque la relación no es lineal (v₀ ∝ √d).
- **Combinación:** los errores de medición son independientes, así que se suman en cuadratura (RSS, propagación de
  primer orden de la GUM); la suma lineal se muestra como cota del peor caso. La **banda total** amplía cada extremo
  del rango de μ con ese RSS.
- **Uso pericial:** la interfaz dice si el veredicto frente al límite **se mantiene** al incluir los errores de
  medición, y resalta qué medición pesa más. Así el perito sabe qué conviene medir mejor.

En el caso de prueba, el error de medición combinado es de ±1,0 km/h para A y ±0,7 km/h para B, frente a una banda de
μ de ±4 km/h. La conclusión se mantiene, y la banda total (A 73–83 km/h, B 49–56 km/h) sigue conteniendo las
velocidades reales (78 y 52 km/h).

## Aplicación a la Ingeniería del Software

**Dónde se usa un modelo como este en la industria:**

- **Reconstrucción pericial de accidentes:** programas comerciales como PC-Crash (DSD), HVE (EDC) y Virtual CRASH hacen
  lo mismo que CrashDetector, a mayor escala. Parten de huellas de frenado, posiciones finales y masas, aplican
  conservación del momento y trabajo de la fricción, y simulan hacia adelante para verificar que se reproduce la
  escena. Sus resultados se presentan como prueba en juicios. En Costa Rica, ese peritaje lo hace la Sección de
  Ingeniería Forense del OIJ, y las aseguradoras lo usan para repartir responsabilidades.
- **Aseguradoras y flotas:** la telemetría de los vehículos (registradores de datos de evento, EDR) se cruza con
  modelos de momento para validar reclamos, y es donde un dictamen con incertidumbre explícita tiene valor económico.
- **Sistemas de seguridad activa (ADAS):** el frenado autónomo de emergencia calcula en tiempo real la distancia de
  frenado d = v²/(2μg) con una estimación de μ, que es la misma ecuación de `calcularVelocidadPorFrenado`.

**Decisiones de ingeniería de este proyecto:**

1. **Solución exacta contra integración numérica.** Donde la física tiene solución cerrada (partícula), se usa la
   solución; solo donde no la hay (giro) se integra. Eso elimina una fuente de error completa en el modelo base y deja
   el integrador solo donde es necesario.
2. **Elección del integrador y del paso por costo y beneficio medidos** (ver la tabla de error contra dt): Euler
   semi-implícito con dt = 1e-3 s. El error queda por debajo de la precisión de la medición y cada reconstrucción con
   giro tarda unos 5 ms (la tabla de incertidumbre de las mediciones, unos 30 ms, se calcula en segundo plano). RK4 no se usa porque la fricción de Coulomb es discontinua y su orden no se aprovecha.
3. **Separación de responsabilidades.** `src/physics` no conoce el DOM. `src/lib` traduce el formulario (grados, km/h)
   a SI y nunca contiene fórmulas. `src/components` solo dibuja. Por eso la misma librería alimenta la interfaz, las
   pruebas y la ejecución headless, y el motor del Avance 2 (`crash.js`) sigue intacto como referencia mientras el
   modelo rígido lo reemplaza en la interfaz.
4. **Estrategia de pruebas en capas:** pruebas unitarias por función; validación analítica contra fórmulas cerradas,
   con tolerancias justificadas por el redondeo de punto flotante; propiedades físicas (el momento se conserva, la
   energía nunca aumenta, v ∝ √μ, escalar las masas no cambia las rapideces); y un **caso con respuesta conocida**
   generado hacia adelante, que el software tiene que recuperar hacia atrás. Es la técnica de *round-trip testing*
   para problemas inversos.
5. **Funciones puras y deterministas:** la misma entrada da la misma salida, sin aleatoriedad. Eso hace que un CSV
   sea auditable y que un resultado del dictamen se pueda reproducir en un tribunal.
6. **Cálculos lentos en segundo plano:** la curva v(μ) con giro, la tabla de incertidumbre de las mediciones (16
   reconstrucciones con giro: ~30 ms típico, hasta ~0,8 s en casos difíciles) y la búsqueda de ángulos posibles corren
   250 ms después del último cambio, para que la interfaz no se congele mientras el usuario escribe.

## Librería de física

Toda la física vive en `src/physics/` (`crash.js` es el motor del Avance 2; `declaracion.js`, `informe.js` y
`casoPrueba.js` lo extienden sin modificarlo). No usa `document`, `window`, `canvas` ni `requestAnimationFrame`: si
se borran `src/components` y `src/lib`, la física y sus pruebas siguen funcionando. Las funciones son puras y deterministas (mismo estado y
mismo `dt` ⇒ misma salida; no hay aleatoriedad). Todo está en unidades SI: kg, m, s, m/s, rad, J y kg·m/s. La
interfaz convierte los ángulos de grados a radianes y los límites de km/h a m/s.

**Convención de ejes:** origen en el punto de impacto; A circula en +X y B en +Y antes del choque; los ángulos de
salida se miden desde +X en sentido antihorario.

### API pública

| Función | Recibe | Devuelve |
|---|---|---|
| `G` | — | gravedad estándar, 9,81 m/s² |
| `validarNumero(nombre, valor, min, max)` | valor y límites (`min` = −∞ y `max` = +∞ por defecto) | el valor, o lanza `Error` si no es finito o está fuera de rango |
| `calcularVelocidadPorFrenado(distancia, mu, g)` | distancia (m), μ (adim.), g (m/s²) | rapidez inicial para detenerse en esa distancia, √(2μgd) (m/s) |
| `calcularVelocidadAntesDeFrenar(vFinal, distancia, mu, g)` | rapidez final (m/s), distancia (m), μ, g (m/s²) | rapidez al inicio de la frenada, √(vf² + 2μgd) (m/s) |
| `calcularMomento2D(masa, velocidad, angulo)` | masa (kg), rapidez (m/s), ángulo (rad) | `{ px, py }` (kg·m/s) |
| `calcularEnergiaCinetica(masa, velocidad)` | masa (kg), rapidez (m/s) | ½mv² (J) |
| `reconstruirVelocidadesPreImpacto({ mA, mB, uA, uB, thetaA, thetaB })` | masas (kg), rapideces post-impacto (m/s), ángulos (rad) | `{ vA, vB }` en el impacto (m/s) |
| `calcularEnergiaDisipada(energiaAntes, energiaDespues)` | energías (J) | `{ disipada (J), porcentaje (%) }` |
| `clasificarColision(porcentajePerdido, mismoMovimientoFinal)` | % perdido, booleano | texto: `'Inconsistente (gana energía: revise los datos)'` si el % es negativo, `'Perfectamente inelástica (salen juntos)'` si salen juntos, `'Aproximadamente elástica'` si se pierde menos del 1 % o `'Inelástica'` |
| `validarEscenario(escenario)` | escenario en SI | el escenario, o lanza `Error` con mensaje legible |
| `reconstruirConMu(escenario, mu, g)` | escenario, μ, g (m/s²) | `mu` (adim.); `uA, uB, vA, vB, v0A, v0B` (m/s); `ekInicial, ekImpactoAntes, ekImpactoDespues, energiaDisipadaChoque, energiaFriccionPre, energiaFriccionPost` (J); `porcentajeDisipadoChoque` (%); `clasificacion` |
| `propagarIncertidumbre(escenario, g)` | escenario, g | `{ min, nominal, max }`: reconstrucciones con μmin, (μmin+μmax)/2 y μmax |
| `compararConLimite(vMin, vMax, limite)` | rapideces y límite (m/s) | `'excede'`, `'no excede'` o `'indeterminado'` |
| `simularHaciaAdelante(escenario, reconstruccion, dt, g, tPrevio)` | escenario, resultado de `reconstruirConMu`, dt (s, por defecto 0,01), g, tPrevio (s de marcha libre, por defecto 0,5) | `{ tImpacto (s), muestras }`; cada muestra: `t` (s), `xA, yA, xB, yB` (m), `vA, vB` (m/s), `pxA, pyA, pxB, pyB` (kg·m/s), `ekA, ekB` (J) |
| `verificarReconstruccion(escenario, simulacion, tolerancia)` | escenario, simulación, tolerancia (m, por defecto 1e-6) | `{ ok, errorFinalA, errorFinalB }` (m) |
| `ESCENARIO_EJEMPLO` | — | escenario de ejemplo en SI |

**`src/physics/incertidumbre.js`** (incertidumbre de las mediciones):

| Función | Recibe | Devuelve |
|---|---|---|
| `MARGENES_MEDICION` | — | `{ masa: 0.03 (fracción), distancia: 0.1 (m), angulo: 1° (rad) }` |
| `sensibilidadMedicion(escenario, reconstruir, margenes)` | escenario; función `e → { v0A, v0B }` a μ fijo (partícula o rígida); márgenes | `{ nominal, variables: [{ campo, tipo, margen, dA, dB (m/s), lados }], rss: { A, B }, suma: { A, B } (m/s), completa }`; lanza `Error` si la reconstrucción nominal no es posible |
| `bandaTotal(inc, sens)` | banda de μ (`{ min, max }`) y resultado de `sensibilidadMedicion` | `{ A: { min, max }, B: { min, max } }` (m/s): banda de μ ampliada con el RSS |
| `incertidumbreMedicionRigida(escenario, inc, margenes, g)` (en `reconstruccion.js`) | escenario y banda de `reconstruirConBanda` | lo mismo que `sensibilidadMedicion` más `total` (banda total), usando el modelo rígido |

En todas las funciones que reciben `g`, su valor por defecto es `G` (9,81 m/s²).

**Escenario:** `mA`, `mB` (kg, 800–3500); `dPreA`, `dPreB`, `dPostA`, `dPostB` (m, 0–50); `thetaA`, `thetaB`
(rad, 0–2π); `muMin ≤ muMax` (0,40–0,90); `vLimA`, `vLimB` (m/s, equivalentes a 30–120 km/h).

## Interfaz

- **Formulario lateral** con dos pestañas (ver «Pestañas del formulario»): los 12 parámetros de la evidencia del
  Avance 1, cada uno con campo numérico y deslizador, más la rapidez declarada por cada conductor (opcional). Los
  errores se marcan en el campo con un mensaje en lenguaje de perito.
- **Diagnóstico** arriba del informe: dice si los datos describen un choque posible, si fue central o con giro, y
  sugiere ángulos cercanos cuando los datos son imposibles.
- **Dictamen pericial** con la banda de rapidez de cada vehículo y la comparación con el límite, más el contraste con
  las declaraciones de los conductores.
- **Reconstrucción hacia adelante**: escena PixiJS a escala con reproducir/pausar, línea de tiempo arrastrable,
  velocidad 0,25×–2×, cámara lenta en el impacto, capas que se pueden mostrar u ocultar y vista lado a lado o
  superpuesta (evidencia vs declaración). Incluye la verificación: distancia entre la posición final simulada y la medida.
- **Gráficas de la reconstrucción** con ejes y unidades: rapidez, energía cinética y cantidad de movimiento vs tiempo
  (con la línea del instante de impacto), y banda de incertidumbre v(μ) contra el límite de cada vía.
- **Incertidumbre de las mediciones**: tabla con el efecto de cada medición (masas, distancias y ángulos) sobre la
  rapidez, la combinación en suma cuadrática, la banda total y si el veredicto se mantiene.
- **Conservación del momento en el impacto** (diagrama vectorial), **tipo de colisión y energía disipada**,
  **razonamiento paso a paso** y **qué tan confiables son las conclusiones** (lista de controles físicos).
- Botón **Imprimir informe**: abre la impresión del navegador con una hoja de estilos de impresión, así el informe de
  peritaje se exporta a PDF con «Guardar como PDF».

## Archivos

```
src/physics/crash.js              motor de física (Avance 2, sin cambios)
src/physics/rigido.js             cuerpo rígido con giro: deslizamiento, impacto, golpe posible y reconstrucción inversa
src/physics/reconstruccion.js     orquesta rigido.js: banda de μ, simulación de evidencia y declaración, diagnóstico
src/physics/geometria.js          rectángulos, SAT y contacto sin traspaso
src/physics/declaracion.js        colisión deducida de la evidencia + simulación de la versión del conductor (modelo de partícula)
src/physics/informe.js            dictamen, pasos auditables y controles de calidad
src/physics/incertidumbre.js      incertidumbre de masas, distancias y ángulos (sensibilidad + suma cuadrática)
src/physics/casoPrueba.js         caso con respuesta conocida (generado hacia adelante)
src/lib/                          análisis (formulario → reconstrucción) y estado reactivo (pestañas del formulario)
src/components/                   Svelte: formulario, escena PixiJS, gráficas D3, informe
tests/                            pruebas unitarias, de validación analítica y de la declaración
scripts/headless.js               ejecución sin interfaz → CSV
netlify.toml, .github/workflows   despliegue (npm run build → dist/)
```

## Estado

**Implementado:** todo lo de la consigna: formulario, reconstrucción hacia atrás, verificación hacia adelante,
banda de incertidumbre en función de μ, clasificación y energía disipada, diagrama vectorial de momento, cuatro
gráficas requeridas, dictamen con ± y paso a paso, caso de prueba con respuesta conocida y pestaña «Su propio caso» para reconstruir casos del usuario; 60 pruebas automáticas.

**Pendientes del Avance 2, ya resueltos:**

| Pendiente declarado en el Avance 2 | Cómo quedó |
|---|---|
| Informe de peritaje (dictamen) exportable a PDF | Botón «Imprimir informe» con hoja de estilos de impresión → «Guardar como PDF» |
| Gráfica de vectores de momento antes y después del impacto | `DiagramaMomento.svelte` (componentes X e Y, escala 1:1) |
| Incertidumbre en masas, distancias y ángulos | `incertidumbre.js` + sección «Incertidumbre de las mediciones» |
| Mensajes de ayuda en el formulario y escenarios precargados | Ayuda en cada campo (`Campo.svelte`); pestaña «Ejemplo de prueba» y botón «Partir de datos de ejemplo» |

**Ideas a futuro:** más escenarios precargados (choque perfectamente inelástico, vehículo detenido); pendiente de la vía;
fijar el punto del golpe cuando se conoce; deformación geométrica y vuelco de los vehículos.
