<script>
  // Serie de tiempo con D3 (escalas, ejes, generador de líneas) renderizada por Svelte.
  // La curva completa se dibuja tenue y la parte "ya ocurrida" se revela con un clipPath,
  // por lo que seguir el reloj de la animación casi no cuesta nada.
  import * as d3 from 'd3';
  import { num } from '../physics/informe.js';

  let { titulo, ejeY, series, ev, decl = null, tImpacto, tIni, tMax, reproductor, nota = '', mostrarTitulo = true, formato = (v) => num(v, 1), altura = 250 } = $props();

  const uid = Math.random().toString(36).slice(2, 8);
  let ancho = $state(560);
  const M = { t: 14, r: 16, b: 38, l: 56 };

  const x = $derived(d3.scaleLinear([tIni, tMax], [M.l, Math.max(ancho - M.r, M.l + 10)]));
  const dominio = $derived.by(() => {
    let lo = Infinity, hi = -Infinity;
    for (const fuente of [ev, decl]) {
      if (!fuente) continue;
      for (const s of series) for (const m of fuente) { const v = s.valor(m); if (v < lo) lo = v; if (v > hi) hi = v; }
    }
    if (!Number.isFinite(lo)) { lo = 0; hi = 1; }
    if (lo > 0 && lo < hi * 0.4) lo = 0;
    const pad = (hi - lo) * 0.06 || 1;
    return [lo < 0 ? lo - pad : lo, hi + pad];
  });
  const y = $derived(d3.scaleLinear(dominio, [altura - M.b, M.t]).nice(5));
  const ticksX = $derived(x.ticks(Math.max(3, Math.floor(ancho / 90))));
  const ticksY = $derived(y.ticks(5));
  const linea = $derived((s) => d3.line().x((m) => x(m.t)).y((m) => y(s.valor(m))).curve(d3.curveLinear));
  const trazos = $derived(series.map((s) => ({
    s, d: linea(s)(ev), dd: decl ? linea(s)(decl) : null,
  })));

  const xt = $derived(x(Math.min(Math.max(reproductor.t, tIni), tMax)));
  const anchoRevelado = $derived(Math.max(xt - M.l, 0));
  const xImp = $derived(x(tImpacto));

  function valorEn(fuente, serie) {
    if (!fuente) return null;
    const t = reproductor.t;
    const dt = fuente.length > 1 ? fuente[1].t - fuente[0].t : 1;
    const i = Math.min(Math.max(Math.round((t - fuente[0].t) / dt), 0), fuente.length - 1);
    return serie.valor(fuente[i]);
  }
</script>

<figure class="grafica" bind:clientWidth={ancho}>
  {#if mostrarTitulo}<figcaption>{titulo}</figcaption>{/if}
  <svg width={ancho} height={altura} role="img" aria-label={titulo}>
    <defs>
      <clipPath id="rev-{uid}"><rect x={M.l} y="0" width={anchoRevelado} height={altura} /></clipPath>
    </defs>

    {#each ticksY as v}
      <line class="rejilla" x1={M.l} x2={ancho - M.r} y1={y(v)} y2={y(v)} />
      <text class="eje" x={M.l - 8} y={y(v)} text-anchor="end" dominant-baseline="middle">{formato(v)}</text>
    {/each}
    {#each ticksX as v}
      <line class="rejilla v" x1={x(v)} x2={x(v)} y1={M.t} y2={altura - M.b} />
      <text class="eje" x={x(v)} y={altura - M.b + 16} text-anchor="middle">{num(v, 1)}</text>
    {/each}
    <line class="base" x1={M.l} x2={ancho - M.r} y1={y(Math.max(y.domain()[0], Math.min(0, y.domain()[1])))} y2={y(Math.max(y.domain()[0], Math.min(0, y.domain()[1])))} />
    <text class="titulo-eje" x={M.l + (ancho - M.l - M.r) / 2} y={altura - 4} text-anchor="middle">Tiempo t (s)</text>
    <text class="titulo-eje" transform="translate(13 {M.t + (altura - M.t - M.b) / 2}) rotate(-90)" text-anchor="middle">{ejeY}</text>

    <!-- impacto -->
    <line class="impacto" x1={xImp} x2={xImp} y1={M.t} y2={altura - M.b} />
    <polygon class="tienda-i" points="{xImp},{M.t - 1} {xImp + 7},{M.t + 11} {xImp - 7},{M.t + 11}" />
    <text class="rot-impacto" x={xImp + 11} y={M.t + 10}>impacto</text>

    <!-- curvas completas (tenues) -->
    {#each trazos as t}
      <path d={t.d} class="tenue" stroke={t.s.color} />
      {#if t.dd}<path d={t.dd} class="tenue" stroke={t.s.color} stroke-dasharray="5 4" />{/if}
    {/each}
    <!-- curvas reveladas -->
    <g clip-path="url(#rev-{uid})">
      {#each trazos as t}
        <path d={t.d} class="curva" stroke={t.s.color} stroke-dasharray={t.s.punteada ? '6 4' : null} />
        {#if t.dd}<path d={t.dd} class="curva decl" stroke={t.s.color} stroke-dasharray="5 4" />{/if}
      {/each}
    </g>

    <!-- cursor -->
    <line class="cursor" x1={xt} x2={xt} y1={M.t} y2={altura - M.b} />
    {#each series as s}
      {@const v = valorEn(ev, s)}
      {#if v !== null}<circle cx={xt} cy={y(v)} r="3.6" fill={s.color} stroke="var(--hoja)" stroke-width="2" />{/if}
    {/each}
  </svg>

  <div class="leyenda">
    {#each series as s}
      <span class="item"><i style="background:{s.color}"></i>{s.nombre}
        <b>{formato(valorEn(ev, s))}</b>
        {#if decl}<em>decl. {formato(valorEn(decl, s))}</em>{/if}
      </span>
    {/each}
  </div>
  {#if decl}<p class="clave"><span class="l"></span> evidencia <span class="l d"></span> declaración de los conductores</p>{/if}
  {#if nota}<p class="nota">{nota}</p>{/if}
</figure>

<style>
  .grafica { margin: 0; min-width: 0; }
  figcaption { font: 800 19px var(--f-ui); font-stretch: 78%; color: var(--tinta); margin: 0 0 8px; }
  svg { display: block; overflow: visible; }
  .rejilla { stroke: var(--rejilla); stroke-width: 1; }
  .rejilla.v { stroke-opacity: .5; }
  .base { stroke: var(--tinta); }
  .eje { fill: var(--tinta-2); font: 500 12px var(--f-ui); }
  .titulo-eje { fill: var(--tinta-2); font: 500 12px var(--f-ui); }
  .impacto { stroke: var(--tinta); stroke-dasharray: 4 4; stroke-width: 1.2; }
  .tienda-i { fill: var(--evidencia); stroke: var(--tinta); stroke-width: 1.2; }
  .rot-impacto { fill: var(--tinta); font: 600 12px var(--f-ui); }
  .tenue { fill: none; stroke-width: 1.5; opacity: .22; }
  .curva { fill: none; stroke-width: 2.6; stroke-linejoin: round; }
  .curva.decl { stroke-width: 2; opacity: .85; }
  .cursor { stroke: var(--tinta); stroke-opacity: .55; stroke-width: 1; }
  .leyenda { display: flex; flex-wrap: wrap; gap: 4px 18px; margin-top: 8px; font-size: 14px; color: var(--tinta-2); }
  .item { display: inline-flex; align-items: center; gap: 6px; }
  .item i { width: 12px; height: 4px; display: inline-block; }
  .item b { color: var(--tinta); font: 800 14px var(--f-ui); }
  .item em { font-style: normal; color: var(--tinta-2); font: 500 13px var(--f-ui); }
  .clave { margin: 6px 0 0; font-size: 13px; color: var(--tinta-2); display: flex; align-items: center; gap: 6px; }
  .l { width: 22px; border-top: 2.5px solid var(--tinta-2); display: inline-block; }
  .l.d { border-top-style: dashed; margin-left: 8px; }
  .nota { margin: 8px 0 0; font: 400 14px/1.5 var(--f-texto); color: var(--tinta-2); }
</style>
