import { useEffect, useLayoutEffect, useRef, useState } from "react";
import styles from "./Cinta.module.css";

/*
 Cinta infinita en línea recta (CSS, sin librerías).
 Las opciones van en una fila que se arrastra de lado a lado; al llegar al final vuelve a salir la primera.
 La cámara no se mueve: solo se mueve la cinta.

 - Si las opciones CABEN en pantalla, se muestran quietas y centradas (no hace falta girar nada).
 - Si NO caben, la cinta gira y, si hace falta, se repiten opciones para que nunca se vea un hueco.
   Las copias son solo visuales: no reciben foco con Tab ni las lee el lector de pantalla.
 - Al soltar, la cinta se acomoda con una opción al centro. Tocar una opción lateral la centra;
   tocarla estando al centro la activa.
*/
const HUECO_BASE = 20; // px entre placas si no se indica `hueco`
const MARGEN = 32; // px libres a cada lado para considerar que las opciones "caben"
const SIEMPRE_CINTA = false; // true: gira aunque quepan (se repiten las opciones)
const RADIO_CURVA = 800; // px. 0 = cinta recta. Menor radio = curva más marcada (prueba entre 800 y 1600). Con pocas opciones hace falta un radio chico para que la curva se note
const CONCAVA = true; // true: la cinta te rodea (los lados se acercan y miran hacia ti). false: curva hacia afuera
const ZOOM = 0.22; // cuánto crece la cinta al entrar a una marca
// Las opciones que se alejan del centro se encogen, pierden opacidad y se desenfocan un poco.
const ESCALA_LEJOS = 0.8; // tamaño a una placa de distancia (1 = sin cambio)
const OPACIDAD_LEJOS = 0.85; // opacidad a una placa de distancia (1 = sin cambio). Menos de 0.8 baja el contraste del texto de WCAG AA
const DESENFOQUE_PX = 2; // desenfoque a una placa de distancia (0 = sin desenfoque)

const mod = (a, b) => ((a % b) + b) % b;
const reducirMovimiento = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* Posición, tamaño y atenuación de la opción `s` según cuánto se ha corrido la cinta (x). */
function calcular(s, x, g) {
  // Distancia al centro, en px. Girando: da la vuelta (mod). Quietas: el grupo queda centrado y sin dar la vuelta.
  let u = g.girar
    ? mod(s * g.paso + x + g.largo / 2, g.largo) - g.largo / 2
    : s * g.paso - ((g.n - 1) * g.paso) / 2;
  // Fuera de pantalla: las copias se ocultan y las originales esperan justo afuera del borde
  // (siguen visibles para poder llegar a ellas con Tab; al enfocarlas la cinta las centra).
  // Si se dejaran en su lugar, con la curva quedarían "detrás" de la cámara y se proyectarían
  // gigantes, tapando los controles para el mouse y para Axe.
  const limite = g.ancho / 2 + g.paso;
  const lejos = g.girar && Math.abs(u) > limite;
  if (lejos && s < g.n) u = Math.sign(u) * limite;
  // 0 = en el centro, 1 = a una placa o más. Quietas no se atenúan: no hay forma de centrarlas.
  const f = g.girar ? Math.min(1, Math.abs(u) / g.paso) : 0;
  const escala = (1 - (1 - ESCALA_LEJOS) * f).toFixed(3);
  const opacity = (1 - (1 - OPACIDAD_LEJOS) * f).toFixed(2);
  const filter = DESENFOQUE_PX && f > 0.02 ? `blur(${(DESENFOQUE_PX * f).toFixed(2)}px)` : "none";
  const visibility = lejos && s >= g.n ? "hidden" : "visible";
  if (!RADIO_CURVA) {
    return { transform: `translate3d(${u.toFixed(2)}px, 0, 0) translate(-50%, -50%) scale(${escala})`, opacity, filter, visibility };
  }
  // La cinta va sobre un arco de radio RADIO_CURVA. `th` es el ángulo de esta opción sobre el arco.
  const th = u / RADIO_CURVA;
  const px = RADIO_CURVA * Math.sin(th);
  const adelanto = RADIO_CURVA * (1 - Math.cos(th)); // cuánto se desplaza en profundidad respecto al centro
  // Cóncava: los lados se acercan al usuario y giran para mirarlo. Convexa: se alejan y giran hacia afuera.
  const pz = CONCAVA ? adelanto : -adelanto;
  const giro = ((CONCAVA ? -th : th) * 180) / Math.PI;
  return {
    transform: `translate3d(${px.toFixed(2)}px, 0, ${pz.toFixed(2)}px) rotateY(${giro.toFixed(3)}deg) translate(-50%, -50%) scale(${escala})`,
    opacity,
    filter,
    visibility,
  };
}

/* anchoItem y hueco: número, o función (anchoDelContenedor) => número si cambian con el tamaño de la pantalla.
   hueco = espacio en px entre placas. */
export default function Cinta({ cantidad, render, anchoItem, hueco: huecoProp, acercar = false, etiqueta = "Opciones", children }) {
  const n = cantidad;
  const refEscena = useRef(null);
  const refPista = useRef(null);
  const refSlots = useRef([]);
  const refRueda = useRef(null);
  const geo = useRef({});
  const cam = useRef({ x: 0, tX: 0, z: 0, tZ: 0 });
  const arrastre = useRef(null);
  const movido = useRef(0);
  const [ancho, setAncho] = useState(() => (typeof window === "undefined" ? 1200 : window.innerWidth));
  const [centro, setCentro] = useState(0);

  useEffect(() => {
    const el = refEscena.current;
    if (!el || !window.ResizeObserver) return;
    const ro = new ResizeObserver(([e]) => setAncho(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const medida = (v, defecto) => (typeof v === "function" ? v(ancho) : v ?? defecto);
  const anchoPlaca = medida(anchoItem);
  const hueco = medida(huecoProp, HUECO_BASE);
  const paso = anchoPlaca + hueco;
  const cabe = n > 0 && !SIEMPRE_CINTA && n * paso - hueco <= ancho - 2 * MARGEN;
  const girar = n > 0 && !cabe;
  // Con curva, las placas se colocan en el arco aunque quepan en pantalla (sin copias ni giro).
  const lugares = girar || (n > 0 && RADIO_CURVA > 0);
  // Lugares en la cinta: múltiplo de n y suficientes para cubrir la pantalla más una placa a cada lado.
  const m = girar ? n * Math.ceil((ancho + 2 * paso) / (n * paso)) : n;
  const largo = m * paso;
  geo.current = { n, m, paso, largo, ancho, girar, lugares };

  // Bucle: acerca la cinta a su destino y escribe los estilos sin re-renderizar React.
  // Se detiene cuando la cinta llega a su destino; despertar() lo vuelve a arrancar.
  const refBucle = useRef({ id: 0, activo: false });
  const despertar = useRef(() => {});
  useLayoutEffect(() => {
    const b = refBucle.current;
    let ultimo = "";
    let ultimoCentro = 0;
    const bucle = () => {
      const c = cam.current;
      const g = geo.current;
      const k = reducirMovimiento() ? 1 : 0.18;
      c.x += (c.tX - c.x) * k;
      c.z += (c.tZ - c.z) * k;
      const quieta = Math.abs(c.tX - c.x) < 0.05 && Math.abs(c.tZ - c.z) < 0.001;
      if (quieta) {
        c.x = c.tX;
        c.z = c.tZ;
      }
      const firma = `${c.x.toFixed(2)}|${c.z.toFixed(3)}|${g.n}|${g.m}|${g.ancho}|${g.paso}|${g.girar}|${g.lugares}`;
      if (firma !== ultimo) {
        ultimo = firma;
        if (refPista.current) refPista.current.style.transform = `scale(${(1 + ZOOM * c.z).toFixed(4)})`;
        if (g.lugares) {
          refSlots.current.forEach((el, s) => {
            if (!el) return;
            const est = calcular(s, c.x, g);
            el.style.transform = est.transform;
            el.style.opacity = est.opacity;
            el.style.filter = est.filter;
            el.style.visibility = est.visibility;
          });
          if (g.girar) {
            const idx = g.n ? mod(Math.round(-c.x / g.paso), g.m) % g.n : 0;
            if (idx !== ultimoCentro) {
              ultimoCentro = idx;
              setCentro(idx);
            }
          }
        }
      }
      if (quieta) {
        b.activo = false;
        return;
      }
      b.id = requestAnimationFrame(bucle);
    };
    despertar.current = () => {
      if (b.activo) return;
      b.activo = true;
      b.id = requestAnimationFrame(bucle);
    };
    b.activo = true;
    bucle();
    return () => {
      cancelAnimationFrame(b.id);
      b.activo = false;
    };
  }, []);

  // Si cambia la geometría (tamaño de pantalla, cantidad de opciones) hay que redibujar.
  useLayoutEffect(() => {
    despertar.current();
  });

  useEffect(() => {
    cam.current.tZ = acercar ? 1 : 0;
    despertar.current();
  }, [acercar]);
  useEffect(() => () => clearTimeout(refRueda.current), []);

  // Corre la cinta al desplazamiento equivalente más cercano que deja la opción `s` al centro.
  function centrar(s) {
    const c = cam.current;
    const { paso: p, largo: l } = geo.current;
    const base = -s * p;
    c.tX = base + l * Math.round((c.tX - base) / l);
    despertar.current();
  }
  const mover = (pasos) => {
    if (!geo.current.girar) return;
    cam.current.tX += pasos * geo.current.paso;
    despertar.current();
  };

  function alPresionar(e) {
    movido.current = 0; // antes de cualquier return, para no bloquear el siguiente clic
    if (!geo.current.girar) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (e.target.closest("[data-hud]")) return;
    arrastre.current = { x: e.clientX, t: performance.now(), v: 0 };

    const alMover = (ev) => {
      const a = arrastre.current;
      if (!a) return;
      const dx = ev.clientX - a.x;
      const ahora = performance.now();
      a.v = 0.8 * a.v + 0.2 * (dx / Math.max(1, ahora - a.t)); // px/ms
      a.x = ev.clientX;
      a.t = ahora;
      movido.current += Math.abs(dx);
      cam.current.tX += dx; // 1 a 1: la cinta sigue al dedo
      despertar.current();
    };
    const alSoltar = () => {
      const a = arrastre.current;
      arrastre.current = null;
      window.removeEventListener("pointermove", alMover);
      window.removeEventListener("pointerup", alSoltar);
      window.removeEventListener("pointercancel", alSoltar);
      if (!a) return;
      const p = geo.current.paso;
      const v = performance.now() - a.t > 80 ? 0 : a.v; // si se detuvo antes de soltar, sin inercia
      const empuje = Math.max(-3 * p, Math.min(3 * p, v * 260));
      cam.current.tX = Math.round((cam.current.tX + empuje) / p) * p; // se acomoda en una opción
      despertar.current();
    };
    window.addEventListener("pointermove", alMover);
    window.addEventListener("pointerup", alSoltar);
    window.addEventListener("pointercancel", alSoltar);
  }

  // Deslizar de lado con el trackpad o la rueda inclinada también mueve la cinta.
  function alRodar(e) {
    if (!geo.current.girar || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    cam.current.tX -= e.deltaX;
    despertar.current();
    clearTimeout(refRueda.current);
    refRueda.current = setTimeout(() => {
      const p = geo.current.paso;
      cam.current.tX = Math.round(cam.current.tX / p) * p;
      despertar.current();
    }, 140);
  }

  // Un arrastre no cuenta como clic; tocar una opción lateral la centra en lugar de activarla.
  function alHacerClic(e, s) {
    if (!geo.current.girar) return;
    if (movido.current > 6) {
      e.preventDefault();
      e.stopPropagation();
      movido.current = 0;
      return;
    }
    const sCentro = mod(Math.round(-cam.current.tX / geo.current.paso), geo.current.m);
    if (s !== sCentro) {
      e.preventDefault();
      e.stopPropagation();
      centrar(s);
    }
  }

  // Al navegar con Tab, la cinta corre hacia lo enfocado (no con clic de mouse).
  function alEnfocar(e, s) {
    if (!geo.current.girar || s >= n) return;
    try {
      if (!e.target.matches(":focus-visible")) return;
    } catch {
      return;
    }
    centrar(s);
  }

  function alTeclear(e) {
    if (!geo.current.girar) return;
    if (e.key === "ArrowRight") mover(-1);
    else if (e.key === "ArrowLeft") mover(1);
    else return;
    e.preventDefault();
  }

  const modo = girar ? "c" : "f";
  return (
    <div
      ref={refEscena}
      className={styles.escena}
      data-girar={girar ? "si" : "no"}
      role="group"
      aria-label={`${etiqueta}.${girar ? " Arrastra o usa las flechas del teclado para recorrer las opciones." : ""}`}
      tabIndex={girar ? 0 : undefined}
      onPointerDown={alPresionar}
      onKeyDown={alTeclear}
      onWheel={alRodar}
      onScroll={(e) => e.currentTarget.scrollTo(0, 0)}
    >
      {n === 0 ? (
        <p className={styles.vacio}>Todavía no hay equipos de esta marca.</p>
      ) : (
        <ul ref={refPista} className={`${styles.pista} ${lugares ? "" : styles.fija}`}
          style={lugares ? undefined : { gap: hueco }}
          aria-label={etiqueta}
        >
          {Array.from({ length: m }, (_, s) => {
            const copia = s >= n;
            return (
              <li
                key={`${modo}-${s}`}
                ref={(el) => (refSlots.current[s] = el)}
                className={lugares ? styles.slot : undefined}
                style={lugares ? calcular(s, cam.current.x, geo.current) : undefined}
                aria-hidden={copia || undefined}
                onClickCapture={(e) => alHacerClic(e, s)}
                onFocusCapture={(e) => alEnfocar(e, s)}
              >
                {render(s % n, copia)}
              </li>
            );
          })}
        </ul>
      )}

      {girar && n > 1 && (
        <>
          <button type="button" className={`${styles.flecha} ${styles.izq}`} data-hud aria-label="Anterior" onClick={() => mover(1)}>
            ‹
          </button>
          <button type="button" className={`${styles.flecha} ${styles.der}`} data-hud aria-label="Siguiente" onClick={() => mover(-1)}>
            ›
          </button>
          <div className={styles.puntos} aria-hidden="true">
            {Array.from({ length: n }, (_, i) => (
              <span key={i} className={`${styles.punto} ${i === centro ? styles.activo : ""}`} />
            ))}
          </div>
        </>
      )}

      {children}
    </div>
  );
}
