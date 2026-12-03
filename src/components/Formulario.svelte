<script>
  import Campo from './Campo.svelte';
  import Desplegable from './Desplegable.svelte';
  import { estado, CASOS } from '../lib/estado.svelte.js';
  import { ETIQUETAS } from '../lib/analisis.js';

  const f = estado.form;
  const marca = () => { estado.modificado = true; };
  const err = (k) => estado.analisis.estado === 'error' && estado.analisis.campo === k;
  const caso = $derived(CASOS[estado.caso]);

  // Ayuda de cada dato (se ve al pasar el mouse por el ícono «i»).
  const AYUDA = {
    m: 'Masa del vehículo con ocupantes y carga.',
    lim: 'Velocidad máxima permitida en la vía por la que circulaba.',
    dPre: 'Largo de la huella de frenado antes del punto de impacto. 0 si no frenó.',
    dPost: 'Distancia del punto de impacto a la posición final, medida al centro del vehículo.',
    theta: 'Dirección de salida tras el choque, desde +X en sentido antihorario (90° = +Y).',
    mu: 'Qué tan adherente es el pavimento. Se da un rango y el programa entrega una banda de velocidades.',
    decl: 'Velocidad que el conductor dice que llevaba al empezar a frenar. Es opcional.',
  };
  const v = (x, u = '') => (x === null || x === undefined || x === '' ? '—' : `${x}${u}`);
  const resumenVehiculo = (id) => `${v(f[`m${id}`], ' kg')} · frenó ${v(f[`dPre${id}`], ' m')} · deslizó ${v(f[`dPost${id}`], ' m')} · ${v(f[`theta${id}`], '°')}`;
  const resumenSuperficie = $derived(`μ entre ${v(f.muMin)} y ${v(f.muMax)}`);
  const resumenDeclaracion = $derived(
    f.vDeclA === null || f.vDeclA === undefined || f.vDeclA === ''
      ? 'Opcional: ninguna ingresada'
      : `A dice ${v(f.vDeclA)} km/h · B dice ${v(f.vDeclB)} km/h`
  );
</script>

<aside class="evidencia" aria-label="Evidencia de la escena">
  <header>
    <h2>Evidencia de la escena</h2>
    <p>Lo que el perito midió en el pavimento.</p>
  </header>

  <div class="casos" role="group" aria-label="Caso cargado">
    {#each Object.entries(CASOS) as [clave, c]}
      <button class:on={estado.caso === clave} aria-pressed={estado.caso === clave} onclick={() => estado.cargar(clave)}>
        <b>{c.nombre}</b><small>{c.subtitulo}</small>
      </button>
    {/each}
  </div>
  <p class="desc">{caso.descripcion}{#if estado.caso === 'prueba' && estado.modificado} <button class="reset" onclick={() => estado.cargar('prueba')}>Restablecer el caso</button>{/if}</p>
  {#if estado.caso === 'propio'}
    <div class="acciones">
      <button class="quitar" onclick={() => estado.usarEjemploComoBase()}>Partir de datos de ejemplo</button>
      <button class="quitar" onclick={() => estado.borrarPropio()}>Borrar todo</button>
    </div>
  {/if}

  {#each ['A', 'B'] as id}
    {@const c = id === 'A' ? 'var(--A)' : 'var(--B)'}
    <div class="grupo veh {id === 'A' ? 'a' : 'b'}">
      <Desplegable titulo="Vehículo {id}" marca={id} resumen={resumenVehiculo(id)}>
        <p class="dir">Avanza hacia {id === 'A' ? '+X' : '+Y'} antes del choque.</p>
        <div class="par">
          <Campo etiqueta="Masa m<sub>{id}</sub>" unidad="kg" bind:valor={f[`m${id}`]} min={800} max={3500} step={10} color={c} ayuda={AYUDA.m} error={err(`m${id}`)} oninput={marca} />
          <Campo etiqueta="Límite de la vía" unidad="km/h" bind:valor={f[`vLim${id}`]} min={30} max={120} step={5} color={c} ayuda={AYUDA.lim} error={err(`vLim${id}`)} oninput={marca} />
        </div>
        <div class="par">
          <Campo etiqueta="Frenó d<sub>pre</sub>" unidad="m" bind:valor={f[`dPre${id}`]} min={0} max={50} step={0.1} color={c} ayuda={AYUDA.dPre} error={err(`dPre${id}`)} oninput={marca} />
          <Campo etiqueta="Deslizó d<sub>post</sub>" unidad="m" bind:valor={f[`dPost${id}`]} min={0} max={50} step={0.1} color={c} ayuda={AYUDA.dPost} error={err(`dPost${id}`)} oninput={marca} />
        </div>
        <Campo etiqueta="Ángulo de salida θ<sub>{id}</sub>" unidad="°" bind:valor={f[`theta${id}`]} min={0} max={360} step={1} color={c} ayuda={AYUDA.theta} error={err(`theta${id}`)} oninput={marca} />
      </Desplegable>
    </div>
  {/each}

  <div class="grupo">
    <Desplegable titulo="Superficie" resumen={resumenSuperficie}>
      <div class="par">
        <Campo etiqueta="μ mínimo" bind:valor={f.muMin} min={0.4} max={0.9} step={0.01} ayuda={AYUDA.mu} error={err('muMin')} oninput={marca} />
        <Campo etiqueta="μ máximo" bind:valor={f.muMax} min={0.4} max={0.9} step={0.01} ayuda={AYUDA.mu} error={err('muMax')} oninput={marca} />
      </div>
    </Desplegable>
  </div>

  <div class="grupo">
    <Desplegable titulo="Lo que declaran los conductores" resumen={resumenDeclaracion}>
      <div class="par">
        <Campo etiqueta="Dice A" unidad="km/h" bind:valor={f.vDeclA} min={0} max={250} step={1} color="var(--A)" ayuda={AYUDA.decl} error={err('vDeclA')} oninput={marca} />
        <Campo etiqueta="Dice B" unidad="km/h" bind:valor={f.vDeclB} min={0} max={250} step={1} color="var(--B)" ayuda={AYUDA.decl} error={err('vDeclB')} oninput={marca} />
      </div>
      <button class="quitar" onclick={() => { f.vDeclA = null; f.vDeclB = null; marca(); }}>Quitar declaraciones</button>
    </Desplegable>
  </div>

  <div class="estado" role="status" aria-live="polite" class:ok={estado.analisis.estado === 'ok'} class:mal={estado.analisis.estado !== 'ok'}>
    {#if estado.analisis.estado === 'ok'}
      <span class="ico" aria-hidden="true">✓</span> Datos válidos. Reconstrucción calculada.
    {:else}
      <span class="ico" aria-hidden="true">!</span> {estado.analisis.mensaje}
    {/if}
  </div>
</aside>

<style>
  .evidencia { background: var(--hoja); border: 1px solid var(--tinta); border-top-width: 4px; border-radius: 3px; padding: 16px; display: grid; gap: 12px; }
  header h2 { margin: 0; font: 800 24px/1.1 var(--f-ui); font-stretch: 75%; }
  header p { margin: 2px 0 0; font: 400 14px var(--f-texto); color: var(--tinta-2); }
  .casos { display: grid; grid-template-columns: 1fr 1fr; border: 1px solid var(--tinta); border-radius: 3px; overflow: hidden; }
  .casos button { display: grid; gap: 1px; text-align: left; padding: 8px 10px; border: 0; background: transparent; color: var(--tinta); cursor: pointer; }
  .casos button + button { border-left: 1px solid var(--tinta); }
  .casos button b { font: 700 14px var(--f-ui); }
  .casos button small { color: var(--tinta-2); font-size: 12px; }
  .casos button.on { background: var(--tinta); color: var(--papel); }
  .casos button.on small { color: #aebbb4; }
  .acciones { display: flex; flex-wrap: wrap; gap: 8px; margin-top: -6px; }
  .desc { margin: 0; font: 400 14px/1.55 var(--f-texto); color: var(--tinta-2); }
  .reset { margin-left: .5em; background: none; border: 0; color: var(--B); cursor: pointer; font: 600 13px var(--f-ui); padding: 0; text-decoration: underline; }
  .grupo :global(.desp) { padding: 12px 14px; background: #fff; border: 1px solid var(--rejilla); }
  .veh :global(.desp) { border-left-width: 4px; }
  .veh.a :global(.desp) { border-left-color: var(--A); } .veh.b :global(.desp) { border-left-color: var(--B); }
  .veh.a :global(.marca) { background: var(--A); } .veh.b :global(.marca) { background: var(--B); }
  .grupo :global(.tit) { font-size: 18px; }
  .grupo :global(.cab) { flex-wrap: nowrap; align-items: center; }
  .grupo :global(.textos) { display: grid; gap: 2px; flex: 1; min-width: 0; }
  .grupo :global(.res) { font: 500 12px var(--f-ui); }
  /* margen para que el control del último deslizador no quede recortado por el borde que anima la altura */
  .grupo :global(.interior) { display: grid; gap: 12px; padding-left: 2px; padding-right: 2px; padding-bottom: 6px; }
  .dir { margin: 0; font: italic 400 13px var(--f-texto); color: var(--tinta-2); }
  .par { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; align-items: end; }
  .quitar { justify-self: start; background: none; border: 1px solid var(--regla); color: var(--tinta-2); border-radius: 3px; padding: 5px 10px; font: 500 13px var(--f-ui); cursor: pointer; }
  .quitar:hover { color: var(--tinta); border-color: var(--tinta); }
  .estado { position: sticky; bottom: 0; z-index: 2; box-shadow: 0 -6px 12px rgba(241, 244, 239, 0.9); display: flex; gap: 8px; align-items: flex-start; padding: 9px 12px; font-size: 14px; line-height: 1.4; background: var(--hundido); border-left: 5px solid var(--ok); }
  .estado.mal { border-left-color: var(--bad); }
  .ico { font-weight: 800; color: var(--ok); } .mal .ico { color: var(--bad); }
</style>
