<script>
  import { reproductor as r, capas } from '../lib/estado.svelte.js';
  import { num } from '../physics/informe.js';
  // `children`: controles extra que van al inicio de la fila de capas (p. ej. «Lado a lado / Superpuestas»).
  let { children = null } = $props();
  const velocidades = [0.25, 0.5, 1, 2];
  const marcaImpacto = $derived(((r.tImpacto - r.tIni) / Math.max(r.tMax - r.tIni, 1e-6)) * 100);
  const progreso = $derived(((r.t - r.tIni) / Math.max(r.tMax - r.tIni, 1e-6)) * 100);
  const fase = $derived(r.t < r.tImpacto - 1e-6 ? 'Antes del impacto' : r.t >= r.tMax - 1e-6 ? 'En reposo' : 'Después del impacto');
  const toggles = [
    ['trayectoria', 'Trayectoria'], ['huellas', 'Huellas'], ['distancias', 'Distancias'], ['contornos', 'Posiciones medidas'],
    ['vectores', 'Velocidades'], ['centroMasa', 'Centro de masa'], ['seguirCamara', 'Seguir con la cámara'],
  ];
</script>

<!-- La barra de reproducción queda fija bajo la cabecera mientras se ve la animación. -->
<div class="barra">
  <div class="fila">
    <button class="play" onclick={() => (r.t >= r.tMax - 1e-6 ? r.reiniciar() : r.alternar())}>
      {#if r.reproduciendo}
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="6" y="5" width="4.5" height="14" fill="currentColor"/><rect x="13.5" y="5" width="4.5" height="14" fill="currentColor"/></svg>
        Pausar
      {:else}
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M7 4.5v15l12-7.5z" fill="currentColor"/></svg>
        {r.t >= r.tMax - 1e-6 ? 'Repetir' : 'Iniciar simulación'}
      {/if}
    </button>

    <div class="linea">
      <div class="pista">
        <input type="range" min={r.tIni} max={r.tMax} step="0.005" value={r.t}
          oninput={(ev) => { r.pausar(); r.ir(+ev.currentTarget.value); }} aria-label="Línea de tiempo" style="--p:{progreso}%" />
        <span class="marca" style="left:{marcaImpacto}%" aria-hidden="true"><i></i></span>
      </div>
      <div class="info"><b>t = {num(r.t, 2)} s</b><span class="fase" class:imp={Math.abs(r.t - r.tImpacto) < 0.12}>{fase}</span></div>
    </div>

    <div class="vel" role="group" aria-label="Velocidad de reproducción">
      {#each velocidades as v}<button class:on={r.velocidad === v} onclick={() => (r.velocidad = v)}>{v}×</button>{/each}
    </div>
  </div>
</div>

<div class="capas">
  {#if children}<div class="extra">{@render children()}</div>{/if}
  <div class="chips" role="group" aria-label="Capas del plano">
    <span>Mostrar</span>
    {#each toggles as [k, et]}
      <label class:on={capas[k]}><input type="checkbox" bind:checked={capas[k]} />{et}</label>
    {/each}
    <label class:on={r.camaraLenta}><input type="checkbox" bind:checked={r.camaraLenta} />Cámara lenta en el impacto</label>
  </div>
</div>

<style>
  .barra { position: sticky; top: calc(var(--alto-cab, 60px) + 6px); z-index: 10; padding: 10px 14px; background: var(--hoja); border: 1px solid var(--tinta); border-radius: 3px; box-shadow: 0 4px 14px rgba(22, 33, 43, 0.12); }
  .fila { display: grid; grid-template-columns: auto 1fr auto; gap: 16px; align-items: center; }
  .play { display: inline-flex; align-items: center; gap: 8px; padding: 9px 16px; border-radius: 3px; border: 0; background: var(--tinta); color: var(--papel); font: 700 15px var(--f-ui); cursor: pointer; min-width: 168px; justify-content: center; }
  .play:hover { background: #26384a; }
  .linea { min-width: 0; }
  .pista { position: relative; }
  input[type='range'] { -webkit-appearance: none; appearance: none; width: 100%; height: 6px; outline: none; cursor: pointer; margin: 8px 0 4px; background: linear-gradient(to right, var(--tinta) var(--p), var(--rejilla) var(--p)); }
  input[type='range']::-webkit-slider-thumb { -webkit-appearance: none; width: 16px; height: 16px; border-radius: 2px; background: var(--hoja); border: 3px solid var(--tinta); }
  input[type='range']::-moz-range-thumb { width: 11px; height: 11px; border-radius: 2px; background: var(--hoja); border: 3px solid var(--tinta); }
  .marca { position: absolute; top: 2px; transform: translateX(-50%); pointer-events: none; }
  .marca i { display: block; width: 0; height: 0; border-left: 6px solid transparent; border-right: 6px solid transparent; border-top: 8px solid var(--evidencia); filter: drop-shadow(0 0 0 var(--tinta)); }
  .info { display: flex; justify-content: space-between; font-size: 14px; color: var(--tinta-2); }
  .info b { color: var(--tinta); font-weight: 700; }
  .fase.imp { color: var(--bad); font-weight: 700; }
  .vel { display: inline-flex; border: 1px solid var(--tinta); border-radius: 3px; overflow: hidden; }
  .vel button { background: transparent; border: 0; color: var(--tinta); padding: 6px 11px; font: 700 13px var(--f-ui); cursor: pointer; }
  .vel button + button { border-left: 1px solid var(--tinta); }
  .vel button.on { background: var(--tinta); color: var(--papel); }
  .capas { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; font-size: 13px; color: var(--tinta-2); }
  .chips { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; }
  .chips span { margin-right: 4px; }
  .capas label { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border: 1px solid var(--regla); border-radius: 999px; cursor: pointer; color: var(--tinta-2); }
  .capas label.on { background: var(--tinta); border-color: var(--tinta); color: var(--papel); }
  .capas input { position: absolute; opacity: 0; pointer-events: none; }
  .capas label:focus-within { outline: 3px solid var(--B); outline-offset: 2px; }
  /* En pantallas angostas: botón y velocidad en una fila, la línea de tiempo debajo (la barra sigue siendo baja). */
  @media (max-width: 900px) {
    .fila { grid-template-columns: 1fr auto; gap: 8px 12px; }
    .linea { grid-column: 1 / -1; grid-row: 2; }
    .play { min-width: 0; }
  }
  @media print { .barra, .capas { display: none !important; } }
</style>
