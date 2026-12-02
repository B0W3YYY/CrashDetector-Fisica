<script>
  // Diagrama vectorial de la cantidad de movimiento antes y después del impacto.
  // Ambos paneles usan la MISMA escala en X y en Y (1:1): la conservación se ve a simple vista.
  import { num } from '../physics/informe.js';

  let { e, r } = $props();
  const uid = Math.random().toString(36).slice(2, 8);
  let ancho = $state(900);

  const k = 1 / 1000; // se grafica en 10³ kg·m/s
  const antes = $derived({
    A: { x: e.mA * r.vA * k, y: 0 },
    B: { x: 0, y: e.mB * r.vB * k },
  });
  // con giro, la velocidad de salida del centro de masa se corrige (r.uAvec); sin él es u·(cos θ, sin θ)
  const despues = $derived({
    A: r.uAvec ? { x: e.mA * r.uAvec.x * k, y: e.mA * r.uAvec.y * k } : { x: e.mA * r.uA * Math.cos(e.thetaA) * k, y: e.mA * r.uA * Math.sin(e.thetaA) * k },
    B: r.uBvec ? { x: e.mB * r.uBvec.x * k, y: e.mB * r.uBvec.y * k } : { x: e.mB * r.uB * Math.cos(e.thetaB) * k, y: e.mB * r.uB * Math.sin(e.thetaB) * k },
  });
  const suma = (s) => ({ x: s.A.x + s.B.x, y: s.A.y + s.B.y });
  const Pa = $derived(suma(antes));
  const Pd = $derived(suma(despues));

  // Dominio común y cuadrado: misma escala en ambos ejes y en ambos paneles.
  const dom = $derived.by(() => {
    const xs = [0, Pa.x, antes.A.x, antes.B.x, despues.A.x, despues.B.x, Pd.x, despues.A.x + despues.B.x];
    const ys = [0, Pa.y, antes.A.y, antes.B.y, despues.A.y, despues.B.y, Pd.y];
    const lox = Math.min(...xs), hix = Math.max(...xs), loy = Math.min(...ys), hiy = Math.max(...ys);
    const span = Math.max(hix - lox, hiy - loy) * 1.18 || 1;
    const mx = (hix + lox) / 2, my = (hiy + loy) / 2;
    return { x0: mx - span / 2, y0: my - span / 2, span };
  });

  const lado = $derived(Math.min(Math.max((ancho - 24) / 2, 260), 420));
  const P = 30;
  const sx = (v) => P + ((v - dom.x0) / dom.span) * (lado - 2 * P);
  const sy = (v) => lado - P - ((v - dom.y0) / dom.span) * (lado - 2 * P);
  const ticks = $derived.by(() => {
    const paso = [0.5, 1, 2, 5, 10, 20, 50].find((p) => dom.span / p <= 7) ?? 100;
    const out = [];
    for (let v = Math.ceil(dom.x0 / paso) * paso; v <= dom.x0 + dom.span; v += paso) out.push(Math.round(v / paso) * paso);
    return out;
  });
  const tickY = $derived.by(() => {
    const paso = [0.5, 1, 2, 5, 10, 20, 50].find((p) => dom.span / p <= 7) ?? 100;
    const out = [];
    for (let v = Math.ceil(dom.y0 / paso) * paso; v <= dom.y0 + dom.span; v += paso) out.push(Math.round(v / paso) * paso);
    return out;
  });

  const filas = $derived([
    ['Vehículo A', antes.A, despues.A, 'var(--A)'],
    ['Vehículo B', antes.B, despues.B, 'var(--B)'],
    ['Sistema Σp', Pa, Pd, 'var(--txt)'],
  ]);
  const dP = $derived({ x: Pd.x - Pa.x, y: Pd.y - Pa.y });
  const f = (v) => num(v * 1000, 0);
</script>

<figure class="momento" bind:clientWidth={ancho}>
  <figcaption>Cantidad de movimiento del sistema, antes y después del impacto</figcaption>
  <div class="paneles">
    {#each [['antes', 'Justo antes del impacto', antes, Pa, ''], ['despues', 'Justo después del impacto', despues, Pd, '′']] as [id, titulo, s, tot, pr]}
      <svg width={lado} height={lado} viewBox="0 0 {lado} {lado}" role="img" aria-label={titulo}>
        <defs>
          {#each [['a', 'var(--A)'], ['b', 'var(--B)'], ['p', '#16212b'], ['g', '#a67c00']] as [n, c]}
            <marker id="f-{n}-{id}-{uid}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0 0 L10 5 L0 10 z" fill={c} />
            </marker>
          {/each}
        </defs>
        <rect x="0.5" y="0.5" width={lado - 1} height={lado - 1} rx="12" class="marco" />
        {#each ticks as v}
          <line class="rej" x1={sx(v)} x2={sx(v)} y1={P - 8} y2={lado - P + 8} />
          <text class="eje" x={sx(v)} y={lado - 10} text-anchor="middle">{num(v, 0)}</text>
        {/each}
        {#each tickY as v}
          <line class="rej" x1={P - 8} x2={lado - P + 8} y1={sy(v)} y2={sy(v)} />
          <text class="eje" x="6" y={sy(v)} dominant-baseline="middle">{num(v, 0)}</text>
        {/each}
        <line class="ejes" x1={sx(dom.x0)} x2={sx(dom.x0 + dom.span)} y1={sy(0)} y2={sy(0)} />
        <line class="ejes" x1={sx(0)} x2={sx(0)} y1={sy(dom.y0)} y2={sy(dom.y0 + dom.span)} />
        <text class="eje-t" x={lado - 8} y={sy(0) - 6} text-anchor="end">pₓ (10³ kg·m/s)</text>
        <text class="eje-t" x={sx(0) + 6} y="16">pᵧ (10³ kg·m/s)</text>

        {#if id === 'despues'}
          <!-- Σp de antes, fantasma: debe coincidir con Σp′ -->
          <line class="fantasma" x1={sx(0)} y1={sy(0)} x2={sx(Pa.x)} y2={sy(Pa.y)} />
        {/if}

        <!-- proyecciones de Σp sobre los ejes -->
        <line class="proy" x1={sx(tot.x)} y1={sy(tot.y)} x2={sx(tot.x)} y2={sy(0)} />
        <line class="proy" x1={sx(tot.x)} y1={sy(tot.y)} x2={sx(0)} y2={sy(tot.y)} />

        <!-- p_A desde el origen; p_B desde la punta de p_A (suma punta-cola); Σp desde el origen -->
        <line class="vec" stroke="var(--A)" x1={sx(0)} y1={sy(0)} x2={sx(s.A.x)} y2={sy(s.A.y)} marker-end="url(#f-a-{id}-{uid})" />
        <line class="vec" stroke="var(--B)" x1={sx(s.A.x)} y1={sy(s.A.y)} x2={sx(tot.x)} y2={sy(tot.y)} marker-end="url(#f-b-{id}-{uid})" />
        <line class="vec total" stroke="#16212b" x1={sx(0)} y1={sy(0)} x2={sx(tot.x)} y2={sy(tot.y)} marker-end="url(#f-p-{id}-{uid})" />

        <text class="et" fill="var(--A)" x={sx(s.A.x / 2) } y={sy(s.A.y / 2) - 8} text-anchor="middle">p{pr}<tspan dy="3" font-size="9">A</tspan></text>
        <text class="et" fill="var(--B)" x={sx(s.A.x + (tot.x - s.A.x) / 2) + 8} y={sy(s.A.y + (tot.y - s.A.y) / 2)}>p{pr}<tspan dy="3" font-size="9">B</tspan></text>
        <text class="et" fill="#16212b" x={sx(tot.x / 2) - 8} y={sy(tot.y / 2) + 4} text-anchor="end">Σp{pr}</text>
        <text class="comp" x={sx(tot.x)} y={sy(0) + (tot.y >= 0 ? 15 : -7)} text-anchor="middle">{f(tot.x)}</text>
        <text class="comp" x={sx(0) - 6} y={sy(tot.y) - 4} text-anchor="end">{f(tot.y)}</text>
      </svg>
    {/each}
  </div>
  <div class="rotulos">
    <span>Justo <b>antes</b> del impacto</span><span>Justo <b>después</b> del impacto</span>
  </div>

  <div class="tabla">
    <table>
      <thead><tr><th></th><th>pₓ antes</th><th>pᵧ antes</th><th>pₓ después</th><th>pᵧ después</th></tr></thead>
      <tbody>
        {#each filas as [nombre, a, d, color], i}
          <tr class:total={i === 2}>
            <th scope="row" style="--c:{color}"><span class="m" style="background:{color}"></span>{nombre}</th>
            <td>{f(a.x)}</td><td>{f(a.y)}</td><td>{f(d.x)}</td><td>{f(d.y)}</td>
          </tr>
        {/each}
        <tr class="delta">
          <th scope="row">Diferencia Σp′ − Σp</th>
          <td colspan="2">Δpₓ = {num(dP.x * 1000, 6)}</td><td colspan="2">Δpᵧ = {num(dP.y * 1000, 6)}</td>
        </tr>
      </tbody>
    </table>
  </div>
  <p class="nota">
    Unidades: kg·m/s. Se suman <b>punta con cola</b>: p<sub>B</sub> parte de la punta de p<sub>A</sub>, y la flecha blanca es Σp.
    El segmento blanco tenue del panel derecho es Σp de antes: llega exactamente a la punta de Σp′, es decir, el momento se conserva en ambos ejes.
    Ambos paneles tienen la misma escala en X y en Y.
  </p>
</figure>

<style>
  .momento { margin: 0; min-width: 0; }
  figcaption { font: 800 19px var(--f-ui); font-stretch: 78%; color: var(--tinta); margin-bottom: 12px; }
  .paneles { display: flex; gap: 14px; flex-wrap: wrap; justify-content: center; }
  svg { display: block; background: #fff; }
  .marco { fill: none; stroke: var(--tinta); }
  .rej { stroke: var(--rejilla); }
  .ejes { stroke: var(--tinta); stroke-width: 1.4; }
  .eje { fill: var(--tinta-2); font: 500 11px var(--f-ui); }
  .eje-t { fill: var(--tinta-2); font: 500 11px var(--f-ui); }
  .vec { stroke-width: 3.2; stroke-linecap: round; }
  .vec.total { stroke-width: 4.2; }
  .fantasma { stroke: #16212b; stroke-opacity: .16; stroke-width: 10; stroke-linecap: round; }
  .proy { stroke: #a67c00; stroke-dasharray: 3 3; }
  .et { font: 800 15px var(--f-ui); paint-order: stroke; stroke: #fff; stroke-width: 4px; }
  .comp { fill: var(--evidencia-texto); font: 700 12px var(--f-ui); paint-order: stroke; stroke: #fff; stroke-width: 4px; }
  .rotulos { display: flex; gap: 14px; justify-content: center; flex-wrap: wrap; margin-top: 8px; font-size: 14px; color: var(--tinta-2); }
  .rotulos span { width: min(420px, 100%); text-align: center; }
  .rotulos b { color: var(--tinta); }
  .tabla { margin-top: 14px; overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 15px; }
  th, td { padding: 8px 10px; text-align: right; border-bottom: 1px solid var(--line); font-variant-numeric: tabular-nums; }
  thead th { color: var(--tinta-2); font: 600 13px var(--f-ui); }
  td { font-weight: 600; }
  tbody th { text-align: left; font-weight: 600; color: var(--txt); white-space: nowrap; }
  .m { display: inline-block; width: 10px; height: 10px; margin-right: 8px; }
  tr.total td, tr.total th { background: var(--hundido); font-weight: 800; }
  tr.delta td, tr.delta th { color: var(--ok); text-align: center; border-bottom: 0; font-weight: 700; }
  tr.delta th { text-align: left; }
  .nota { margin: 12px 0 0; font: 400 14px/1.55 var(--f-texto); color: var(--tinta-2); max-width: 90ch; }
</style>
