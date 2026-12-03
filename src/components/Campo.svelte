<script>
  // Campo numérico con unidad y deslizador opcional. Sin <form>: se reacciona al instante.
  let { etiqueta, unidad = '', valor = $bindable(), min, max, step = 1, error = false, color = '', slider = true, ayuda = '', oninput = () => {} } = $props();
  const id = $props.id();
</script>

<div class="campo" class:error style:--c={color || 'var(--tinta)'}>
  <div class="rot">
    <label for={id}>{@html etiqueta}</label>
    {#if ayuda}
      <span class="info" tabindex="0" role="note" aria-label={ayuda}>i<span class="globo" aria-hidden="true">{ayuda}</span></span>
    {/if}
  </div>
  <div class="ctrl">
    <input {id} type="number" bind:value={valor} {min} {max} {step} inputmode="decimal" aria-invalid={error || undefined} {oninput} />
    {#if unidad}<em>{unidad}</em>{/if}
  </div>
  {#if slider}
    <input class="desliza" type="range" bind:value={valor} {min} {max} {step} aria-label={etiqueta.replace(/<[^>]+>/g, '')} {oninput} />
  {/if}
</div>

<style>
  .campo { display: grid; gap: 3px; }
  label { font: 500 13px var(--f-ui); color: var(--tinta-2); }
  .ctrl { display: flex; align-items: baseline; background: #fff; border: 1px solid var(--regla); border-radius: 3px; padding: 0 10px; }
  .ctrl:focus-within { border-color: var(--c); box-shadow: 0 0 0 2px color-mix(in srgb, var(--c) 30%, transparent); }
  .error .ctrl { border-color: var(--bad); box-shadow: 0 0 0 2px rgba(179,38,30,.25); }
  input[type='number'] { flex: 1; min-width: 0; width: 100%; background: transparent; border: 0; outline: 0; color: var(--tinta); font: 700 18px var(--f-ui); font-stretch: 85%; padding: 6px 0; -moz-appearance: textfield; appearance: textfield; }
  input[type='number']::-webkit-inner-spin-button { display: none; }
  em { font-style: normal; color: var(--tinta-2); font: 500 13px var(--f-ui); margin-left: 6px; }
  .desliza { -webkit-appearance: none; appearance: none; width: 100%; height: 3px; background: var(--rejilla); outline: none; margin: 8px 0 4px; }
  .desliza::-webkit-slider-thumb { -webkit-appearance: none; width: 14px; height: 14px; border-radius: 2px; background: var(--c); border: 2px solid var(--hoja); cursor: pointer; box-shadow: 0 0 0 1px var(--c); }
  .desliza::-moz-range-thumb { width: 11px; height: 11px; border-radius: 2px; background: var(--c); border: 2px solid var(--hoja); cursor: pointer; }
  .rot { display: flex; align-items: center; gap: 6px; position: relative; z-index: 6; }
  .info { display: inline-grid; place-items: center; width: 15px; height: 15px; border-radius: 50%; border: 1px solid var(--regla); color: var(--tinta-2); font: italic 700 10px var(--f-texto); cursor: help; }
  .info:hover, .info:focus { border-color: var(--c); color: var(--c); outline: none; }
  .globo { position: absolute; left: 0; top: calc(100% + 6px); z-index: 5; width: min(240px, 80vw); padding: 8px 10px; border-radius: 3px; background: var(--tinta); color: var(--papel); font: 400 13px/1.45 var(--f-texto); font-style: normal; box-shadow: 0 6px 16px rgba(22, 33, 43, 0.25); opacity: 0; transform: translateY(-3px); pointer-events: none; transition: opacity 0.15s ease, transform 0.15s ease; }
  .info:hover .globo, .info:focus .globo { opacity: 1; transform: none; }
</style>
