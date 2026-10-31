<script>
  // Banda de incertidumbre de la rapidez estimada en función del coeficiente de fricción.
  // v(μ) ∝ √μ: la banda declarada [μmín, μmáx] se proyecta sobre las curvas de cada vehículo.
  import * as d3 from 'd3';
  import { num } from '../physics/informe.js';

  let { curva, e, inc, decl = null } = $props();

  let modo = $state('v0'); // 'v0' | 'v'
  let ancho = $state(560);
  let sobre = $state(null);
  const altura = 330;
  const M = { t: 16, r: 22, b: 44, l: 56 };

  const clave = (id) => (modo === 'v0' ? `v0${id}` : `v${id}`);
  const muMin = $derived(e.muMin), muMax = $derived(e.muMax);
  const muNom = $derived((e.muMin + e.muMax) / 2);
  const dominioMu = $derived([Math.max(0.4, muMin - 0.12), Math.min(0.9, muMax + 0.12)]);
  const visibles = $derived(curva.filter((p) => p.mu >= dominioMu[0] - 1e-9 && p.mu <= dominioMu[1] + 1e-9));

  const x = $derived(d3.scaleLinear(dominioMu, [M.l, Math.max(ancho - M.r, M.l + 10)]));
  const y = $derived.by(() => {
    let hi = 0;
    for (const p of visibles) hi = Math.max(hi, p[clave('A')], p[clave('B')]);
    if (modo === 'v0') hi = Math.max(hi, e.vLimA * 3.6, e.vLimB * 3.6, decl ? decl.vA * 3.6 : 0, decl ? decl.vB * 3.6 : 0);
    return d3.scaleLinear([0, hi * 1.08], [altura - M.b, M.t]).nice(6);
  });

  const lin = $derived((id) => d3.line().x((p) => x(p.mu)).y((p) => y(p[clave(id)])));
  const enBanda = $derived(visibles.filter((p) => p.mu >= muMin - 1e-9 && p.mu <= muMax + 1e-9));

  // Puntos exactos de la banda (valores en los extremos y en el nominal)
  const extremos = $derived((id) => {
    const k = clave(id);
    return { lo: inc.min[k] * 3.6, nom: inc.nominal[k] * 3.6, hi: inc.max[k] * 3.6 };
  });

  const ticksX = $derived(x.ticks(8));
  const ticksY = $derived(y.ticks(6));

  function mover(ev) {
    const r = ev.currentTarget.getBoundingClientRect();
    const px = ev.clientX - r.left;
    const mu = Math.min(Math.max(x.invert(px), dominioMu[0]), dominioMu[1]);
    const p = d3.least(visibles, (q) => Math.abs(q.mu - mu));
    sobre = p ?? null;
  }
</script>

<figure class="banda" bind:clientWidth={ancho}>
  <div class="cab">
    <figcaption>Banda de incertidumbre según el coeficiente de fricción μ</figcaption>
    <div class="seg" role="group" aria-label="Magnitud">
      <button class:on={modo === 'v0'} onclick={() => (modo = 'v0')}>Al iniciar el frenado (v₀)</button>
      <button class:on={modo === 'v'} onclick={() => (modo = 'v')}>En el impacto (v)</button>
    </div>
  </div>

  <svg width={ancho} height={altura} role="img" aria-label="Rapidez estimada en función de mu" onpointermove={mover} onpointerleave={() => (sobre = null)}>
    {#each ticksY as v}
      <line class="rej" x1={M.l} x2={ancho - M.r} y1={y(v)} y2={y(v)} />
      <text class="eje" x={M.l - 8} y={y(v)} text-anchor="end" dominant-baseline="middle">{v}</text>
    {/each}
    {#each ticksX as v}
      <text class="eje" x={x(v)} y={altura - M.b + 16} text-anchor="middle">{num(v, 2)}</text>
    {/each}
    <text class="tit" x={M.l + (ancho - M.l - M.r) / 2} y={altura - 6} text-anchor="middle">Coeficiente de fricción μ (rango declarado resaltado)</text>
    <text class="tit" transform="translate(13 {M.t + (altura - M.t - M.b) / 2}) rotate(-90)" text-anchor="middle">Rapidez (km/h)</text>

    <!-- rango declarado -->
    <rect class="rango" x={x(muMin)} y={M.t} width={Math.max(x(muMax) - x(muMin), 1)} height={altura - M.t - M.b} />
    <text class="rot" x={x(muMin) + 6} y={M.t + 12}>μ declarado {num(muMin, 2)}–{num(muMax, 2)}</text>

    {#each ['A', 'B'] as id}
      {@const col = id === 'A' ? 'var(--A)' : 'var(--B)'}
      {@const ex = extremos(id)}
      <rect class="caja" x={x(muMin)} y={y(ex.hi)} width={Math.max(x(muMax) - x(muMin), 1)} height={Math.max(y(ex.lo) - y(ex.hi), 1)} fill={col} stroke={col} />
      <rect x={M.l - 7} y={y(ex.hi)} width="7" height={Math.max(y(ex.lo) - y(ex.hi), 2)} rx="2" fill={col} />
      <path d={lin(id)(visibles)} class="curva" stroke={col} opacity=".5" />
      <path d={lin(id)(enBanda)} class="curva fuerte" stroke={col} />
      <!-- guías hasta el eje Y -->
      <line class="guia" x1={M.l} x2={x(muMax)} y1={y(ex.hi)} y2={y(ex.hi)} stroke={col} />
      <line class="guia" x1={M.l} x2={x(muMin)} y1={y(ex.lo)} y2={y(ex.lo)} stroke={col} />
      <circle cx={x(muNom)} cy={y(ex.nom)} r="5" fill="#fff" stroke={col} stroke-width="3" />
      <text class="val" x={x(muMax) + 8} y={y(ex.hi) - 4} fill={col}>{num(ex.hi, 0)}</text>
      <text class="val" x={x(muMin) - 8} y={y(ex.lo) + 14} text-anchor="end" fill={col}>{num(ex.lo, 0)}</text>

      {#if modo === 'v0'}
        {@const lim = e[`vLim${id}`] * 3.6}
        <line class="lim" x1={M.l} x2={ancho - M.r} y1={y(lim)} y2={y(lim)} />
        <text class="lim-t" x={ancho - M.r - 4} y={y(lim) + (id === 'A' ? -6 : 15)} text-anchor="end">límite {id}: {num(lim, 0)}</text>
        {#if decl}
          {@const d = decl[`v${id}`] * 3.6}
          <line class="decl" x1={M.l} x2={ancho - M.r} y1={y(d)} y2={y(d)} stroke={col} />
          <text class="decl-t" x={M.l + 12} y={y(d) + (id === 'A' ? -6 : 15)} fill={col}>declaró {id}: {num(d, 0)}</text>
        {/if}
      {/if}
    {/each}

    {#if sobre}
      <line class="cur" x1={x(sobre.mu)} x2={x(sobre.mu)} y1={M.t} y2={altura - M.b} />
      <g transform="translate({Math.min(x(sobre.mu) + 10, ancho - 150)} {M.t + 28})">
        <rect width="140" height="58" rx="8" class="tip" />
        <text x="10" y="17" class="tip-t">μ = {num(sobre.mu, 3)}</text>
        <text x="10" y="35" class="tip-a">A: {num(sobre[clave('A')], 1)} km/h</text>
        <text x="10" y="51" class="tip-b">B: {num(sobre[clave('B')], 1)} km/h</text>
      </g>
    {/if}
  </svg>

  <p class="nota">
    Cada curva muestra cuánto cambia la rapidez reconstruida al variar μ (v ∝ √μ). El rectángulo coloreado cruza el rango de μ
    declarado con el rango de rapidez que resulta; la barra sobre el eje Y y sus números son los extremos de la banda. El punto blanco es el valor nominal.
    {#if modo === 'v0'}Las líneas rojas son los límites legales.{#if decl}{' '}Las punteadas, lo que declararon los conductores.{/if}{/if}
  </p>
</figure>

<style>
  .banda { margin: 0; min-width: 0; }
  .cab { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 6px; }
  figcaption { font: 800 19px var(--f-ui); font-stretch: 78%; color: var(--tinta); }
  .seg { display: inline-flex; border: 1px solid var(--tinta); border-radius: 3px; overflow: hidden; }
  .seg button { background: transparent; color: var(--tinta); border: 0; padding: 6px 12px; font: 600 13px var(--f-ui); cursor: pointer; }
  .seg button + button { border-left: 1px solid var(--tinta); }
  .seg button.on { background: var(--tinta); color: var(--papel); }
  svg { display: block; overflow: visible; touch-action: pan-y; }
  .rej { stroke: var(--rejilla); }
  .eje { fill: var(--tinta-2); font: 500 12px var(--f-ui); }
  .tit { fill: var(--tinta-2); font: 500 12px var(--f-ui); }
  .rango { fill: rgba(242,194,0,.14); stroke: #a67c00; stroke-dasharray: 4 4; }
  .rot { fill: var(--evidencia-texto); font: 700 12px var(--f-ui); }
  .curva { fill: none; stroke-width: 2; }
  .curva.fuerte { stroke-width: 3.4; stroke-linecap: round; }
  .caja { fill-opacity: .2; stroke-opacity: .9; stroke-width: 1.4; }
  .guia { stroke-width: 1; stroke-dasharray: 3 3; opacity: .7; }
  .val { font: 800 14px var(--f-ui); }
  .lim { stroke: var(--bad); stroke-width: 1.6; stroke-dasharray: 8 5; }
  .lim-t { fill: var(--bad); font: 700 12px var(--f-ui); }
  .decl { stroke-width: 1.6; stroke-dasharray: 2 4; }
  .decl-t { font: 700 12px var(--f-ui); }
  .cur { stroke: var(--tinta); stroke-opacity: .4; }
  .tip { fill: #fff; stroke: var(--tinta); }
  .tip-t { fill: var(--tinta); font: 700 13px var(--f-ui); }
  .tip-a { fill: var(--A); font: 700 13px var(--f-ui); }
  .tip-b { fill: var(--B); font: 700 13px var(--f-ui); }
  .nota { margin: 10px 0 0; font: 400 14px/1.55 var(--f-texto); color: var(--tinta-2); }
</style>
