import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import styles from "./Sala.module.css";

/*
 Sala de exhibición en U invertida, hecha con CSS 3D (sin librerías).

   ┌──────── pared del fondo ────────┐
   │                                 │
 pared                             pared
 izquierda                       derecha
   │                                 │
         (lado abierto: la cámara)

 - La sala se arma sola según cuántas opciones haya: las paredes crecen para que quepan.
 - La cámara se mueve entre "estaciones" (posición + hacia dónde mira) y se interpola entre ellas,
   así que al arrastrar camina y gira por la sala en lugar de solo rotar.
     Modo amplio (escritorio):  [pared izquierda] ← [vista general] → [pared derecha]
     Modo estrecho (celular):   [vista general] → una estación frente a cada opción, recorriendo la U
 - Todo se mide en "unidades de mundo" (px de la escena 3D) y la escena completa se escala al ancho
   del contenedor; por eso se ve igual en cualquier pantalla del mismo modo.

 Dos formas de sala (prop `forma`):
   "recta": fondo y dos paredes laterales en ángulo recto.
   "curva": una sola pared curva (arco de ~280°) alrededor de la cámara, con piso y techo circulares.
            Las placas quedan todas a la misma distancia: girar es literalmente "mirar alrededor".

 Props:
   items      [{ clave, contenido }]   contenido = placa de React (botón o enlace)
   anchoItem  ancho en px de una placa (para calcular distancias de cámara)
   forma      "recta" | "curva"
   letrero    { texto, logo }  letrero sobre la pared del fondo (decorativo). Con logo se muestra
              como caja de luz blanca con el logo; sin logo, el texto grande.
   entrarA    clave de una opción: la cámara se acerca a ella (efecto de "entrar")
*/

export const MAX_SALA = 14; // 3 por lado + 8 al fondo (dos filas) en escritorio

const MODOS = {
  amplio: {
    anchoEscena: 1600, // unidades de mundo que caben a lo ancho del contenedor
    perspectiva: 900,
    altoSala: 1200,
    maxLado: 3,
    maxFilaFondo: 4,
    separacion: 70, // espacio entre placas en la pared
    paredMin: 1400,
    fondoMin: 950,
    llenado: 0.64, // qué parte del ancho de la pantalla ocupa la pared del fondo en la vista general
    altoPlaca: 360,
  },
  estrecho: {
    anchoEscena: 620,
    perspectiva: 400,
    altoSala: 760,
    maxLado: 99,
    maxFilaFondo: 99,
    separacion: 90, // menos espacio: las placas vecinas se asoman en la orilla e invitan a deslizar
    paredMin: 760,
    fondoMin: 760,
    llenado: 0.94,
    altoPlaca: 360,
  },
};
const MARGEN = 150; // espacio libre entre la última placa y la esquina
const Y_FILA = 60; // las placas van un poco abajo del centro: arriba queda lugar para el letrero
const PASO_FILA = 390; // distancia vertical entre filas cuando hay dos
// Sala curva
const ARCO_PARED = 280; // grados que cubre la pared curva (el hueco queda detrás de la cámara)
const ARCO_MAX_PLACAS = 120; // grados máximos que ocupan las placas
const GRADOS_PANEL = 10; // la curva se arma con paneles planos de este ancho angular
const RADIO_MIN = { amplio: 950, estrecho: 760 };
/*
 Las placas son planas y la pared es curva. Si una placa (con su sombra) queda tan cerca de la
 pared que sus orillas "entran" en los paneles vecinos, el navegador ya no sabe qué dibujar
 encima y corta pedazos (pasaba en iPhone en la sala de marcas, que tiene el radio más chico).
 Por eso la separación se calcula: lo que se mete la curva a esa distancia del centro + margen.
*/
const separacionCurva = (R, mitad) => Math.max(40, R - Math.sqrt(Math.max(0, R * R - mitad * mitad)) + 28);
const GLIDE = 380; // al entrar a una sala la cámara empieza un poco atrás y avanza
const SUAVIDAD = 0.12;

const reducirMovimiento = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const lerp = (a, b, t) => a + (b - a) * t;
const limitar = (v, min, max) => Math.max(min, Math.min(max, v));

/** Cuántas placas van en cada pared [izquierda, fondo, derecha]. Los lados quedan iguales para que la U sea simétrica. */
function repartir(n, cfg) {
  let lado = n < 3 ? 0 : Math.min(cfg.maxLado, Math.round(n * 0.25));
  const maxFondo = cfg.maxFilaFondo * (cfg.maxFilaFondo === 99 ? 1 : 2);
  if (n - 2 * lado > maxFondo) lado = Math.min(cfg.maxLado, Math.ceil((n - maxFondo) / 2));
  return [lado, n - 2 * lado, lado];
}

/** Calcula paredes, posición de cada placa y estaciones de la cámara. */
function construir(n, modo, anchoItem, altoEscena, forma) {
  if (forma === "curva") return construirCurva(n, modo, anchoItem, altoEscena);
  const cfg = MODOS[modo];
  const P = cfg.perspectiva;
  const tanH = cfg.anchoEscena / 2 / P;
  const tanV = altoEscena / 2 / P;
  const paso = anchoItem + cfg.separacion;
  const [nIzq, nFondo, nDer] = repartir(n, cfg);

  const filasFondo = modo === "amplio" && nFondo > cfg.maxFilaFondo ? 2 : 1;
  const colsFondo = Math.ceil(nFondo / filasFondo);
  const pasoFila = PASO_FILA;

  const W = Math.max(cfg.paredMin, colsFondo * paso + 2 * MARGEN);
  const zonaLado = Math.max(nIzq, nDer) * paso;
  const D = Math.max(cfg.fondoMin, zonaLado + 2 * MARGEN);
  const yTecho = -cfg.altoSala * 0.44;
  const ySuelo = cfg.altoSala * 0.56;

  // ---------- Placas ----------
  const lugares = [];
  for (let i = 0; i < nIzq; i++) {
    // de frente hacia el fondo: así el recorrido sigue la U
    const z = -D + MARGEN + paso * (nIzq - 1 - i + 0.5);
    lugares.push({ pared: "izquierda", x: -W / 2, y: Y_FILA, z });
  }
  for (let i = 0; i < nFondo; i++) {
    const fila = filasFondo === 2 ? Math.floor(i / colsFondo) : 0;
    const enFila = filasFondo === 2 ? Math.min(colsFondo, nFondo - fila * colsFondo) : nFondo;
    const col = i - fila * colsFondo;
    const y = Y_FILA + (filasFondo === 2 ? (fila === 0 ? -pasoFila / 2 : pasoFila / 2) : 0);
    lugares.push({ pared: "fondo", x: (col - (enFila - 1) / 2) * paso, y, z: -D });
  }
  for (let i = 0; i < nDer; i++) {
    const z = -D + MARGEN + paso * (i + 0.5);
    lugares.push({ pared: "derecha", x: W / 2, y: Y_FILA, z });
  }

  /** Posición de la cámara para mirar de frente un punto de una pared a distancia d. */
  const frente = (l, d) =>
    l.pared === "fondo"
      ? { x: l.x, z: l.z + d, yaw: 0 }
      : l.pared === "izquierda"
        ? { x: l.x + d, z: l.z, yaw: -90 }
        : { x: l.x - d, z: l.z, yaw: 90 };

  // ---------- Estaciones ----------
  const general = { x: 0, z: W / 2 / (tanH * cfg.llenado) - D, yaw: 0 };
  let estaciones;
  let estacionDe; // índice de estación de cada placa
  let inicio;
  if (modo === "amplio") {
    const centroLado = -D + MARGEN + zonaLado / 2;
    // Distancia para ver toda la pared lateral con aire alrededor (no solo las placas)
    const d = Math.min(W - 250, Math.max(zonaLado / 2 / (tanH * 0.5), (cfg.altoPlaca / 2 + 90) / (tanV * 0.75)));
    const lados = nIzq > 0;
    // Las paredes laterales se miran un poco en diagonal (no de frente): así se ve la esquina
    // con la pared del fondo y se conserva la sensación de estar dentro de la sala.
    const a = (25 * Math.PI) / 180;
    const deLado = (signo) => ({
      x: signo * (-W / 2 + d * Math.cos(a)),
      z: centroLado + d * Math.sin(a),
      yaw: signo * -(90 - 25),
    });
    estaciones = lados ? [deLado(1), general, deLado(-1)] : [general];
    inicio = lados ? 1 : 0;
    estacionDe = lugares.map((l) => (!lados ? 0 : l.pared === "izquierda" ? 0 : l.pared === "fondo" ? 1 : 2));
  } else {
    // En celular no hay vista general (las placas se verían diminutas): una estación por placa.
    // La placa ocupa ~60 % del ancho y deja espacio arriba y abajo para los controles de la página.
    const d = Math.max(anchoItem / (2 * tanH * 0.62), (cfg.altoPlaca / 2 + 60) / (tanV * 0.55));
    estaciones = lugares.length ? lugares.map((l) => frente(l, d)) : [general];
    inicio = Math.max(0, lugares.findIndex((l) => l.pared === "fondo")); // empieza mirando al fondo
    estacionDe = lugares.map((_, i) => i);
  }
  const acercamientos = lugares.map((l) => frente(l, 230)); // para el efecto de "entrar"

  // Las paredes laterales siguen hacia la cámara: al girar nunca se ve el vacío.
  const zFrente = Math.max(...estaciones.map((e) => e.z)) + GLIDE + 900;
  return { forma: "recta", cfg, W, D, yTecho, ySuelo, zFrente, lugares, estaciones, estacionDe, inicio, acercamientos };
}

/*
 Sala curva. Ángulos en grados medidos desde el frente (-z), positivos a la derecha:
 un punto a ángulo θ y radio R está en x = R·sen θ, z = -R·cos θ, y se gira -θ para mirar al centro.
*/
function construirCurva(n, modo, anchoItem, altoEscena) {
  const cfg = MODOS[modo];
  const P = cfg.perspectiva;
  const tanH = cfg.anchoEscena / 2 / P;
  const tanV = altoEscena / 2 / P;
  const paso = anchoItem + cfg.separacion;
  const rad = (g) => (g * Math.PI) / 180;

  const filas = modo === "amplio" && n > 6 ? 2 : 1;
  const cols = Math.ceil(n / filas);
  // El radio crece si las placas no caben en el arco máximo
  const R = Math.max(RADIO_MIN[modo], (cols * paso) / rad(ARCO_MAX_PLACAS));
  const pasoAng = (paso / R) * (180 / Math.PI);
  const yTecho = -cfg.altoSala * 0.44;
  const ySuelo = cfg.altoSala * 0.56;

  const lugares = [];
  for (let i = 0; i < n; i++) {
    const fila = filas === 2 ? Math.floor(i / cols) : 0;
    const enFila = filas === 2 ? Math.min(cols, n - fila * cols) : n;
    const col = i - fila * cols;
    const ang = (col - (enFila - 1) / 2) * pasoAng;
    const y = Y_FILA + (filas === 2 ? (fila === 0 ? -PASO_FILA / 2 : PASO_FILA / 2) : 0);
    lugares.push({ pared: "curva", ang, x: R * Math.sin(rad(ang)), y, z: -R * Math.cos(rad(ang)) });
  }

  /** Cámara a distancia d de un punto de la pared, mirándolo de frente. */
  const frente = (l, d) => ({
    x: l.x - d * Math.sin(rad(l.ang)),
    z: l.z + d * Math.cos(rad(l.ang)),
    yaw: l.ang,
  });

  // Vista general: la cámara se aleja hacia el hueco hasta que caben todas las placas.
  const angMax = ((cols - 1) / 2) * pasoAng;
  const t = rad(Math.min(80, angMax + 14));
  const kAncho = Math.sin(t) / (tanH * 0.95) - Math.cos(t);
  // También debe caber de alto: el letrero arriba y la fila de abajo, con aire para los controles de la página
  const arriba = Math.abs(yTecho + 110 - 75);
  const abajo = Y_FILA + (filas === 2 ? PASO_FILA / 2 : 0) + cfg.altoPlaca / 2;
  const kAlto = (Math.max(arriba, abajo) + 150) / tanV / R - 1;
  const k = Math.max(0.3, kAncho, kAlto);
  const general = { x: 0, z: R * Math.min(k, 0.85), yaw: 0 };

  let estaciones;
  let estacionDe;
  let inicio;
  if (modo === "amplio") {
    // A los lados: desde el centro, girando hacia las placas de la orilla
    // A los lados: un poco atrás del centro, girando hacia las placas de la orilla
    const giro = Math.max(30, angMax * 0.6);
    const hayLados = n > 2;
    const zLado = general.z * 0.6;
    estaciones = hayLados
      ? [{ x: 0, z: zLado, yaw: -giro }, general, { x: 0, z: zLado, yaw: giro }]
      : [general];
    inicio = hayLados ? 1 : 0;
    estacionDe = lugares.map((l) => (!hayLados ? 0 : l.ang < -giro / 2 ? 0 : l.ang > giro / 2 ? 2 : 1));
  } else {
    // Sin vista general en celular: una estación por placa, empezando por la del centro
    const d = Math.max(anchoItem / (2 * tanH * 0.62), (cfg.altoPlaca / 2 + 60) / (tanV * 0.55));
    estaciones = lugares.length ? lugares.map((l) => frente(l, Math.min(d, R - 60))) : [general];
    inicio = Math.max(0, Math.floor((lugares.length - 1) / 2));
    estacionDe = lugares.map((_, i) => i);
  }
  const acercamientos = lugares.map((l) => frente(l, 230));

  // Paneles de la pared curva
  const cuantos = Math.round(ARCO_PARED / GRADOS_PANEL);
  const anchoPanel = 2 * R * Math.tan(rad(GRADOS_PANEL / 2)) + 2; // +2: sin rendijas entre paneles
  const paneles = Array.from({ length: cuantos }, (_, i) => -ARCO_PARED / 2 + GRADOS_PANEL * (i + 0.5));

  return { forma: "curva", cfg, R, yTecho, ySuelo, lugares, estaciones, estacionDe, inicio, acercamientos, paneles, anchoPanel };
}

/** Pose de la cámara en la posición s (puede ser fraccionaria: entre dos estaciones). */
function poseEn(estaciones, s) {
  const i = limitar(Math.floor(s), 0, estaciones.length - 1);
  const j = Math.min(i + 1, estaciones.length - 1);
  const t = limitar(s - i, 0, 1);
  const a = estaciones[i];
  const b = estaciones[j];
  return { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), yaw: lerp(a.yaw, b.yaw, t) };
}

/* Coloca una cara: primero se centra en su origen, luego se gira y se lleva a su lugar. */
const cara = (ancho, alto, x, y, z, giro = "") => ({
  width: ancho,
  height: alto,
  transform: `translate3d(${x}px, ${y}px, ${z}px) ${giro} translate(-50%, -50%)`,
});

export default function Sala({ items = [], anchoItem = 280, forma = "recta", letrero = null, entrarA = null }) {
  const refEscena = useRef(null);
  const refMundo = useRef(null);
  const [caja, setCaja] = useState(() => ({ ancho: window.innerWidth, alto: 600 }));

  useLayoutEffect(() => {
    const el = refEscena.current;
    if (!el) return;
    const medir = () => setCaja({ ancho: el.clientWidth, alto: el.clientHeight });
    medir();
    if (!window.ResizeObserver) return;
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const modo = caja.ancho >= 760 && caja.ancho / Math.max(1, caja.alto) >= 1.1 ? "amplio" : "estrecho";
  const escala = caja.ancho / MODOS[modo].anchoEscena;
  const altoEscena = caja.alto / escala;
  const g = useMemo(
    () => construir(items.length, modo, anchoItem, altoEscena, forma),
    [items.length, modo, anchoItem, altoEscena, forma]
  );

  // ---------- Cámara ----------
  const cam = useRef(null); // pose actual
  const obj = useRef({ s: g.inicio }); // posición objetivo en el recorrido
  const geo = useRef(g);
  geo.current = g;
  const entrar = useRef(null);
  entrar.current = entrarA;
  const claves = useRef([]);
  claves.current = items.map((it) => it.clave);
  const [estacion, setEstacion] = useState(g.inicio);

  // Si cambia la cantidad de estaciones (otro modo), se vuelve al inicio del recorrido.
  const cuantas = g.estaciones.length;
  useEffect(() => {
    obj.current.s = geo.current.inicio;
    setEstacion(geo.current.inicio);
  }, [cuantas, modo]);

  const refBucle = useRef({ id: 0, activo: false });
  const despertar = useRef(() => {});
  useLayoutEffect(() => {
    const b = refBucle.current;
    let ultimo = "";
    const destino = () => {
      const gg = geo.current;
      const k = entrar.current == null ? -1 : claves.current.indexOf(entrar.current);
      return k >= 0 && gg.acercamientos[k] ? gg.acercamientos[k] : poseEn(gg.estaciones, obj.current.s);
    };
    if (!cam.current) {
      const d = destino();
      cam.current = reducirMovimiento() ? { ...d } : { ...d, z: d.z + GLIDE };
    }
    const paso = () => {
      const c = cam.current;
      const d = destino();
      // Al "entrar" a una marca la cámara avanza más rápido, antes de que termine el fundido
      const k = reducirMovimiento() ? 1 : entrar.current != null ? 0.16 : SUAVIDAD;
      c.x += (d.x - c.x) * k;
      c.z += (d.z - c.z) * k;
      c.yaw += (d.yaw - c.yaw) * k;
      const quieta = Math.abs(d.x - c.x) < 0.1 && Math.abs(d.z - c.z) < 0.1 && Math.abs(d.yaw - c.yaw) < 0.02;
      if (quieta) Object.assign(c, d);
      const P = geo.current.cfg.perspectiva;
      const t = `translateZ(${P}px) rotateY(${c.yaw.toFixed(3)}deg) translate3d(${(-c.x).toFixed(2)}px, 0px, ${(-c.z).toFixed(2)}px)`;
      if (t !== ultimo && refMundo.current) {
        refMundo.current.style.transform = t;
        ultimo = t;
      }
      if (quieta) {
        b.activo = false;
        return;
      }
      b.id = requestAnimationFrame(paso);
    };
    despertar.current = () => {
      if (b.activo) return;
      b.activo = true;
      b.id = requestAnimationFrame(paso);
    };
    b.activo = true;
    paso();
    return () => {
      cancelAnimationFrame(b.id);
      b.activo = false;
    };
  }, []);

  // Cualquier cambio de geometría o de "entrar" vuelve a mover la cámara.
  useLayoutEffect(() => {
    despertar.current();
  });

  function irA(s) {
    const ultima = geo.current.estaciones.length - 1;
    const destino = limitar(Math.round(s), 0, ultima);
    obj.current.s = destino;
    setEstacion(destino);
    despertar.current();
  }

  // ---------- Arrastre ----------
  const arrastre = useRef(null);
  const movido = useRef(0);

  function alPresionar(e) {
    movido.current = 0; // antes de cualquier return: si no, se puede perder el siguiente clic
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (e.target.closest("[data-hud]")) return;
    const pxPorEstacion = caja.ancho * (modo === "amplio" ? 0.42 : 0.6);
    arrastre.current = { x: e.clientX, inicio: obj.current.s };

    const mover = (ev) => {
      const a = arrastre.current;
      if (!a) return;
      const dx = ev.clientX - a.x;
      movido.current = Math.max(movido.current, Math.abs(dx));
      // "Agarras" la sala: arrastrar a la izquierda te lleva hacia la derecha del recorrido.
      obj.current.s = limitar(a.inicio - dx / pxPorEstacion, 0, geo.current.estaciones.length - 1);
      despertar.current();
    };
    const soltar = () => {
      const a = arrastre.current;
      arrastre.current = null;
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
      window.removeEventListener("pointercancel", soltar);
      if (!a) return;
      // Con mover un 20 % de estación basta para pasar a la siguiente.
      const delta = obj.current.s - a.inicio;
      const base = Math.round(a.inicio);
      irA(Math.abs(delta) < 0.2 ? base : base + Math.sign(delta) * Math.max(1, Math.round(Math.abs(delta))));
    };
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
    window.addEventListener("pointercancel", soltar);
  }

  function alRodar(e) {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || Math.abs(e.deltaX) < 8) return;
    irA(obj.current.s + Math.sign(e.deltaX));
  }

  function alTeclear(e) {
    if (e.key === "ArrowLeft") irA(obj.current.s - 1);
    else if (e.key === "ArrowRight") irA(obj.current.s + 1);
    else return;
    e.preventDefault();
  }

  // Un arrastre no cuenta como clic. En celular, tocar una placa que no está al frente primero la trae.
  function alHacerClic(e, i) {
    if (movido.current > 6) {
      e.preventDefault();
      e.stopPropagation();
      movido.current = 0;
      return;
    }
    const s = geo.current.estacionDe[i];
    if (modo === "estrecho" && s !== estacion) {
      e.preventDefault();
      e.stopPropagation();
      irA(s);
    }
  }

  // Al llegar con Tab a una placa, la cámara va hacia ella (con clic de mouse no).
  function alEnfocar(e, i) {
    try {
      if (!e.target.matches(":focus-visible")) return;
    } catch {
      return;
    }
    irA(geo.current.estacionDe[i]);
  }

  // ---------- Dibujo ----------
  const { yTecho, ySuelo, lugares } = g;
  const alto = ySuelo - yTecho;
  const yMedio = (yTecho + ySuelo) / 2;
  // El letrero (con su resplandor) no debe tocar el plano del techo: si lo toca,
  // Chrome ordena mal las capas 3D y el techo lo tapa.
  const yLetrero = yTecho + 110;

  const placa = (l, i, style) => (
    <li
      key={items[i].clave}
      className={styles.lugar}
      style={style}
      onClickCapture={(e) => alHacerClic(e, i)}
      onFocusCapture={(e) => alEnfocar(e, i)}
    >
      {items[i].contenido}
    </li>
  );

  /* Letrero: caja de luz blanca con el logo de la marca, o texto grande si no hay logo. */
  const contenidoLetrero = letrero?.logo ? (
    <span className={styles.cajaLuz}>
      <img src={letrero.logo} alt="" draggable={false} />
    </span>
  ) : (
    <span className={styles.letreroTexto}>{letrero?.texto}</span>
  );

  let mundo;
  if (g.forma === "curva") {
    const { R, paneles, anchoPanel } = g;
    const sepPlacas = separacionCurva(R, anchoItem / 2 + 40); // + sombra de la placa
    const mitadLetrero = letrero?.logo ? 280 : ((letrero?.texto?.length ?? 0) * 0.95 * 96) / 2 + 20;
    const sepLetrero = separacionCurva(R, mitadLetrero);
    const enArco = (ang, y, radio = R) =>
      cara(0, 0, radio * Math.sin((ang * Math.PI) / 180), y, -radio * Math.cos((ang * Math.PI) / 180), `rotateY(${-ang}deg)`);
    mundo = (
      <>
        <div className={`${styles.cara} ${styles.piso} ${styles.pisoCurvo}`} style={cara(2 * R + 40, 2 * R + 40, 0, ySuelo, 0, "rotateX(90deg)")} aria-hidden="true" />
        <div className={`${styles.cara} ${styles.techo} ${styles.techoCurvo}`} style={cara(2 * R + 40, 2 * R + 40, 0, yTecho, 0, "rotateX(-90deg)")} aria-hidden="true" />
        {paneles.map((ang) => {
          // Luz de reflector pintada en la pared detrás de cada placa (no como capa aparte:
          // una capa más ancha que la placa volvería a cruzarse con los paneles)
          const cerca = Math.min(...lugares.map((l) => Math.abs(l.ang - ang)), 999);
          const luz = Math.max(0, 1 - cerca / 16) * 0.26;
          return (
            <div
              key={ang}
              className={`${styles.cara} ${styles.pared} ${styles.panel}`}
              style={{
                ...cara(anchoPanel, alto, R * Math.sin((ang * Math.PI) / 180), yMedio, -R * Math.cos((ang * Math.PI) / 180), `rotateY(${-ang}deg)`),
                // la luz viene del frente de la sala: los paneles de las orillas se ven más oscuros
                "--sombra": Math.min(0.8, Math.abs(ang) / 160).toFixed(2),
                "--luz": luz.toFixed(3),
              }}
              aria-hidden="true"
            />
          );
        })}
        {letrero && (
          <div className={`${styles.cara} ${styles.letrero}`} style={{ ...enArco(0, yLetrero, R - sepLetrero), width: "auto", height: "auto" }} aria-hidden="true">
            {contenidoLetrero}
          </div>
        )}
        <ul className={`${styles.placasCurvas} ${styles.sinHalo}`} aria-label="Exhibición">
          {lugares.map((l, i) =>
            placa(l, i, { ...enArco(l.ang, l.y, R - sepPlacas), width: "auto", height: "auto", left: 0, top: 0, transformOrigin: "0 0" })
          )}
        </ul>
      </>
    );
  } else {
    const { W, D, zFrente } = g;
    const largoLado = zFrente + D;
    const zLado = (zFrente - D) / 2;
    /** Coordenadas de la placa dentro de su pared (respecto al centro de la pared). */
    const enPared = (l) => {
      const u = l.pared === "fondo" ? l.x : l.pared === "izquierda" ? zLado - l.z : l.z - zLado;
      return { left: `calc(50% + ${u}px)`, top: `calc(50% + ${l.y - yMedio}px)` };
    };
    const placas = (pared, etiqueta) => {
      const lista = lugares.map((l, i) => ({ l, i })).filter(({ l }) => l.pared === pared);
      if (!lista.length) return null;
      return (
        <ul className={styles.placas} aria-label={etiqueta}>
          {lista.map(({ l, i }) => placa(l, i, enPared(l)))}
        </ul>
      );
    };
    mundo = (
      <>
        <div className={`${styles.cara} ${styles.piso}`} style={cara(W, largoLado, 0, ySuelo, zLado, "rotateX(90deg)")} aria-hidden="true" />
        <div className={`${styles.cara} ${styles.techo}`} style={cara(W, largoLado, 0, yTecho, zLado, "rotateX(-90deg)")} aria-hidden="true" />
        <div className={`${styles.cara} ${styles.pared} ${styles.lateral} ${styles.izquierda}`} style={cara(largoLado, alto, -W / 2, yMedio, zLado, "rotateY(90deg)")}>
          {placas("izquierda", "Pared izquierda")}
        </div>
        <div className={`${styles.cara} ${styles.pared} ${styles.fondo}`} style={cara(W, alto, 0, yMedio, -D)}>
          {letrero && (
            <div className={styles.letrero} style={{ left: "50%", top: `calc(50% + ${yLetrero - yMedio}px)`, transform: "translate(-50%, -50%)" }} aria-hidden="true">
              {contenidoLetrero}
            </div>
          )}
          {placas("fondo", "Pared del fondo")}
        </div>
        <div className={`${styles.cara} ${styles.pared} ${styles.lateral} ${styles.derecha}`} style={cara(largoLado, alto, W / 2, yMedio, zLado, "rotateY(-90deg)")}>
          {placas("derecha", "Pared derecha")}
        </div>
      </>
    );
  }

  const ultima = g.estaciones.length - 1;
  const textoFlechas =
    modo === "amplio" ? ["Mirar a la izquierda", "Mirar a la derecha"] : ["Opción anterior", "Opción siguiente"];
  const P = g.cfg.perspectiva;

  return (
    <div
      ref={refEscena}
      className={styles.escena}
      role="group"
      aria-label="Sala de exhibición. Arrastra o usa las flechas del teclado para recorrerla."
      tabIndex={0}
      onPointerDown={alPresionar}
      onKeyDown={alTeclear}
      onWheel={alRodar}
      onScroll={(e) => e.currentTarget.scrollTo(0, 0)}
    >
      <div
        className={styles.lente}
        style={{ width: g.cfg.anchoEscena, height: altoEscena, transform: `scale(${escala})`, perspective: `${P}px` }}
      >
        <div ref={refMundo} className={styles.mundo}>
          {mundo}
        </div>
      </div>

      <div className={styles.vineta} aria-hidden="true" />

      {modo === "estrecho" && ultima > 0 && (
        <div className={styles.puntos} aria-hidden="true">
          {g.estaciones.map((_, i) => (
            <span key={i} className={`${styles.punto} ${i === estacion ? styles.activo : ""}`} />
          ))}
        </div>
      )}

      {ultima > 0 && (
        <>
          <button
            type="button"
            className={`${styles.flecha} ${styles.izq}`}
            data-hud
            aria-label={textoFlechas[0]}
            disabled={estacion <= 0}
            onClick={() => irA(estacion - 1)}
          >
            ‹
          </button>
          <button
            type="button"
            className={`${styles.flecha} ${styles.der}`}
            data-hud
            aria-label={textoFlechas[1]}
            disabled={estacion >= ultima}
            onClick={() => irA(estacion + 1)}
          >
            ›
          </button>
        </>
      )}
    </div>
  );
}
