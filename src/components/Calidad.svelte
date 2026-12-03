<script>
  // ¿Qué tan buenas son las conclusiones? Controles objetivos, no un puntaje inventado.
  let { c } = $props();
  const todo = $derived(c.aprobados === c.total);
  const circ = 2 * Math.PI * 34;
</script>

<div class="calidad">
  <div class="anillo" class:ok={todo}>
    <svg viewBox="0 0 80 80" width="96" height="96" role="img" aria-label="{c.aprobados} de {c.total} controles aprobados">
      <circle cx="40" cy="40" r="34" fill="none" stroke="var(--rejilla)" stroke-width="8" />
      <circle cx="40" cy="40" r="34" fill="none" stroke={todo ? 'var(--ok)' : 'var(--warn)'} stroke-width="8" stroke-linecap="round"
        stroke-dasharray="{(c.aprobados / c.total) * circ} {circ}" transform="rotate(-90 40 40)" />
      <text x="40" y="45" text-anchor="middle">{c.aprobados}/{c.total}</text>
    </svg>
    <p>{todo ? 'La reconstrucción es físicamente consistente' : 'Hay controles con advertencia'}</p>
  </div>
  <ul>
    {#each c.checks as k}
      <li class:ok={k.ok}>
        <span class="ico" aria-hidden="true">{k.ok ? '✓' : '!'}</span>
        <div><b>{k.titulo}</b><span class="valor">{k.valor}</span>{#if !k.ok}<p>{k.detalle}</p>{/if}</div>
      </li>
    {/each}
  </ul>
</div>

<style>
  .calidad { display: grid; grid-template-columns: 150px 1fr; gap: 26px; align-items: start; }
  .anillo { display: grid; justify-items: center; text-align: center; gap: 6px; }
  .anillo text { fill: var(--tinta); font: 800 22px var(--f-ui); }
  .anillo p { margin: 0; font: 600 14px/1.4 var(--f-ui); color: var(--warn); } .anillo.ok p { color: var(--ok); }
  ul { list-style: none; margin: 0; padding: 0; display: grid; }
  li { display: grid; grid-template-columns: 26px 1fr; gap: 10px; padding: 11px 0; border-top: 1px solid var(--rejilla); }
  .ico { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; font: 800 13px var(--f-ui); background: var(--warn); color: #fff; }
  li.ok .ico { background: var(--ok); }
  b { font: 700 16px var(--f-ui); font-stretch: 88%; }
  .valor { margin-left: 10px; font: 700 14px var(--f-ui); color: var(--tinta-2); }
  p { margin: 3px 0 0; font: 400 15px/1.5 var(--f-texto); color: var(--tinta-2); }
  @media (max-width: 700px) { .calidad { grid-template-columns: 1fr; } }
</style>
