<script>
  // Veredicto físico en lenguaje claro: ¿pudo ocurrir así?, ¿cómo? y ¿qué revisar?
  import { num } from '../physics/informe.js';
  let { a, sugerencia = null, buscando = false } = $props();
  const d = $derived(a.diag);
</script>

<aside class="diag {d.tipo}" aria-live="polite">
  <div class="cab">
    <span class="marca" aria-hidden="true">{d.tipo === 'imposible' ? '✕' : d.tipo === 'giro' ? '↻' : '✓'}</span>
    <div>
      <h2>{d.titulo}</h2>
      {#if d.tipo === 'imposible'}<p class="sub">La física descarta estos datos: no se puede dibujar un choque real que los cumpla.</p>{/if}
    </div>
  </div>
  {#each d.lineas as l}<p class="txt">{l}</p>{/each}

  {#if d.tipo === 'imposible'}
    <div class="sug">
      {#if buscando}<p>Buscando ángulos de salida cercanos que sí serían posibles…</p>
      {:else if sugerencia && (sugerencia.thetaA !== null || sugerencia.thetaB !== null)}
        <p><b>Ángulos cercanos que sí serían posibles</b> (cambiando uno solo, aproximado):
          {#if sugerencia.thetaA !== null}θA = {num(sugerencia.thetaA, 0)}° (hoy {num((a.e.thetaA * 180) / Math.PI, 0)}°){/if}{#if sugerencia.thetaA !== null && sugerencia.thetaB !== null}; {/if}{#if sugerencia.thetaB !== null}θB = {num(sugerencia.thetaB, 0)}° (hoy {num((a.e.thetaB * 180) / Math.PI, 0)}°){/if}.</p>
      {:else if sugerencia}<p>No hay un ángulo cercano que lo arregle por sí solo: revise más de un dato.</p>{/if}
    </div>
  {/if}
  {#if d.revisar}<p class="rev"><b>Qué revisar.</b> {d.revisar}</p>{/if}
</aside>

<style>
  .diag { display: grid; gap: 8px; padding: 16px 20px; background: var(--hoja); border: 1px solid var(--tinta); border-left: 8px solid var(--ok); }
  .diag.imposible { border-left-color: var(--bad); background: #fbf0ee; }
  .diag.giro { border-left-color: var(--warn); }
  .cab { display: flex; gap: 14px; align-items: flex-start; }
  .marca { display: grid; place-items: center; width: 34px; height: 34px; flex: none; border-radius: 3px; color: #fff; font: 800 20px var(--f-ui); background: var(--ok); }
  .imposible .marca { background: var(--bad); } .giro .marca { background: var(--warn); }
  h2 { margin: 0; font: 800 24px/1.15 var(--f-ui); font-stretch: 75%; word-spacing: .16em; }
  .sub { margin: 2px 0 0; font: 600 15px var(--f-texto); color: var(--bad); }
  .txt { margin: 0; font: 400 17px/1.55 var(--f-texto); max-width: 78ch; }
  .sug p, .rev { margin: 0; font: 400 16px/1.55 var(--f-texto); max-width: 78ch; }
  .sug { padding: 8px 12px; background: rgba(255,255,255,.7); border-left: 4px solid var(--tinta); }
  .rev { color: var(--tinta-2); }
</style>
