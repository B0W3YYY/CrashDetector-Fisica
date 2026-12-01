// Estado global reactivo (Svelte 5 runes): formulario, análisis derivado y reproductor.
import { CASO_PRUEBA, CASO_EJEMPLO } from '../physics/casoPrueba.js';
import { analizar, casoAFormulario } from './analisis.js';

export const CASOS = { prueba: CASO_PRUEBA, ejemplo: CASO_EJEMPLO };

class Estado {
  caso = $state('prueba');
  form = $state(casoAFormulario(CASO_PRUEBA));
  analisis = $derived.by(() => analizar(this.form));
  /** true si el usuario modificó algún dato del caso cargado */
  modificado = $state(false);

  cargar(clave) {
    this.caso = clave;
    Object.assign(this.form, casoAFormulario(CASOS[clave]));
    this.modificado = false;
  }
}
export const estado = new Estado();

const suave = (x) => { const c = Math.min(Math.max(x, 0), 1); return c * c * (3 - 2 * c); };

/** Reloj de la reproducción, compartido por escenas y gráficas. */
class Reproductor {
  t = $state(0);
  tIni = $state(0);
  tMax = $state(1);
  tImpacto = $state(0);
  reproduciendo = $state(false);
  velocidad = $state(1);
  camaraLenta = $state(true);
  #raf = 0;
  #ultimo = 0;

  configurar(tIni, tMax, tImpacto) {
    this.pausar();
    this.tIni = tIni;
    this.tMax = tMax;
    this.tImpacto = tImpacto;
    this.t = tIni;
  }

  /** Cámara lenta suave alrededor del impacto. */
  factor() {
    if (!this.camaraLenta) return 1;
    return 0.16 + 0.84 * suave(Math.abs(this.t - this.tImpacto) / 0.55);
  }

  #bucle = (ahora) => {
    const dt = Math.min(Math.max((ahora - this.#ultimo) / 1000, 0), 0.1);
    this.#ultimo = ahora;
    this.t = Math.min(Math.max(this.t + dt * this.velocidad * this.factor(), this.tIni), this.tMax);
    if (this.t >= this.tMax) { this.reproduciendo = false; return; }
    this.#raf = requestAnimationFrame(this.#bucle);
  };

  reproducir() {
    if (this.t >= this.tMax) this.t = this.tIni;
    this.reproduciendo = true;
    this.#ultimo = performance.now();
    cancelAnimationFrame(this.#raf);
    this.#raf = requestAnimationFrame(this.#bucle);
  }
  pausar() { this.reproduciendo = false; cancelAnimationFrame(this.#raf); }
  alternar() { if (this.reproduciendo) this.pausar(); else this.reproducir(); }
  reiniciar() { this.t = this.tIni; this.reproducir(); }
  ir(t) { this.t = Math.min(Math.max(t, this.tIni), this.tMax); }
}
export const reproductor = new Reproductor();

/** Capas visibles de la escena. Por defecto solo lo esencial: menos ruido visual. */
class Capas {
  trayectoria = $state(true);
  huellas = $state(true);
  contornos = $state(true);
  centroMasa = $state(true);   // centro de masa de cada vehículo (con su masa) y del sistema
  distancias = $state(true);   // longitud de cada frenado, en metros, junto a la huella
  vectores = $state(false);
  seguirCamara = $state(false); // zoom automático tras el impacto; apagado para no alterar la escala
}
export const capas = new Capas();
