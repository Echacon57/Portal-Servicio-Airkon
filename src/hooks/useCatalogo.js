import { useCallback, useEffect, useState } from "react";
import { obtenerMarcas, obtenerEquipos } from "../servicios/catalogo";

/*
 Datos de la tienda para una marca (o para la sala de marcas si marca es null).

 estado: "cargando" | "exito" | "error" | "no-encontrada"
 marcas: siempre se cargan (las usan los chips y las migas)
 equipos: los de la marca elegida ([] en la sala de marcas)
*/
export function useCatalogo(marca) {
  const [datos, setDatos] = useState({ estado: "cargando", marcas: [], equipos: [] });
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let vigente = true; // si cambia la marca antes de que responda, se ignora la respuesta vieja
    setDatos((d) => ({ ...d, estado: "cargando" }));

    (async () => {
      try {
        const [marcas, equipos] = await Promise.all([
          obtenerMarcas(),
          marca ? obtenerEquipos({ marca }) : Promise.resolve([]),
        ]);
        if (!vigente) return;
        if (equipos === null) setDatos({ estado: "no-encontrada", marcas, equipos: [] });
        else setDatos({ estado: "exito", marcas, equipos });
      } catch {
        if (vigente) setDatos((d) => ({ ...d, estado: "error" }));
      }
    })();

    return () => {
      vigente = false;
    };
  }, [marca, intento]);

  const reintentar = useCallback(() => setIntento((n) => n + 1), []);
  return { ...datos, reintentar };
}
