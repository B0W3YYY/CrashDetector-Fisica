<script>
  // Reconstrucción paso a paso: fórmula → sustitución → resultado. Pensado para auditarse a mano.
  let { pasos } = $props();
</script>

<ol class="pasos">
  {#each pasos as p, i}
    <li>
      <details open={i < 2}>
        <summary><span class="n">{i + 1}</span><span class="t">{p.titulo}</span><span class="fl" aria-hidden="true">▾</span></summary>
        <p class="exp">{p.explicacion}</p>
        <div class="lineas">
          {#each p.lineas as l}
            <div class="linea">
              <div class="formula">{l.formula}</div>
              {#if l.sustitucion}<div class="sust">= {l.sustitucion}</div>{/if}
              <div class="res">{l.resultado}</div>
            </div>
          {/each}
        </div>
      </details>
    </li>
  {/each}
</ol>

<style>
  .pasos { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--tinta); }
  details { border-bottom: 1px solid var(--rejilla); background: var(--hoja); }
  summary { display: flex; align-items: center; gap: 14px; padding: 13px 14px; cursor: pointer; list-style: none; }
  summary::-webkit-details-marker { display: none; }
  .n { display: grid; place-items: center; width: 26px; height: 26px; background: var(--tinta); color: var(--papel); font: 800 14px var(--f-ui); flex: none; }
  .t { flex: 1; font: 700 17px var(--f-ui); font-stretch: 85%; }
  .fl { color: var(--tinta-2); transition: transform .2s; }
  details[open] .fl { transform: rotate(180deg); }
  .exp { margin: 0; padding: 0 14px 10px 54px; font: 400 15px/1.6 var(--f-texto); color: var(--tinta-2); max-width: 80ch; }
  .lineas { padding: 0 14px 16px 54px; display: grid; gap: 4px; }
  .linea { display: grid; grid-template-columns: minmax(180px, 1.1fr) 1.2fr auto; gap: 4px 18px; align-items: baseline; padding: 8px 10px; background: var(--hundido); }
  .formula { font: 500 16px var(--f-texto); font-style: italic; color: var(--tinta); }
  .sust { font: 400 14px var(--f-ui); color: var(--tinta-2); word-break: break-word; }
  .res { font: 800 16px var(--f-ui); font-stretch: 85%; color: var(--tinta); text-align: right; }
  @media (max-width: 760px) { .linea { grid-template-columns: 1fr; } .res { text-align: left; } .exp, .lineas { padding-left: 14px; } }
</style>
