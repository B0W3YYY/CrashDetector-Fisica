import { test } from 'node:test';
import assert from 'node:assert/strict';
import { propagarIncertidumbre } from '../src/physics/crash.js';
import { derivarColision, simularPar } from '../src/physics/declaracion.js';
import { CASO_PRUEBA } from '../src/physics/casoPrueba.js';
import {
  VEHICULO, rectangulo, penetracion, configurarContacto, ubicarEnContacto, verificarSinTraspaso,
} from '../src/physics/geometria.js';
import { pieEscenaDeclarada } from '../src/physics/informe.js';

const cerca = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} vs ${b}`);
const rA = (x, y) => rectangulo(x, y, 0);
const rB = (x, y) => rectangulo(x, y, Math.PI / 2);

test('SAT: separados, tangentes y solapados', () => {
  assert.equal(penetracion(rA(0, 0), rA(10, 0)), 0);
  assert.equal(penetracion(rA(0, 0), rA(VEHICULO.largo, 0)), 0); // tangentes
  cerca(penetracion(rA(0, 0), rA(VEHICULO.largo - 0.5, 0)), 0.5, 1e-12);
  assert.ok(penetracion(rA(0, 0), rB(0, 0)) > 1); // centros coincidentes: lo que hacía el modelo de punto
});

test('SAT es simétrico y respeta la rotación', () => {
  const a = rectangulo(0, 0, 0.3), b = rectangulo(2.5, 1, 1.1);
  cerca(penetracion(a, b), penetracion(b, a), 1e-12);
  assert.ok(penetracion(rectangulo(0, 0, Math.PI / 4), rectangulo(4, 0, 0)) > 0.3); // la diagonal sí alcanza
  assert.equal(penetracion(rectangulo(0, 0, Math.PI / 4), rectangulo(5, 0, 0)), 0);
});

test('Contacto del caso de prueba: tangente, central y con rozamiento posible', () => {
  const e = CASO_PRUEBA.escenario;
  const col = derivarColision(e, propagarIncertidumbre(e).nominal);
  const geo = configurarContacto(col);
  assert.ok(geo.posible && geo.central);
  assert.equal(geo.cara, 'frente de A contra el costado de B');
  // En el instante del impacto los rectángulos están exactamente tangentes.
  const a = rA(geo.xA, 0), b = rB(0, geo.yB);
  assert.equal(penetracion(a, b), 0);
  assert.ok(penetracion(rA(geo.xA + 0.01, 0), b) > 0); // un poco más adelante ya se tocarían
  assert.ok(geo.muNecesario > 0.2 && geo.muNecesario < 0.35);
  // el punto de contacto está sobre ambas superficies
  cerca(geo.punto.x, -VEHICULO.ancho / 2, 1e-12);
});

test('Contacto: la línea de centros es paralela al impulso (choque central)', () => {
  const e = CASO_PRUEBA.escenario;
  const col = derivarColision(e, propagarIncertidumbre(e).nominal);
  const geo = configurarContacto(col);
  const sx = geo.xA - 0, sy = 0 - geo.yB; // CM_A − CM_B
  cerca((sx * col.n.y - sy * col.n.x) / Math.hypot(sx, sy), 0, 1e-12);
});

test('Evidencia y declaración del caso de prueba nunca se traspasan', () => {
  const e = CASO_PRUEBA.escenario;
  const inc = propagarIncertidumbre(e);
  for (const decl of [CASO_PRUEBA.declaracion, { vA: inc.nominal.v0A * 1.1, vB: inc.nominal.v0B * 1.1 }, null]) {
    const par = simularPar(e, inc.nominal, decl);
    const geo = configurarContacto(par.colision);
    assert.ok(verificarSinTraspaso(ubicarEnContacto(par.evidencia, geo)).ok, 'evidencia');
    if (par.declaracion) assert.ok(verificarSinTraspaso(ubicarEnContacto(par.declaracion, geo)).ok, 'declaración');
  }
});

test('Reubicar no cambia la dinámica: los desplazamientos posteriores siguen siendo dPost', () => {
  const e = CASO_PRUEBA.escenario;
  const inc = propagarIncertidumbre(e);
  const par = simularPar(e, inc.nominal, null);
  const geo = configurarContacto(par.colision);
  const vis = ubicarEnContacto(par.evidencia, geo);
  const u = vis.finales;
  cerca(Math.hypot(u.A.x - geo.xA, u.A.y), e.dPostA, 1e-6);
  cerca(Math.hypot(u.B.x, u.B.y - geo.yB), e.dPostB, 1e-6);
  // los cuerpos no giran: orientación fija
  assert.ok(vis.muestras.every((m) => m.rA === 0 && m.rB === Math.PI / 2));
  // y el instante del impacto, A y B están tangentes
  const i = vis.muestras.findIndex((m) => m.t >= vis.tImpacto);
  assert.ok(penetracion(rectangulo(vis.muestras[i].xA, vis.muestras[i].yA, 0), rectangulo(vis.muestras[i].xB, vis.muestras[i].yB, Math.PI / 2)) < 0.1);
});

test('Datos imposibles se detectan: normal casi tangencial no es central y exige rozamiento alto', () => {
  const geo = configurarContacto({ n: { x: -Math.cos(0.9), y: Math.sin(0.9) } });
  assert.equal(geo.central, false);
  assert.ok(geo.muNecesario > 0.8 || geo.desfase > 0);
  const sin = configurarContacto({ n: null });
  assert.equal(sin.posible, false);
});

test('pieEscenaDeclarada: hipótesis condicional y la conclusión de imposibilidad', () => {
  const sim = { colision: false, alcanza: { A: false, B: true }, faltan: { A: 4.4, B: 0 } };
  const p = pieEscenaDeclarada(null, sim);
  assert.match(p.negrita, /Si esto fuera cierto/);
  assert.match(p.texto, /el vehículo A se detendría a 4,4 m/);
  assert.match(p.texto, /el choque sí ocurrió/);
  assert.equal(p.alerta, true);
});
