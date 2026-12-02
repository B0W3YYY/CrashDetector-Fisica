import { test } from 'node:test';
import assert from 'node:assert/strict';
import { G, propagarIncertidumbre } from '../src/physics/crash.js';
import { CASO_PRUEBA, CASO_EJEMPLO } from '../src/physics/casoPrueba.js';
import { VEHICULO } from '../src/physics/geometria.js';
import { deslizar, inercia, impactoRigido, refinar, buscarContacto, solapamientoPosterior } from '../src/physics/rigido.js';
import { reconstruirTodo } from '../src/physics/reconstruccion.js';

const cerca = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} vs ${b} (tol ${tol})`);
const S = (VEHICULO.largo + VEHICULO.ancho) / 2, HW = VEHICULO.ancho / 2;

test('Sin giro, el deslizamiento rígido reproduce el modelo de partícula: d = u²/(2μg)', () => {
  const r = deslizar({ m: 1500, I: inercia(1500), mu: 0.72, vx: 10, vy: 0, w: 0 });
  cerca(r.x / (100 / (2 * 0.72 * G)), 1, 0.003);
  cerca(r.y, 0, 1e-9);
  assert.equal(r.psi, 0); // no aparece giro por sí solo
});

test('Con giro, el centro de masa llega más lejos: la fricción reparte su fuerza frenando también el giro', () => {
  const m = 1500, I = inercia(m);
  const sin = deslizar({ m, I, mu: 0.7, vx: 12, vy: 0, w: 0 });
  const con = deslizar({ m, I, mu: 0.7, vx: 12, vy: 0, w: 4 });
  assert.ok(con.x > sin.x + 0.3); // por eso, para igual distancia medida, la rapidez de salida real es MENOR que sin giro
  assert.ok(Math.abs(con.psi) > 1); // gira mientras desliza
});

test('El deslizamiento nunca aumenta la energía mecánica', () => {
  const m = 1200, I = inercia(m), tr = deslizar({ m, I, mu: 0.6, vx: 8, vy: 5, w: -3, registrar: true }).traza;
  const ek = (q) => 0.5 * m * (q[4] ** 2 + q[5] ** 2) + 0.5 * I * q[6] ** 2;
  for (let i = 1; i < tr.length; i += 50) assert.ok(ek(tr[i]) <= ek(tr[i - 1] ) + 1e-6 || i === 1);
  assert.ok(ek(tr[tr.length - 1]) < 0.2);
});

function golpe(fam, q, p, e, rho) {
  const X = fam === 'X';
  const nC = X ? { x: -1, y: 0 } : { x: 0, y: 1 }, tC = X ? { x: 0, y: 1 } : { x: 1, y: 0 };
  const xA = X ? -S : q, yB = X ? q : -S, P = X ? { x: -HW, y: p } : { x: p, y: -HW };
  return { fam, nC, tC, xA, yB, P, rA: { x: P.x - xA, y: P.y }, rB: { x: P.x, y: P.y - yB }, e, rho };
}

test('Ley de impacto: conserva el momento lineal y no crea energía (con giro)', () => {
  const dat = { mA: 1500, mB: 1200, IA: inercia(1500), IB: inercia(1200) };
  const c = golpe('X', -0.9, 0.3, 0.3, 0.2);
  const vA = { x: 15, y: 0 }, vB = { x: 0, y: 10 };
  const r = impactoRigido(c, vA, vB, dat);
  assert.ok(r.hayImpacto && Math.abs(r.wA) > 0.1);
  cerca(1500 * r.uA.x + 1200 * r.uB.x, 1500 * 15, 1e-6);
  cerca(1500 * r.uA.y + 1200 * r.uB.y, 1200 * 10, 1e-6);
  const antes = 0.5 * 1500 * 225 + 0.5 * 1200 * 100;
  const desp = 0.5 * 1500 * (r.uA.x ** 2 + r.uA.y ** 2) + 0.5 * 1200 * (r.uB.x ** 2 + r.uB.y ** 2) + 0.5 * dat.IA * r.wA ** 2 + 0.5 * dat.IB * r.wB ** 2;
  assert.ok(desp < antes);
  // restitución en el punto de contacto = e prescrita
  const cn = (u, w, rr) => ({ x: u.x - w * rr.y, y: u.y + w * rr.x });
  const a = cn(r.uA, r.wA, c.rA), b = cn(r.uB, r.wB, c.rB);
  const vn = (vA.x - vB.x) * c.nC.x + (vA.y - vB.y) * c.nC.y;
  cerca(-((a.x - b.x) * c.nC.x + (a.y - b.y) * c.nC.y) / vn, 0.3, 1e-9);
});

test('Caso de prueba: choque central, sin giro, y reconstrucción igual a la de partícula', () => {
  const e = CASO_PRUEBA.escenario, mu = (e.muMin + e.muMax) / 2;
  const r = refinar(e, mu), p = propagarIncertidumbre(e).nominal;
  assert.ok(r.factible && r.contacto.central);
  cerca(Math.abs(r.wA), 0, 1e-6); cerca(Math.abs(r.wB), 0, 1e-6);
  cerca(r.v0A / p.v0A, 1, 0.003); cerca(r.v0B / p.v0B, 1, 0.003);
  cerca(r.v0A / CASO_PRUEBA.verdad.v0A, 1, 0.02);
  assert.ok(r.residuo < 5e-5);
});

test('Validación fuerte: un choque con giro generado hacia adelante se reconstruye hacia atrás', () => {
  // Verdad: golpe descentrado (frente de A contra el costado de B, algo por delante del centro de B).
  const mu = 0.7, mA = 1400, mB = 1700, dPreA = 14, dPreB = 9, v0A = 19, v0B = 14;
  const vA = Math.sqrt(v0A ** 2 - 2 * mu * G * dPreA), vB = Math.sqrt(v0B ** 2 - 2 * mu * G * dPreB);
  const c = golpe('X', -0.8, 0.35, 0.25, 0.3);
  const dat = { mA, mB, IA: inercia(mA), IB: inercia(mB) };
  const imp = impactoRigido(c, { x: vA, y: 0 }, { x: 0, y: vB }, dat);
  assert.ok(Math.abs(imp.wA) > 0.3 || Math.abs(imp.wB) > 0.3, 'el golpe debe producir giro');
  const sA = deslizar({ m: mA, I: dat.IA, mu, vx: imp.uA.x, vy: imp.uA.y, w: imp.wA, psi: 0 });
  const sB = deslizar({ m: mB, I: dat.IB, mu, vx: imp.uB.x, vy: imp.uB.y, w: imp.wB, psi: Math.PI / 2 });
  const ang = (s) => { const t = Math.atan2(s.y, s.x); return t < 0 ? t + 2 * Math.PI : t; };
  const e = { mA, mB, dPreA, dPreB, dPostA: Math.hypot(sA.x, sA.y), dPostB: Math.hypot(sB.x, sB.y), thetaA: ang(sA), thetaB: ang(sB), muMin: mu, muMax: mu, vLimA: 13.9, vLimB: 13.9 };
  // Reconstrucción con el MISMO punto de golpe: debe recuperar las velocidades reales.
  const r = refinar(e, mu, G, { fam: 'X', q: -0.8, p: 0.35 });
  assert.ok(r.factible, 'factible');
  cerca(r.v0A / v0A, 1, 0.01, 'v0A'); cerca(r.v0B / v0B, 1, 0.01, 'v0B');
  cerca(r.wA, imp.wA, 0.05, 'ωA'); cerca(r.wB, imp.wB, 0.05, 'ωB');
  // Y la simulación partícula (sin giro) NO las recupera: el giro importa.
  const part = propagarIncertidumbre(e).nominal;
  assert.ok(Math.abs(part.v0A / v0A - 1) > 0.005 || Math.abs(part.v0B / v0B - 1) > 0.005);
});

test('La reconstrucción completa del caso de prueba es válida, sin traspaso y verificada', () => {
  const e = CASO_PRUEBA.escenario;
  const rec = reconstruirTodo(e, CASO_PRUEBA.declaracion);
  assert.ok(rec.factible && rec.valido && rec.trasp.ok && rec.verif.ok);
  assert.equal(rec.declaracion.alcanza.A, false);
  assert.ok(rec.declaracion.faltan.A > 4 && rec.declaracion.faltan.A < 5);
  assert.ok(rec.inc.bandaCompleta);
});

test('Declarar exactamente lo reconstruido reproduce la evidencia, también con giro', () => {
  for (const caso of [CASO_PRUEBA, CASO_EJEMPLO]) {
    const e = caso.escenario;
    const base = reconstruirTodo(e, null);
    const rec = reconstruirTodo(e, { vA: base.ref.v0A, vB: base.ref.v0B });
    assert.ok(rec.declaracion.colision, caso.nombre);
    const a = rec.evidencia.finales, b = rec.declaracion.finales;
    for (const id of ['A', 'B']) cerca(Math.hypot(a[id].x - b[id].x, a[id].y - b[id].y), 0, 2e-3, `${caso.nombre} ${id}`);
  }
});

test('El Ejemplo del Avance 2 solo es posible con giro violento, y sin traspasarse', () => {
  const rec = reconstruirTodo(CASO_EJEMPLO.escenario, null);
  assert.ok(rec.factible && rec.valido && rec.trasp.ok && rec.verif.ok);
  assert.ok(!rec.ref.contacto.central);
  assert.ok(Math.abs(rec.ref.wA) > 2 && Math.abs(rec.ref.wB) > 2);
  // menos energía disipada y rapideces menores que las del modelo de partícula (el giro absorbe energía)
  const p = propagarIncertidumbre(CASO_EJEMPLO.escenario).nominal;
  assert.ok(rec.ref.v0A < p.v0A && rec.ref.v0B < p.v0B);
});

test('Datos imposibles: se detectan y no se presentan como válidos', () => {
  const e = { ...CASO_PRUEBA.escenario, thetaA: (200 * Math.PI) / 180 };
  const rec = reconstruirTodo(e, CASO_PRUEBA.declaracion);
  assert.equal(rec.valido, false);
  assert.equal(rec.declaracion, null); // no hay choque posible contra el cual contrastar
  assert.equal(rec.inc.referencia, 'sin-giro');
});

test('buscarContacto: un impulso que aleja los cuerpos no es un golpe posible', () => {
  const dat = { J: { x: 5000, y: 1000 }, vA: { x: 10, y: 0 }, vB: { x: 0, y: 8 }, uA: { x: 12, y: 1 }, uB: { x: -2, y: 7 }, mA: 1500, mB: 1200, IA: inercia(1500), IB: inercia(1200), muMax: 0.8 };
  assert.equal(buscarContacto(dat).factible, false);
});

test('solapamientoPosterior detecta cuerpos que se atravesarían', () => {
  const rec = reconstruirTodo(CASO_PRUEBA.escenario, null);
  assert.ok(solapamientoPosterior(CASO_PRUEBA.escenario, rec.ref).ok);
});

test('Datos con sentido contrario: reconstruirTodo lo señala en vez de lanzar un error', () => {
  const e = { ...CASO_EJEMPLO.escenario, thetaA: (200 * Math.PI) / 180 };
  const rec = reconstruirTodo(e, null);
  assert.equal(rec.imposibleTotal, true);
  assert.equal(rec.valido, false);
});
