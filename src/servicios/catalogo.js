/*
 Capa de datos de la tienda.

 Hoy lee los archivos locales (data/marcas.js y data/equipos.js).
 Cuando exista backend, solo hay que cambiar el interior de estas dos funciones
 por un fetch (igual que en servicios/feriados.js); los componentes no se enteran.

   obtenerMarcas()            -> GET /api/marcas
   obtenerEquipos({ marca })  -> GET /api/equipos?marca=trane

 Las dos son async a propósito: así la tienda ya maneja carga y error.
*/
import { marcasTienda } from "../data/marcas";
import { equipos } from "../data/equipos";

/** [{ id, nombre, logo, cantidad }] */
export async function obtenerMarcas() {
  return marcasTienda.map((m) => ({
    ...m,
    cantidad: equipos.filter((e) => e.marca === m.nombre).length,
  }));
}

/**
 * Equipos de una marca (por id de la URL), ordenados por capacidad y precio.
 * Si la marca no existe regresa null, para poder mostrar "marca no encontrada".
 */
export async function obtenerEquipos({ marca }) {
  const datos = marcasTienda.find((m) => m.id === marca);
  if (!datos) return null;
  return equipos
    .filter((e) => e.marca === datos.nombre)
    .sort((a, b) => a.toneladas - b.toneladas || a.precio - b.precio);
}
