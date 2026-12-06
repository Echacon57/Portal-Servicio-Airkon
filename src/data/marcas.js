/**
 * Marcas que se muestran en la tienda.
 * - id: va en la URL (/tienda/cinta/trane). Solo minúsculas y guiones.
 * - nombre: debe coincidir con `marca` en equipos.js.
 * - logo: archivo en public/logos/. Si falta o no carga, la placa muestra el nombre.
 * El orden de esta lista es el orden en la tienda.
 *
 * Cuando exista backend, esta lista vendrá de la API (ver src/servicios/catalogo.js).
 */
export const marcasTienda = [
  { id: "trane", nombre: "Trane", logo: "/logos/Trane.png" },
  { id: "carrier", nombre: "Carrier", logo: "/logos/Carrier.svg" },
  { id: "mirage", nombre: "Mirage", logo: "/logos/Mirage.png" },
  { id: "lg", nombre: "LG", logo: "/logos/LG.svg" },
];
