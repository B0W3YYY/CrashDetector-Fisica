<script>
  // Contraste entre lo que dice cada conductor y lo que dice el pavimento.
  import { fraseDeclaracion, num } from '../physics/informe.js';
  let { a } = $props();
  const c = $derived(a.cmp);
  const titulo = $derived.by(() => {
    if (!c) return '';
    if (c.coincide) return 'Las declaraciones de ambos conductores son compatibles con la evidencia.';
    const malos = ['A', 'B'].filter((id) => c[id].veredicto !== 'compatible');
    return malos.length === 2
      ? 'La evidencia contradice la versión de ambos conductores.'
      : `La evidencia contradice la versión del conductor ${malos[0]}.`;
  });
  const excedeDeclarando = (id) => {
    const d = a.dict.find((x) => x.id === id);
    return d.veredicto === 'excede' && c[id].declarada <= a.e[`vLim${id}`] + 1e-9;
  };
</script>

{#if c}
  <div class="contraste" class:ok={c.coincide}>
    <h3>¿Quién tiene la razón?</h3>
    <p class="veredicto">{titulo}</p>
    <div class="filas">
      {#each ['A', 'B'] as id}
        <div class="fila" class:bien={c[id].veredicto === 'compatible'}>
          <span class="id {id === 'A' ? 'a' : 'b'}">{id}</span>
          <div class="txt">
            <p>{fraseDeclaracion(id, c[id], a.simDecl)}</p>
            {#if excedeDeclarando(id)}<p class="alerta">Declaró respetar el límite de {num(a.e[`vLim${id}`] * 3.6, 0)} km/h, pero la evidencia indica que lo superaba.</p>{/if}
          </div>
          <span class="est">{c[id].veredicto === 'compatible' ? 'Compatible' : 'Contradice'}</span>
        </div>
      {/each}
    </div>
    <p class="nota">Cada conductor declara la rapidez con que empezó a frenar. Se simuló esa versión con las mismas marcas, la misma fricción y el mismo tipo de choque deducido de la evidencia, y se comparó dónde terminarían los vehículos.</p>
  </div>
{/if}

<style>
  .contraste { display: grid; gap: 6px; padding: 18px 20px; border: 1px solid var(--tinta); border-left: 6px solid var(--bad); background: var(--hoja); }
  .contraste.ok { border-left-color: var(--ok); }
  h3 { margin: 0; font: 800 15px var(--f-ui); font-stretch: 80%; color: var(--tinta-2); }
  .veredicto { margin: 0 0 6px; font: 600 24px/1.25 var(--f-texto); }
  .filas { display: grid; }
  .fila { display: grid; grid-template-columns: auto 1fr auto; gap: 14px; align-items: start; padding: 11px 0; border-top: 1px solid var(--rejilla); }
  .id { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 3px; color: #fff; font: 800 14px var(--f-ui); }
  .id.a { background: var(--A); } .id.b { background: var(--B); }
  .txt p { margin: 0; font: 400 16px/1.5 var(--f-texto); }
  .txt .alerta { margin-top: 4px; color: var(--bad); font-weight: 600; }
  .est { font: 800 14px var(--f-ui); color: var(--bad); white-space: nowrap; }
  .bien .est { color: var(--ok); }
  .nota { margin: 4px 0 0; font: 400 14px/1.55 var(--f-texto); color: var(--tinta-2); max-width: 78ch; }
</style>
