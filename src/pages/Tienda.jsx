import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import Sala, { MAX_SALA } from "../components/Tienda/Sala";
import Cinta from "../components/Tienda/Cinta";
import { PlacaMarca, PlacaEquipo, ANCHO_MARCA, ANCHO_EQUIPO, PANTALLA_CHICA } from "../components/Tienda/Placas";
import { useCatalogo } from "../hooks/useCatalogo";
import { useTituloPagina } from "../hooks/useTituloPagina";
import styles from "./Tienda.module.css";

/*
 Tienda con dos vistas para comparar, en la misma página:
   /tienda/cinta[/:marca]  cinta cóncava que gira
   /tienda/sala[/:marca]   sala 3D en U invertida
 La marca va en la URL: el botón Atrás regresa a las marcas y cada sala tiene su propio enlace.
 El selector "Vista" cambia entre las dos conservando la marca.
*/
const VISTAS = [
  { id: "cinta", texto: "Cinta" },
  { id: "sala", texto: "Sala" },
  { id: "curva", texto: "Sala curva" },
];
const esSala = (v) => v === "sala" || v === "curva";
const DURACION_VIAJE = 750; // ms: acercamiento de la cámara + fundido (ver .fundido en Tienda.module.css)

const ruta = (vista, marca) => `/tienda/${vista}${marca ? `/${marca}` : ""}`;
const reducirMovimiento = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export default function Tienda() {
  const { vista, marca = null } = useParams();
  const navigate = useNavigate();
  const { estado, marcas, equipos, reintentar } = useCatalogo(marca);
  const datosMarca = marcas.find((m) => m.id === marca);
  useTituloPagina(datosMarca ? `Tienda: ${datosMarca.nombre}` : "Tienda");

  // <main> se vuelve columna flexible para que la tienda llene el alto entre header y footer
  useEffect(() => {
    const main = document.getElementById("contenido");
    main?.classList.add(styles.principal);
    return () => main?.classList.remove(styles.principal);
  }, []);

  // Viaje = transición entre salas: la cámara se acerca, se funde a oscuro y cambia la URL.
  const [viaje, setViaje] = useState(null); // { entrar: id de la marca a la que se acerca la cámara }
  const temporizador = useRef(null);
  useEffect(() => () => clearTimeout(temporizador.current), []);

  function ir(destino, { entrar = null } = {}) {
    if (viaje || destino === marca) return;
    setViaje({ entrar });
    temporizador.current = setTimeout(
      () => {
        navigate(ruta(vista, destino));
        setViaje(null);
      },
      reducirMovimiento() ? 0 : DURACION_VIAJE
    );
  }

  if (!VISTAS.some((v) => v.id === vista)) return <Navigate to={ruta("cinta", marca)} replace />;

  const lista = marca ? equipos : marcas;
  const listo = estado === "exito";

  // ---------- Contenido de cada vista ----------
  const placa = (item, copia = false) =>
    marca ? (
      <PlacaEquipo equipo={item} copia={copia} />
    ) : (
      <PlacaMarca
        marca={item}
        copia={copia}
        onElegir={() => ir(item.id, { entrar: item.id })}
      />
    );

  const chica = () => window.matchMedia(PANTALLA_CHICA).matches;
  const anchoItem = () => (marca ? ANCHO_EQUIPO : ANCHO_MARCA)[chica() ? "chico" : "normal"];
  const escena =
    esSala(vista) ? (
      <Sala
        key={`${vista}-${marca ?? "marcas"}`}
        forma={vista === "curva" ? "curva" : "recta"}
        items={lista.slice(0, MAX_SALA).map((item) => ({ clave: item.id, contenido: placa(item) }))}
        anchoItem={anchoItem()}
        letrero={datosMarca ? { texto: datosMarca.nombre, logo: datosMarca.logo } : { texto: "Marcas" }}
        entrarA={viaje?.entrar ?? null}
      />
    ) : (
      <Cinta
        key={`cinta-${marca ?? "marcas"}`}
        cantidad={lista.length}
        render={(k, copia) => placa(lista[k], copia)}
        anchoItem={anchoItem}
        // En celular el hueco es chico para que las marcas vecinas se asomen en las orillas
        hueco={() => (marca ? 16 : chica() ? 4 : 200)}
        acercar={Boolean(viaje?.entrar)}
        etiqueta={datosMarca ? `Equipos de ${datosMarca.nombre}` : "Marcas"}
      />
    );

  // En pantallas táctiles se "desliza"; con mouse se "arrastra"
  const gesto = window.matchMedia("(pointer: coarse)").matches ? "Desliza" : "Arrastra";
  const pista = !listo
    ? ""
    : marca
      ? esSala(vista) && lista.length > MAX_SALA
        ? `Se muestran ${MAX_SALA} de ${lista.length}. Ve todos en la lista.`
        : "Toca un equipo para ver su ficha"
      : esSala(vista)
        ? `${gesto} para recorrer la sala y toca una marca`
        : `${gesto} para recorrer y toca una marca`;

  return (
    <div className={styles.pagina}>
      <h1 className="solo-lector">{datosMarca ? `Tienda: equipos ${datosMarca.nombre}` : "Tienda: marcas"}</h1>

      {/* Barra superior: va antes de la escena para que el orden de Tab sea arriba → abajo */}
      <div className={styles.barra}>
        <nav className={styles.migas} aria-label="Ubicación en la tienda">
          {marca ? (
            <>
              <button type="button" onClick={() => ir(null)}>
                Marcas
              </button>
              <span aria-hidden="true">/</span>
              <span aria-current="page">{datosMarca?.nombre ?? marca}</span>
            </>
          ) : (
            <span aria-current="page">Marcas</span>
          )}
        </nav>

        <div className={styles.acciones}>
          {/* Celular: selector compacto para que la barra quede en una sola línea */}
          <label className={`${styles.selectorVista} ${styles.soloAngosto}`}>
            <span className="solo-lector">Vista de la tienda</span>
            <select value={vista} onChange={(e) => navigate(ruta(e.target.value, marca), { replace: true })}>
              {VISTAS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.texto}
                </option>
              ))}
            </select>
          </label>
          <nav className={`${styles.vistas} ${styles.soloAncho}`} aria-label="Vista de la tienda">
            {VISTAS.map((v) => (
              <Link
                key={v.id}
                to={ruta(v.id, marca)}
                replace /* cambiar de vista no agrega historial: Atrás regresa a la sala anterior */
                aria-current={v.id === vista ? "page" : undefined}
                className={styles.vista}
              >
                {v.texto}
              </Link>
            ))}
          </nav>
          <Link to="/catalogo" className={styles.lista}>
            {/* En celular solo "Lista" para que quepa junto al selector de vista */}
            <span className={styles.soloAncho}>Ver como l</span>
            <span className={styles.soloAngosto}>L</span>ista
          </Link>
        </div>
      </div>

      {listo ? (
        escena
      ) : (
        <div className={styles.escenaVacia}>
          {estado === "error" && (
            <div className={styles.mensaje} role="alert">
              <p>No pudimos cargar la tienda.</p>
              <button type="button" className="btn btn-acento" onClick={reintentar}>
                Reintentar
              </button>
            </div>
          )}
          {estado === "no-encontrada" && (
            <div className={styles.mensaje}>
              <p>No encontramos la marca “{marca}”.</p>
              <Link to={ruta(vista, null)} className="btn btn-acento">
                Ver todas las marcas
              </Link>
            </div>
          )}
        </div>
      )}

      <div className={styles.pie}>
        <p className={styles.pista}>{pista}</p>
        <div className={styles.chips} role="group" aria-label="Ir a una marca">
          {marcas.map((m) => (
            <button
              key={m.id}
              type="button"
              className={styles.chip}
              aria-pressed={marca === m.id}
              onClick={() => ir(m.id, marca ? {} : { entrar: m.id })}
            >
              {m.nombre}
            </button>
          ))}
        </div>
      </div>

      <div
        className={styles.fundido}
        data-activo={viaje || estado === "cargando" ? "si" : "no"}
        data-viaje={viaje ? "si" : "no"}
        aria-hidden="true"
      />
      <p role="status" className="solo-lector">
        {!listo
          ? ""
          : datosMarca
            ? `Sala de ${datosMarca.nombre}: ${equipos.length} equipos. Vista ${VISTAS.find((v) => v.id === vista)?.texto.toLowerCase()}.`
            : `Sala de marcas. Vista ${VISTAS.find((v) => v.id === vista)?.texto.toLowerCase()}.`}
      </p>
    </div>
  );
}
