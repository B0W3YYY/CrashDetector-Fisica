<script>
  // Incertidumbre de las mediciones: cuánto mueve cada error de medición la rapidez reconstruida
  // y si el veredicto frente al límite resiste esos errores.
  import { ETIQUETAS } from '../lib/analisis.js';
  import { num } from '../physics/informe.js';
  let { m } = $props();

  const margen = (v) => v.tipo === 'masa' ? `± ${num(v.margen * 100, 0)} %`
    : v.tipo === 'distancia' ? `± ${num(v.margen, 1)} m` : `± ${num(v.margen * 180 / Math.PI, 0)}°`;
  const kmh = (x) => num(x * 3.6, 1);
  const maxA = $derived(Math.max(...m.variables.map((v) => v.dA)));
  const maxB = $derived(Math.max(...m.variables.map((v) => v.dB)));
  const VER = { excede: 'excedía el límite', 'no excede': 'respetaba el límite', indeterminado: 'indeterminado' };
</script>

<div class="medicion">
  <table>
    <caption>Cuánto cambia la velocidad por el error de cada medición</caption>
    <thead><tr><th>Medición</th><th>Margen</th><th>Cambio en A (km/h)</th><th>Cambio en B (km/h)</th></tr></thead>
    <tbody>
      {#each m.variables as v}
        <tr>
          <td>{ETIQUETAS[v.campo]}</td>
          <td class="n">{margen(v)}</td>
          <td class="n" class:fuerte={v.dA === maxA && maxA > 0}>± {kmh(v.dA)}{v.lados < 2 ? ' *' : ''}</td>
          <td class="n" class:fuerte={v.dB === maxB && maxB > 0}>± {kmh(v.dB)}{v.lados < 2 ? ' *' : ''}</td>
        </tr>
      {/each}
    </tbody>
    <tfoot>
      <tr><td>Combinado (suma cuadrática)</td><td></td><td class="n">± {kmh(m.rss.A)}</td><td class="n">± {kmh(m.rss.B)}</td></tr>
      <tr class="tenue"><td>Peor caso (suma lineal)</td><td></td><td class="n">± {kmh(m.suma.A)}</td><td class="n">± {kmh(m.suma.B)}</td></tr>
    </tfoot>
  </table>

  <ul class="veredictos">
    {#each m.vehiculos as v}
      <li class:ok={v.seMantiene}>
        <b>Vehículo {v.id}: {num(v.min, 0)}–{num(v.max, 0)} km/h</b>
        <p>{v.seMantiene
          ? 'La conclusión no cambia.'
          : `La conclusión cambia a «${VER[v.veredicto]}». Conviene medir mejor el dato destacado.`}</p>
      </li>
    {/each}
  </ul>
  {#if !m.completa}<p class="nota">* Solo uno de los dos lados del margen da un choque posible; se usa ese lado.</p>{/if}
</div>

<style>
  .medicion { display: grid; gap: 18px; }
  table { width: 100%; border-collapse: collapse; font: 400 15px var(--f-ui); }
  caption { text-align: left; font: 700 15px var(--f-ui); margin-bottom: 8px; color: var(--tinta); }
  th { text-align: left; font-weight: 700; border-bottom: 2px solid var(--tinta); padding: 6px 8px; }
  td { padding: 6px 8px; border-bottom: 1px solid var(--rejilla); }
  .n { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  th:nth-child(n+2) { text-align: right; }
  .fuerte { font-weight: 800; color: var(--warn); }
  tfoot td { font-weight: 700; border-bottom: none; }
  tfoot tr:first-child td { border-top: 2px solid var(--tinta); }
  .tenue td { font-weight: 400; color: var(--tinta-2); }
  .veredictos { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; grid-template-columns: 1fr 1fr; }
  .veredictos li { border-left: 4px solid var(--warn); padding: 6px 12px; }
  .veredictos li.ok { border-color: var(--ok); }
  .veredictos b { font: 700 16px var(--f-ui); display: block; }
  .veredictos p, .nota { margin: 4px 0 0; font: 400 15px/1.5 var(--f-texto); color: var(--tinta-2); }
  @media (max-width: 700px) { .veredictos { grid-template-columns: 1fr; } }
</style>
