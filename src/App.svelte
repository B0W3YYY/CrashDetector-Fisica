<script>
  import { onMount, untrack } from 'svelte';
  import { estado, reproductor, CASOS } from './lib/estado.svelte.js';
  import Formulario from './components/Formulario.svelte';
  import Dictamen from './components/Dictamen.svelte';
  import Contraste from './components/Contraste.svelte';
  import Controles from './components/Controles.svelte';
  import Escena from './components/Escena.svelte';
  import GraficaTiempo from './components/GraficaTiempo.svelte';
  import BandaIncertidumbre from './components/BandaIncertidumbre.svelte';
  import DiagramaMomento from './components/DiagramaMomento.svelte';
  import Energia from './components/Energia.svelte';
  import Pasos from './components/Pasos.svelte';
  import Calidad from './components/Calidad.svelte';
  import Incertidumbre from './components/Incertidumbre.svelte';
  import Desplegable from './components/Desplegable.svelte';
  import Diagnostico from './components/Diagnostico.svelte';
  import { curvaMuRigida, sugerirAngulos } from './physics/reconstruccion.js';
  import { medirIncertidumbre } from './lib/analisis.js';
  import { num, pieEscenaDeclarada } from './physics/informe.js';
  import { CASO_PRUEBA } from './physics/casoPrueba.js';

  const a = $derived(estado.analisis);
  let modo = $state('lado'); // 'lado' | 'superpuesto'
  let altoCab = $state(60); // alto de la cabecera fija: la barra de reproducción se pega justo debajo

  // Cada cambio de datos reinicia el reloj de la animación.
  $effect(() => {
    if (a.estado === 'ok') untrack(() => reproductor.configurar(a.tIni, a.tMax, a.par.T));
  });

  // Cálculos lentos en segundo plano: la curva rapidez–μ con giro, la incertidumbre de las mediciones
  // y las sugerencias de ángulos.
  let curvaRigida = $state(null);
  let medicion = $state(undefined); // undefined = calculando; null = no se pudo calcular
  let sugerencia = $state(null);
  let buscando = $state(false);
  $effect(() => {
    curvaRigida = null; medicion = undefined; sugerencia = null; buscando = false;
    if (a.estado !== 'ok' && a.estado !== 'imposible') return;
    const e = a.e, valido = a.estado === 'ok' && a.rec.valido, actual = a;
    let vivo = true;
    const id = setTimeout(async () => {
      if (!vivo) return;
      if (valido) {
        curvaRigida = curvaMuRigida(e);
        if (vivo) medicion = medirIncertidumbre(actual);
      }
      else {
        buscando = true;
        const s = await sugerirAngulos(e, (e.muMin + e.muMax) / 2);
        if (vivo) { sugerencia = s; buscando = false; }
      }
    }, 250);
    return () => { vivo = false; clearTimeout(id); };
  });

  onMount(() => {
    const id = setTimeout(() => { if (estado.analisis.estado === 'ok') reproductor.reproducir(); }, 1100);
    return () => clearTimeout(id);
  });

  const masas = $derived(a.estado === 'ok' ? { A: a.e.mA, B: a.e.mB } : { A: 1, B: 1 });
  const limites = $derived(a.estado === 'ok' ? { A: a.e.vLimA * 3.6, B: a.e.vLimB * 3.6 } : { A: 50, B: 50 });
  const pieEv = $derived(a.estado === 'ok' && !a.rec.valido ? { negrita: 'Esta simulación no es física.', texto: ' Es el mejor intento, sin giro, con datos que no describen un choque posible; no la use como prueba.', alerta: true } : null);
  const pieDecl = $derived(a.estado === 'ok' && a.cmp ? pieEscenaDeclarada(a.cmp, a.simDecl) : null);

  const COL = { A: '#c2410c', B: '#1d5fa8', S: '#16212b', X: '#1e7a4c', Y: '#7a3fb0' };
  const serieRapidez = [
    { nombre: 'Vehículo A', color: COL.A, valor: (m) => m.vA * 3.6 },
    { nombre: 'Vehículo B', color: COL.B, valor: (m) => m.vB * 3.6 },
  ];
  const serieEnergia = [
    { nombre: 'Vehículo A', color: COL.A, valor: (m) => m.ekA / 1000 },
    { nombre: 'Vehículo B', color: COL.B, valor: (m) => m.ekB / 1000 },
    { nombre: 'Sistema', color: COL.S, valor: (m) => (m.ekA + m.ekB) / 1000 },
  ];
  const serieMomento = [
    { nombre: 'Σpₓ', color: COL.X, valor: (m) => (m.pxA + m.pxB) / 1000 },
    { nombre: 'Σpᵧ', color: COL.Y, valor: (m) => (m.pyA + m.pyB) / 1000 },
    { nombre: '|Σp|', color: COL.S, valor: (m) => Math.hypot(m.pxA + m.pxB, m.pyA + m.pyB) / 1000, punteada: true },
  ];
  const f0 = (v) => num(v, 0);
  // resumen del cuadro «Respuesta conocida» cuando está cerrado
  const aciertoPrueba = $derived.by(() => {
    if (a.estado !== 'ok') return '';
    const dentro = ['A', 'B'].filter((id) => {
      const v = CASO_PRUEBA.verdad[`v0${id}`] * 3.6, d = a.dict.find((x) => x.id === id);
      return v >= d.v0.min - 0.1 && v <= d.v0.max + 0.1;
    });
    return dentro.length === 2 ? 'El programa acertó las dos velocidades reales' : `Velocidades reales dentro de la banda: ${dentro.join(' y ') || 'ninguna'}`;
  });
</script>

<header class="cabecera" bind:offsetHeight={altoCab}>
  <div class="marca">
    <svg viewBox="0 0 40 36" width="34" height="31" aria-hidden="true"><path d="M20 2 L38 34 H2 Z" fill="#f2c200"/><text x="20" y="29" text-anchor="middle" font-family="Archivo Variable, sans-serif" font-weight="800" font-size="17" fill="#16212b">1</text></svg>
    <h1>CrashDetector</h1>
    <p>Reconstructor forense de accidentes de tránsito</p>
  </div>
  <div class="expediente">
    Informe de peritaje
    <b>{CASOS[estado.caso].nombre}{estado.caso === 'prueba' && estado.modificado ? ' (modificado)' : ''}</b>
  </div>
  <button class="imprimir" onclick={() => window.print()}>Imprimir informe</button>
</header>

<main class="layout" style:--alto-cab="{altoCab}px">
  <div class="lateral"><Formulario /></div>

  <div class="contenido">
    {#if a.estado !== 'ok'}
      <section class="plano aviso">
        <h2>{a.estado === 'vacio' ? 'Su propio caso' : a.estado === 'insuficiente' ? 'Datos insuficientes' : a.estado === 'imposible' ? 'Estos datos no describen un choque posible' : 'Revise la evidencia'}</h2>
        <p>{a.mensaje}</p>
        {#if a.estado === 'imposible'}
          <p class="sug-aviso">
            {#if buscando}Buscando ángulos de salida cercanos que sí serían posibles…
            {:else if sugerencia && (sugerencia.thetaA !== null || sugerencia.thetaB !== null)}<b>Ángulos cercanos que sí serían posibles</b> (cambiando uno solo, aproximado):
              {#if sugerencia.thetaA !== null}θA = {num(sugerencia.thetaA, 0)}° (hoy {num((a.e.thetaA * 180) / Math.PI, 0)}°){/if}{#if sugerencia.thetaA !== null && sugerencia.thetaB !== null}; {/if}{#if sugerencia.thetaB !== null}θB = {num(sugerencia.thetaB, 0)}° (hoy {num((a.e.thetaB * 180) / Math.PI, 0)}°){/if}.
            {:else if sugerencia}No hay un ángulo cercano que lo arregle por sí solo: revise más de un dato.{/if}
          </p>
        {/if}
      </section>
    {:else}
      <Diagnostico {a} {sugerencia} {buscando} />

      <section class="lamina">
        <h2>Dictamen pericial</h2>
        <Dictamen {a} />
        {#if a.cmp}<Contraste {a} />{/if}
        {#if estado.caso === 'prueba' && !estado.modificado}
          <div class="conocida">
            <Desplegable titulo="Respuesta conocida de este caso de prueba" resumen={aciertoPrueba} nivel="simple">
            <p>Las velocidades reales se eligieron antes de simular el choque. El programa solo recibió las marcas y las posiciones finales.</p>
            <div class="rejilla-conocida">
              {#each ['A', 'B'] as id}
                {@const v = CASO_PRUEBA.verdad[`v0${id}`] * 3.6}
                {@const d = a.dict.find((x) => x.id === id)}
                {@const dentro = v >= d.v0.min - 0.1 && v <= d.v0.max + 0.1}
                <div>
                  <span class="letra {id === 'A' ? 'a' : 'b'}">{id}</span>
                  <span>Real: <b>{f0(v)} km/h</b></span>
                  <span>Reconstruido: <b>{f0(d.v0.min)} a {f0(d.v0.max)} km/h</b></span>
                  <span class="chk" class:ok={dentro}>{dentro ? 'Dentro de la banda' : 'Fuera de la banda'}</span>
                </div>
              {/each}
              <div class="mu"><span>μ real: <b>{num(CASO_PRUEBA.verdad.muReal, 2)}</b></span><span>Energía disipada real: <b>{num(CASO_PRUEBA.verdad.porcentajeDisipado, 1)} %</b></span><span>Reconstruida: <b>{num(a.inc.nominal.porcentajeDisipadoChoque, 1)} %</b></span></div>
            </div>
            </Desplegable>
          </div>
        {/if}
      </section>

      <section class="lamina">
        <h2>Reconstrucción hacia adelante <em>la verificación del peritaje</em></h2>
        <p class="lead">Se repite el choque con las velocidades calculadas. Si los carros terminan en las posiciones medidas (2 y 3), el cálculo es correcto.</p>
        <div class="verif" class:ok={a.verif.ok}>
          <b>Verificación:</b> el centro de masa de A termina a {num(a.verif.errorFinalA * 1000, 3)} mm y el de B a {num(a.verif.errorFinalB * 1000, 3)} mm de la posición medida.{#if !a.rec.valido} <b>Pero esta simulación no es física</b>: los cuerpos se traspasan (resaltados en rojo).{/if}
        </div>

        <Controles>
          {#if a.decl && a.simDecl}
            <div class="modos" role="group" aria-label="Modo de comparación">
              <button class:on={modo === 'lado'} onclick={() => (modo = 'lado')}>Lado a lado</button>
              <button class:on={modo === 'superpuesto'} onclick={() => (modo = 'superpuesto')}>Superpuestas</button>
            </div>
          {/if}
        </Controles>

        {#if a.decl && !a.simDecl}
          <p class="lead">No se puede contrastar a los conductores: con estos datos de la escena no existe un choque posible contra el cual compararlos.</p>
        {/if}

        {#if a.decl && a.simDecl && modo === 'lado'}
          <div class="escenas">
            <Escena sim={a.sim} finales={a.finales} impacto={a.impacto} extension={a.extension} alcance={a.alcance} {reproductor} {masas} {limites}
              pie={pieEv} titulo="Lo que ocurrió, según la evidencia" tono="ev" />
            <Escena sim={a.simDecl} finales={a.finales} impacto={a.impacto} marcasRef={a.sim} extension={a.extension} alcance={a.alcance} {reproductor} {masas} {limites}
              hayChoque={a.simDecl.colision} pie={pieDecl} comparar titulo="Si fuera cierto lo que declaran los conductores" tono="decl" />
          </div>
        {:else}
          <div class="escenas una">
            <Escena sim={a.sim} fantasma={a.decl && a.simDecl ? a.simDecl : null} finales={a.finales} impacto={a.impacto} extension={a.extension} alcance={a.alcance} {reproductor} {masas} {limites}
              pie={pieEv} titulo={a.decl && a.simDecl ? 'Evidencia y, en transparencia, la declaración' : 'Lo que ocurrió, según la evidencia'} tono="ev" />
          </div>
        {/if}

        <ul class="clave">
          <li><span class="tienda">1</span>Punto de contacto entre los vehículos</li>
          {#if !a.rec.valido}<li><span class="rojo"></span>Rojo: los cuerpos se traspasan (imposible)</li>{/if}
          <li><span class="tienda">2</span>Posición final medida de A</li>
          <li><span class="tienda">3</span>Posición final medida de B</li>
          <li><span class="trazo"></span>Trayectoria prevista</li>
          <li><span class="trazo h"></span>Huella de frenado (con su longitud en metros)</li>
          <li><span class="cm" aria-hidden="true"></span>Centro de masa de cada vehículo; ⊕ el del sistema</li>
        </ul>
      </section>

      <section class="lamina">
        <h2>Gráficas de la reconstrucción</h2>
        <div class="rejilla-graf">
          <div class="plano"><Desplegable titulo="Rapidez de cada vehículo" nivel="simple"><GraficaTiempo mostrarTitulo={false} titulo="Rapidez de cada vehículo" ejeY="Rapidez (km/h)" series={serieRapidez} ev={a.graf.ev} decl={a.graf.decl}
            tImpacto={a.par.T} tIni={a.tIni} tMax={a.tMax} {reproductor} formato={(v) => num(v, 1)} /></Desplegable></div>
          <div class="plano"><Desplegable titulo="Energía cinética" nivel="simple"><GraficaTiempo mostrarTitulo={false} titulo="Energía cinética" ejeY="Energía (kJ)" series={serieEnergia} ev={a.graf.ev} decl={a.graf.decl}
            tImpacto={a.par.T} tIni={a.tIni} tMax={a.tMax} {reproductor} formato={(v) => num(v, 1)}
            nota="La caída en el impacto es la energía que deforma los carros." /></Desplegable></div>
          <div class="plano"><Desplegable titulo="Momento total del sistema" nivel="simple"><GraficaTiempo mostrarTitulo={false} titulo="Momento total del sistema" ejeY="Σp (10³ kg·m/s)" series={serieMomento} ev={a.graf.ev} decl={a.graf.decl}
            tImpacto={a.par.T} tIni={a.tIni} tMax={a.tMax} {reproductor} formato={(v) => num(v, 1)}
            nota="En el impacto no salta: el momento se conserva." /></Desplegable></div>
          <div class="plano"><Desplegable titulo="Banda de incertidumbre según la fricción μ" nivel="simple"><BandaIncertidumbre mostrarTitulo={false} curva={curvaRigida ?? a.curva} e={a.e} inc={a.inc} decl={a.decl} /></Desplegable></div>
        </div>
      </section>

      <section class="lamina">
        <h2>Detalles del análisis <em>ábralos para ver cada cálculo</em></h2>
        <div class="lista-detalles">
          {#if a.rec.valido && medicion !== null}
            <Desplegable nivel="fila" marca="±" titulo="Incertidumbre de las mediciones"
              resumen={medicion ? `Masas, distancias y ángulos: ± ${num(medicion.rss.A * 3.6, 1)} km/h en A y ± ${num(medicion.rss.B * 3.6, 1)} km/h en B` : 'Masas, distancias y ángulos'}>
              {#if medicion}<Incertidumbre m={medicion} />{:else}<p class="calculando">Calculando el efecto de cada medición…</p>{/if}
            </Desplegable>
          {/if}
          <Desplegable nivel="fila" marca="p" titulo="Conservación del momento en el impacto" resumen="El momento total es el mismo antes y después del choque">
            <DiagramaMomento e={a.e} r={a.inc.nominal} />
          </Desplegable>
          <Desplegable nivel="fila" marca="E" titulo="Tipo de colisión y energía disipada"
            resumen={`${a.inc.nominal.clasificacion}: se disipó el ${num(a.inc.nominal.porcentajeDisipadoChoque, 0)} % de la energía del impacto`}>
            <Energia r={a.inc.nominal} />
          </Desplegable>
          <Desplegable nivel="fila" marca="=" titulo="Razonamiento paso a paso" resumen={`${a.pasos.length} pasos, cada uno con fórmula, sustitución y resultado`}>
            <Pasos pasos={a.pasos} />
          </Desplegable>
          <Desplegable nivel="fila" marca="✓" titulo="Qué tan confiables son las conclusiones" resumen={`${a.calidad.aprobados} de ${a.calidad.total} controles físicos aprobados`}>
            <Calidad c={a.calidad} />
          </Desplegable>
        </div>
      </section>

      <footer class="pie">
        <p>Proyecto educativo de Física I, CENFOTEC. No sustituye un peritaje oficial.</p>
      </footer>
    {/if}
  </div>
</main>
