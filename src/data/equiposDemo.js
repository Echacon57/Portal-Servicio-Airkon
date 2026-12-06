/**
 * Equipos DE EJEMPLO para ver cómo se comporta la cinta de la tienda con más opciones por marca.
 * Son datos inventados (precios, capacidades y nombres), todos marcados con "(ejemplo)".
 * Para quitarlos: pon MOSTRAR_DEMO en false (o borra este archivo y la línea que lo importa en equipos.js).
 */
export const MOSTRAR_DEMO = true;

const PLANTILLAS = {
  inverter: {
    tipoEquipo: "minisplit",
    categoria: "Minisplit",
    forma: "pared",
    nombre: (tr) => `Minisplit Inverter ${tr} TR`,
    aplicacion: "Recámaras, oficinas y locales",
    descripcion: "Equipo de pared con compresor inverter.",
  },
  convencional: {
    tipoEquipo: "minisplit",
    categoria: "Minisplit",
    forma: "pared",
    nombre: (tr) => `Minisplit Convencional ${tr} TR`,
    aplicacion: "Salas y consultorios",
    descripcion: "Equipo de pared de velocidad fija.",
  },
  pisotecho: {
    tipoEquipo: "piso-techo",
    categoria: "Minisplit",
    forma: "pared",
    nombre: (tr) => `Piso-techo ${tr} TR`,
    aplicacion: "Salones, aulas y comercios",
    descripcion: "Evaporadora para plafón o muro bajo.",
  },
  multisplit: {
    tipoEquipo: "multisplit",
    categoria: "Multisplit",
    forma: "exterior",
    nombre: (_tr, variante) => `Multisplit ${variante}`,
    aplicacion: "Casas con varios espacios a climatizar",
    descripcion: "Una unidad exterior para varias evaporadoras.",
  },
  paquete: {
    tipoEquipo: "paquete",
    categoria: "Paquete",
    forma: "paquete",
    nombre: (tr) => `Paquete ${tr} TR`,
    aplicacion: "Locales comerciales y restaurantes",
    descripcion: "Unidad autocontenida para azotea.",
  },
  chiller: {
    tipoEquipo: "chiller",
    categoria: "Chiller",
    forma: "chiller",
    nombre: (tr) => `Chiller enfriado por aire ${tr} TR`,
    aplicacion: "Edificios de oficinas y hospitales",
    descripcion: "Genera agua helada para manejadoras y fan coils.",
  },
};

function voltajeDe(tipo, tr) {
  if (tipo === "chiller") return "440 V, 3 fases, 60 Hz";
  if (tipo === "paquete") return "220 V, 3 fases, 60 Hz";
  if (tipo === "pisotecho") return tr > 4 ? "220 V, 3 fases, 60 Hz" : "220 V, 1 fase, 60 Hz";
  return tr <= 1 ? "115 V, 1 fase, 60 Hz" : "220 V, 1 fase, 60 Hz";
}

// [marca, plantilla, toneladas, precio, precioInstalacion (null = cotizar), variante]
const FILAS = [
  // Trane
  ["Trane", "inverter", 1.5, 11990, 1600],
  ["Trane", "pisotecho", 4, 34500, 3000],
  ["Trane", "paquete", 3, 52000, 4500],
  ["Trane", "paquete", 7.5, 98000, 6800],
  ["Trane", "chiller", 30, 540000, null],
  // Carrier
  ["Carrier", "inverter", 1, 8990, 1500],
  ["Carrier", "inverter", 2, 13990, 1800],
  ["Carrier", "pisotecho", 5, 41900, 3400],
  ["Carrier", "paquete", 3, 49500, 4300],
  // Mirage
  ["Mirage", "inverter", 1, 7990, 1500],
  ["Mirage", "inverter", 1.5, 10990, 1600],
  ["Mirage", "convencional", 1, 6490, 1800],
  ["Mirage", "convencional", 2, 11490, 2200],
  ["Mirage", "multisplit", 3, 28900, 3000, "2×1"],
  // LG
  ["LG", "inverter", 1.5, 10490, 1600],
  ["LG", "inverter", 2, 15490, 1800],
  ["LG", "inverter", 3, 22990, 2400],
  ["LG", "convencional", 1.5, 9490, 2000],
  ["LG", "multisplit", 3, 32900, 3000, "2×1"],
  ["LG", "paquete", 5, 71000, 5400],
];

export const equiposDemo = FILAS.map(([marca, clave, tr, precio, precioInstalacion, variante]) => {
  const p = PLANTILLAS[clave];
  return {
    id: `demo-${marca.toLowerCase()}-${clave}-${String(variante ?? tr).replace(/[^a-z0-9]+/gi, "-")}`,
    tipoEquipo: p.tipoEquipo,
    precio,
    precioInstalacion,
    nombre: `${p.nombre(tr, variante)} (ejemplo)`,
    categoria: p.categoria,
    marca,
    toneladas: tr,
    btu: `${Math.round(tr * 12000).toLocaleString("en-US")} BTU/h`,
    voltaje: voltajeDe(clave, tr),
    refrigerante: "R-410A",
    aplicacion: p.aplicacion,
    forma: p.forma,
    descripcion: `${p.descripcion} Dato de ejemplo para el prototipo.`,
  };
});
