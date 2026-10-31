<script>
  // Fracción de la energía disipada en la deformación y presupuesto completo de energía.
  import * as d3 from 'd3';
  import { num } from '../physics/informe.js';
  let { r } = $props();

  const pct = $derived(Math.max(0, Math.min(100, r.porcentajeDisipadoChoque)));
  const arco = d3.arc().innerRadius(58).outerRadius(80).cornerRadius(5);
  const trozos = $derived(d3.pie().sort(null).padAngle(0.03)([pct, 100 - pct]));
  const kJ = (j) => num(j / 1000, 1);
  const total = $derived(r.ekInicial);
  const partes = $derived([
    { n: 'Fricción antes del choque', v: r.energiaFriccionPre, c: '#8e9d95' },
    { n: 'Deformación en el impacto', v: r.energiaDisipadaChoque, c: '#b3261e' },
    { n: 'Fricción después del choque', v: r.energiaFriccionPost, c: '#c3cdc7' },
  ]);
</script>

<div class="energia">
  <div class="dona">
    <svg viewBox="-100 -100 200 200" width="200" height="200" role="img" aria-label="{num(pct)} % de la energía del impacto se disipó en la deformación">
      <path d={arco(trozos[1])} fill="var(--rejilla)" />
      <path d={arco(trozos[0])} fill="var(--bad)" />
      <text class="gran" y="6" text-anchor="middle">{num(pct, 1)}%</text>
      <text class="peq" y="24" text-anchor="middle">de la energía</text>
      <text class="peq" y="38" text-anchor="middle">del impacto</text>
    </svg>
    <ul>
      <li><i style="background:var(--bad)"></i>Disipada (deformación, calor, sonido) <b>{kJ(r.energiaDisipadaChoque)} kJ</b></li>
      <li><i style="background:var(--rejilla);border:1px solid var(--regla)"></i>Sigue como cinética <b>{kJ(r.ekImpactoDespues)} kJ</b></li>
      {#if r.ekRotacion > 0.05}<li class="giro">de ella, en giro de los vehículos <b>{kJ(r.ekRotacion)} kJ</b></li>{/if}
    </ul>
    <p class="clase">{r.clasificacion}</p>
  </div>

  <div class="presupuesto">
    <h4>A dónde fue toda la energía</h4>
    <p class="sub">Toda la energía cinética inicial ({kJ(total)} kJ) termina disipada: Ek₀ = W<sub>fricción,pre</sub> + ΔE<sub>choque</sub> + W<sub>fricción,post</sub></p>
    <div class="barra" role="img" aria-label="Distribución de la energía">
      {#each partes as p}
        <div style="flex:{p.v}; background:{p.c}" title="{p.n}: {kJ(p.v)} kJ"><span>{num((100 * p.v) / total, 0)}%</span></div>
      {/each}
    </div>
    <ul class="leyenda">
      {#each partes as p}
        <li><i style="background:{p.c}"></i>{p.n}<b>{kJ(p.v)} kJ · {num((100 * p.v) / total, 1)} %</b></li>
      {/each}
    </ul>
  </div>
</div>

<style>
  .energia { display: grid; grid-template-columns: minmax(220px, 280px) 1fr; gap: 30px; align-items: center; }
  .dona { display: grid; justify-items: center; gap: 8px; }
  .gran { fill: var(--tinta); font: 800 38px var(--f-ui); font-stretch: 70%; } .peq { fill: var(--tinta-2); font: 500 11px var(--f-ui); }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; font-size: 14px; color: var(--tinta-2); width: 100%; }
  li { display: flex; align-items: center; gap: 8px; } li i { width: 12px; height: 12px; flex: none; }
  li b { color: var(--tinta); font: 700 14px var(--f-ui); margin-left: auto; padding-left: 10px; white-space: nowrap; }
  li.giro { padding-left: 20px; font-size: 13px; }
  .clase { margin: 4px 0 0; padding: 4px 14px; border: 2px solid var(--tinta); font: 800 16px var(--f-ui); font-stretch: 80%; text-align: center; }
  h4 { margin: 0; font: 800 20px var(--f-ui); font-stretch: 78%; }
  .sub { margin: 4px 0 16px; font: 400 15px/1.5 var(--f-texto); color: var(--tinta-2); }
  .barra { display: flex; height: 40px; gap: 2px; margin-bottom: 14px; }
  .barra div { display: grid; place-items: center; min-width: 4px; }
  .barra span { font: 800 14px var(--f-ui); color: var(--tinta); }
  .barra div:nth-child(2) span { color: #fff; }
  @media (max-width: 760px) { .energia { grid-template-columns: 1fr; } }
</style>
