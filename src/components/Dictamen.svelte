<script>
  // Dictamen pericial: una frase por vehículo, la cifra con su margen y una regla de medición
  // que muestra la banda de incertidumbre, el límite legal y lo que declaró el conductor.
  import { num } from '../physics/informe.js';
  let { a } = $props();
  const fiable = $derived(a.rec.valido);

  const ROT = { excede: 'Excede el límite', 'no excede': 'No excede el límite', indeterminado: 'No se puede afirmar' };
  const decl = (id) => (a.decl ? a.decl[`v${id}`] * 3.6 : null);

  function regla(d) {
    const dec = decl(d.id);
    const max = Math.max(d.limite, d.v0.max, dec ?? 0) * 1.18;
    const pct = (v) => Math.min(Math.max((v / max) * 100, 0), 100);
    const paso = max > 160 ? 40 : 20;
    const ticks = [];
    for (let v = 0; v <= max; v += paso) ticks.push(v);
    return { pct, ticks, dec };
  }
</script>

<div class="dictamen">
  {#each a.dict as d}
    {@const m = regla(d)}
    <article class="ent {d.id === 'A' ? 'a' : 'b'}" class:dudoso={!fiable}>
      <div class="top">
        <span class="id">{d.id}</span>
        {#if fiable}<span class="sello {d.veredicto.replace(' ', '-')}">{ROT[d.veredicto]}</span>{:else}<span class="sello indeterminado">No concluyente</span>{/if}
      </div>
      <p class="frase">
        El vehículo {d.id} circulaba a
        <span class="cifra">{num(d.v0.centro, 0)} ± {num(d.v0.semi, d.v0.semi < 1 ? 1 : 0)} <small>km/h</small></span>
        en una vía de {num(d.limite, 0)} km/h.
      </p>
      <p class="impacto">{d.fraseImpacto}</p>

      <div class="medidor" role="img" aria-label="Banda de {num(d.v0.min, 0)} a {num(d.v0.max, 0)} km/h; límite {num(d.limite, 0)} km/h">
        <div class="eje"></div>
        {#each m.ticks as v}<span class="tick" style="left:{m.pct(v)}%"><i></i><em>{v}</em></span>{/each}
        <div class="banda {d.veredicto.replace(' ', '-')}" style="left:{m.pct(d.v0.min)}%; width:{m.pct(d.v0.max) - m.pct(d.v0.min)}%"></div>
        <div class="nominal" style="left:{m.pct(d.v0.centro)}%"></div>
        <div class="limite" style="left:{m.pct(d.limite)}%"><span>límite {num(d.limite, 0)}</span></div>
        {#if m.dec !== null}
          <div class="declaro" style="left:{m.pct(m.dec)}%"><i class="tienda"></i><span>declaró {num(m.dec, 0)}</span></div>
        {/if}
      </div>

      {#if fiable}<p class="detalle">{d.detalle}</p>{:else}<p class="detalle">Es una primera estimación sin giro. No se puede concluir nada sobre el límite mientras los datos no describan un choque posible.</p>{/if}
    </article>
  {/each}
</div>

<style>
  .dictamen { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 0; border-top: 1px solid var(--tinta); }
  .ent { --c: var(--A); padding: 18px 26px 20px 20px; border-left: 6px solid var(--c); border-bottom: 1px solid var(--rejilla); background: var(--hoja); }
  .ent.b { --c: var(--B); }
  .top { display: flex; align-items: center; gap: 12px; margin-bottom: 8px; }
  .id { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 3px; background: var(--c); color: #fff; font: 800 17px var(--f-ui); }
  .sello { font: 700 14px var(--f-ui); padding-left: 10px; border-left: 4px solid; }
  .sello.excede { color: var(--bad); border-color: var(--bad); }
  .sello.no-excede { color: var(--ok); border-color: var(--ok); }
  .sello.indeterminado { color: var(--warn); border-color: var(--warn); }
  .frase { margin: 0; font: 400 21px/1.35 var(--f-texto); color: var(--tinta); }
  .cifra { display: block; margin: 2px 0 4px -2px; font: 800 64px/1 var(--f-ui); font-stretch: 68%; letter-spacing: 0; color: var(--tinta); white-space: nowrap; }
  .cifra small { font: 700 22px var(--f-ui); font-stretch: 78%; color: var(--tinta-2); }
  .dudoso .cifra { color: var(--tinta-2); text-decoration: line-through; text-decoration-thickness: 3px; }
  .dudoso .banda { opacity: .35; }
  .impacto { margin: 8px 0 26px; font: 400 15px var(--f-texto); color: var(--tinta-2); }

  .medidor { position: relative; height: 76px; margin: 0 6px 8px; }
  .eje { position: absolute; left: 0; right: 0; top: 42px; height: 2px; background: var(--tinta); }
  .tick { position: absolute; top: 44px; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; }
  .tick i { width: 1px; height: 6px; background: var(--tinta); } .tick em { font: 500 12px var(--f-ui); color: var(--tinta-2); font-style: normal; margin-top: 2px; }
  .banda { position: absolute; top: 35px; height: 16px; min-width: 6px; opacity: .92; }
  .banda.excede { background: var(--bad); } .banda.no-excede { background: var(--ok); } .banda.indeterminado { background: var(--evidencia); outline: 1px solid var(--tinta); }
  .nominal { position: absolute; top: 31px; width: 3px; height: 24px; margin-left: -1px; background: var(--tinta); }
  .limite, .declaro { position: absolute; width: 0; }
  .limite { top: 22px; height: 28px; border-left: 2px solid var(--tinta); }
  .limite span { position: absolute; top: -4px; right: 6px; white-space: nowrap; font: 600 13px var(--f-ui); color: var(--tinta); }
  .declaro { top: 0; height: 32px; }
  .declaro .tienda { position: absolute; left: -9px; top: 0; width: 18px; height: 16px; background: var(--evidencia); clip-path: polygon(50% 0, 100% 100%, 0 100%); }
  .declaro span { position: absolute; top: -2px; left: 14px; white-space: nowrap; font: 600 13px var(--f-ui); color: var(--evidencia-texto); }
  .detalle { margin: 0; font: 400 15px/1.55 var(--f-texto); color: #2b3844; max-width: 52ch; }
</style>
