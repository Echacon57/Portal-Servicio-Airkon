import { useState } from "react";
import { Link } from "react-router-dom";
import IlustracionEquipo from "../equipos/IlustracionEquipo";
import { capacidadTexto } from "../../data/equipos";
import { moneda } from "../../utils/precios";
import styles from "./Placas.module.css";

/*
 Placas que se muestran en la tienda (las usan la Sala y la Cinta).
 Mismo lenguaje visual que TarjetaEquipo: placa metálica con remaches.

 ANCHO_* debe coincidir con los anchos de Placas.module.css (la Cinta los necesita
 para calcular posiciones; la Sala no).
*/
export const ANCHO_MARCA = { normal: 400, chico: 260 }; // en celular más angosta: así la marca vecina se asoma en la orilla
export const ANCHO_EQUIPO = { normal: 280, chico: 250 };
export const PANTALLA_CHICA = "(max-width: 640px)";

function Remaches() {
  return ["arribaIzq", "arribaDer", "abajoIzq", "abajoDer"].map((r) => (
    <span key={r} className={`${styles.remache} ${styles[r]}`} aria-hidden="true" />
  ));
}

/** copia: es una repetición visual de la Cinta; no recibe foco. */
export function PlacaMarca({ marca, onElegir, copia = false }) {
  const [sinLogo, setSinLogo] = useState(!marca.logo);
  return (
    <button type="button" className={`${styles.placa} ${styles.placaMarca}`} onClick={onElegir} tabIndex={copia ? -1 : undefined}>
      <Remaches />
      <span className={styles.marco}>
        <span className={styles.logo}>
          {sinLogo ? (
            <span className={styles.marcaNombre}>{marca.nombre}</span>
          ) : (
            <img
              className={styles.marcaLogo}
              src={marca.logo}
              alt={marca.nombre}
              draggable={false}
              onError={() => setSinLogo(true)}
            />
          )}
        </span>
        <span className={`${styles.franja} cifras`}>
          {marca.cantidad} {marca.cantidad === 1 ? "equipo" : "equipos"}
        </span>
      </span>
    </button>
  );
}

/* Misma estructura que TarjetaEquipo del catálogo: ilustración, nombre, rejilla de datos y precio. */
export function PlacaEquipo({ equipo, copia = false }) {
  return (
    <Link
      to={`/catalogo/${equipo.id}`}
      className={`${styles.placa} ${styles.placaEquipo}`}
      draggable={false}
      tabIndex={copia ? -1 : undefined}
    >
      <Remaches />
      <span className={styles.marco}>
        <span className={styles.imagen}>
          <IlustracionEquipo forma={equipo.forma} ancho={150} />
        </span>
        <span className={styles.nombre}>{equipo.nombre}</span>
        <span className={styles.datos}>
          <span>
            <span className={styles.dato}>Capacidad</span>
            <span className={styles.valor}>{capacidadTexto(equipo)}</span>
          </span>
        </span>
        <span className={`${styles.precio} expandido cifras`}>{moneda(equipo.precio)}</span>
      </span>
    </Link>
  );
}
