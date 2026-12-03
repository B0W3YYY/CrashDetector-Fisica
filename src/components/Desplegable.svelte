<script>
  // Bloque que se despliega y se oculta con animación. Cerrado solo muestra su título (y un resumen opcional).
  // nivel 'seccion' = encabezado grande de sección; 'tarjeta' = recuadro propio; 'simple' = sin recuadro.
  let { titulo, resumen = '', marca = '', abierto = $bindable(false), nivel = 'tarjeta', children } = $props();
  const id = $props.id();
</script>

<div class="desp {nivel}" class:abierto>
  <button class="cab" aria-expanded={abierto} aria-controls={id} onclick={() => (abierto = !abierto)}>
    {#if marca}<span class="marca" aria-hidden="true">{marca}</span>{/if}
    <span class="textos">
      <span class="tit">{titulo}</span>
      {#if resumen}<span class="res">{resumen}</span>{/if}
    </span>
    <span class="flecha" aria-hidden="true">▾</span>
  </button>
  <div class="cuerpo" {id} role="region" aria-label={titulo} inert={!abierto}>
    <div class="interior">{@render children()}</div>
  </div>
</div>

<style>
  .desp { min-width: 0; }
  .cab { width: 100%; display: flex; align-items: baseline; gap: 12px; flex-wrap: wrap; padding: 0; border: 0; background: none; color: var(--tinta); text-align: left; cursor: pointer; }
  .textos { display: contents; }
  .marca { flex: none; align-self: center; display: grid; place-items: center; min-width: 22px; height: 22px; padding: 0 4px; border-radius: 3px; background: var(--tinta); color: #fff; font: 800 13px var(--f-ui); }
  .tit { font: 800 19px var(--f-ui); font-stretch: 78%; }
  .res { font: 400 15px var(--f-texto); color: var(--tinta-2); }
  .flecha { margin-left: auto; align-self: center; font-size: 16px; color: var(--tinta-2); transition: transform 0.3s ease; }
  .abierto .flecha { transform: rotate(180deg); }
  .cab:hover .tit { text-decoration: underline; text-underline-offset: 4px; text-decoration-thickness: 1px; }
  .cab:focus-visible { outline: 2px solid var(--tinta); outline-offset: 4px; }

  /* La altura se anima pasando la fila de 0fr a 1fr; el contenido además aparece con un fundido. */
  .cuerpo { display: grid; grid-template-rows: 0fr; opacity: 0; transition: grid-template-rows 0.32s ease, opacity 0.25s ease; }
  .abierto .cuerpo { grid-template-rows: 1fr; opacity: 1; }
  .interior { min-height: 0; overflow: hidden; }
  .abierto .interior { padding-top: 12px; }

  .tarjeta { padding: 14px 18px; border: 1px solid var(--rejilla); background: var(--hoja); }
  /* 'simple': sin recuadro propio, para ir dentro de un recuadro que ya existe */

  .seccion > .cab { padding-top: 10px; border-top: 4px solid var(--tinta); }
  .seccion .tit { font: 800 30px/1.1 var(--f-ui); font-stretch: 75%; }
  .seccion .res { font-style: italic; }
  .seccion .flecha { font-size: 20px; }
  .seccion.abierto .interior { padding-top: 18px; }

  /* 'fila': una fila de una lista de desplegables (ver .lista-detalles) */
  .fila > .cab { align-items: center; flex-wrap: nowrap; gap: 16px; padding: 16px 20px; transition: background 0.15s ease; }
  .fila > .cab:hover { background: #fff; }
  .fila > .cab:hover .tit { text-decoration: none; }
  .fila .marca { flex: none; display: grid; place-items: center; width: 38px; height: 38px; border-radius: 50%; background: var(--tinta); color: #fff; font: 800 17px var(--f-ui); }
  .fila .textos { display: grid; gap: 3px; min-width: 0; }
  .fila .tit { font: 800 21px/1.15 var(--f-ui); font-stretch: 78%; }
  .fila .res { font: 400 14px/1.4 var(--f-texto); }
  .fila .flecha { flex: none; display: grid; place-items: center; width: 30px; height: 30px; border: 1px solid var(--rejilla); border-radius: 50%; font-size: 13px; background: #fff; }
  .fila.abierto > .cab { background: #fff; }
  .fila.abierto .marca { background: var(--evidencia); color: var(--tinta); }
  .fila .interior { padding: 0 20px; }
  .fila.abierto .interior { padding: 6px 20px 22px; }

  @media (prefers-reduced-motion: reduce) { .cuerpo, .flecha { transition: none; } }
  /* Al imprimir el informe todo va desplegado. */
  @media print {
    .cuerpo { grid-template-rows: 1fr !important; opacity: 1 !important; }
    .interior { padding-top: 12px; }
    .flecha { display: none; }
  }
</style>
