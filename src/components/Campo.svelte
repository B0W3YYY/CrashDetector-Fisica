<script>
  // Campo numérico con unidad y deslizador opcional. Sin <form>: se reacciona al instante.
  let { etiqueta, unidad = '', valor = $bindable(), min, max, step = 1, error = false, color = '', slider = true, ayuda = '', oninput = () => {} } = $props();
  const id = $props.id();
</script>

<div class="campo" class:error style:--c={color || 'var(--tinta)'}>
  <label for={id}>{@html etiqueta}</label>
  <div class="ctrl">
    <input {id} type="number" bind:value={valor} {min} {max} {step} inputmode="decimal" aria-invalid={error || undefined} {oninput} />
    {#if unidad}<em>{unidad}</em>{/if}
  </div>
  {#if slider}
    <input class="desliza" type="range" bind:value={valor} {min} {max} {step} aria-label={etiqueta.replace(/<[^>]+>/g, '')} {oninput} />
  {/if}
  {#if ayuda}<small>{ayuda}</small>{/if}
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
  small { color: var(--tinta-2); font-size: 12px; }
</style>
