<script>
  import Campo from './Campo.svelte';
  import { estado, CASOS } from '../lib/estado.svelte.js';
  import { ETIQUETAS } from '../lib/analisis.js';

  const f = estado.form;
  const marca = () => { estado.modificado = true; };
  const err = (k) => estado.analisis.estado === 'error' && estado.analisis.campo === k;
  const caso = $derived(CASOS[estado.caso]);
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

  <fieldset class="veh a">
    <legend><span class="id">A</span>Vehículo A <small>avanza hacia +X</small></legend>
    <div class="par">
      <Campo etiqueta="Masa m<sub>A</sub>" unidad="kg" bind:valor={f.mA} min={800} max={3500} step={10} color="var(--A)" error={err('mA')} oninput={marca} />
      <Campo etiqueta="Límite de la vía" unidad="km/h" bind:valor={f.vLimA} min={30} max={120} step={5} color="var(--A)" error={err('vLimA')} oninput={marca} />
    </div>
    <Campo etiqueta="Marcas de frenado previas d<sub>pre</sub>" unidad="m" bind:valor={f.dPreA} min={0} max={50} step={0.1} color="var(--A)" error={err('dPreA')} oninput={marca} />
    <Campo etiqueta="Deslizamiento posterior d<sub>post</sub>" unidad="m" bind:valor={f.dPostA} min={0} max={50} step={0.1} color="var(--A)" error={err('dPostA')} oninput={marca} />
    <Campo etiqueta="Ángulo de salida θ<sub>A</sub>" unidad="°" bind:valor={f.thetaA} min={0} max={360} step={1} color="var(--A)" error={err('thetaA')} oninput={marca} />
  </fieldset>

  <fieldset class="veh b">
    <legend><span class="id">B</span>Vehículo B <small>avanza hacia +Y</small></legend>
    <div class="par">
      <Campo etiqueta="Masa m<sub>B</sub>" unidad="kg" bind:valor={f.mB} min={800} max={3500} step={10} color="var(--B)" error={err('mB')} oninput={marca} />
      <Campo etiqueta="Límite de la vía" unidad="km/h" bind:valor={f.vLimB} min={30} max={120} step={5} color="var(--B)" error={err('vLimB')} oninput={marca} />
    </div>
    <Campo etiqueta="Marcas de frenado previas d<sub>pre</sub>" unidad="m" bind:valor={f.dPreB} min={0} max={50} step={0.1} color="var(--B)" error={err('dPreB')} oninput={marca} />
    <Campo etiqueta="Deslizamiento posterior d<sub>post</sub>" unidad="m" bind:valor={f.dPostB} min={0} max={50} step={0.1} color="var(--B)" error={err('dPostB')} oninput={marca} />
    <Campo etiqueta="Ángulo de salida θ<sub>B</sub>" unidad="°" bind:valor={f.thetaB} min={0} max={360} step={1} color="var(--B)" error={err('thetaB')} oninput={marca} />
  </fieldset>

  <fieldset class="sup">
    <legend>Superficie <small>fricción cinética μ y su margen de error</small></legend>
    <div class="par">
      <Campo etiqueta="μ mínimo" bind:valor={f.muMin} min={0.4} max={0.9} step={0.01} error={err('muMin')} oninput={marca} />
      <Campo etiqueta="μ máximo" bind:valor={f.muMax} min={0.4} max={0.9} step={0.01} error={err('muMax')} oninput={marca} />
    </div>
    <p class="nota">El programa propaga este rango hasta las velocidades y entrega una <b>banda</b>, no un número único. El valor nominal es el promedio.</p>
  </fieldset>

  <fieldset class="decl">
    <legend>Lo que declaran los conductores <small>opcional</small></legend>
    <p class="nota">Rapidez que cada conductor dice llevar al comenzar a frenar. Se simula hacia adelante y se compara con la evidencia.</p>
    <div class="par">
      <Campo etiqueta="Dice A" unidad="km/h" bind:valor={f.vDeclA} min={0} max={250} step={1} color="var(--A)" error={err('vDeclA')} oninput={marca} />
      <Campo etiqueta="Dice B" unidad="km/h" bind:valor={f.vDeclB} min={0} max={250} step={1} color="var(--B)" error={err('vDeclB')} oninput={marca} />
    </div>
    <button class="quitar" onclick={() => { f.vDeclA = null; f.vDeclB = null; marca(); }}>Quitar declaraciones</button>
  </fieldset>

  <div class="estado" role="status" aria-live="polite" class:ok={estado.analisis.estado === 'ok'} class:mal={estado.analisis.estado !== 'ok'}>
    {#if estado.analisis.estado === 'ok'}
      <span class="ico" aria-hidden="true">✓</span> Datos válidos. Reconstrucción calculada.
    {:else}
      <span class="ico" aria-hidden="true">!</span> {estado.analisis.mensaje}
    {/if}
  </div>
</aside>

<style>
  .evidencia { background: var(--hoja); border: 1px solid var(--tinta); border-top-width: 4px; border-radius: 3px; padding: 16px; display: grid; gap: 16px; }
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
  fieldset { border: 0; border-top: 1px solid var(--regla); margin: 0; padding: 12px 0 0 12px; display: grid; gap: 12px; min-width: 0; position: relative; }
  fieldset.a::before, fieldset.b::before { content: ''; position: absolute; left: 0; top: 12px; bottom: 0; width: 4px; }
  fieldset.a::before { background: var(--A); } fieldset.b::before { background: var(--B); }
  fieldset > * { margin-left: 4px; }
  legend { padding: 0 8px 0 0; font: 800 17px var(--f-ui); font-stretch: 78%; display: flex; align-items: center; gap: 8px; margin-left: 0; }
  legend small { font: 400 13px var(--f-texto); font-style: italic; color: var(--tinta-2); }
  .id { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 3px; color: #fff; font: 800 13px var(--f-ui); }
  .a .id { background: var(--A); } .b .id { background: var(--B); }
  .par { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .nota { margin: 0; font: 400 13px/1.5 var(--f-texto); color: var(--tinta-2); }
  .quitar { justify-self: start; background: none; border: 1px solid var(--regla); color: var(--tinta-2); border-radius: 3px; padding: 5px 10px; font: 500 13px var(--f-ui); cursor: pointer; }
  .quitar:hover { color: var(--tinta); border-color: var(--tinta); }
  .estado { display: flex; gap: 8px; align-items: flex-start; padding: 9px 12px; font-size: 14px; line-height: 1.4; background: var(--hundido); border-left: 5px solid var(--ok); }
  .estado.mal { border-left-color: var(--bad); }
  .ico { font-weight: 800; color: var(--ok); } .mal .ico { color: var(--bad); }
</style>
