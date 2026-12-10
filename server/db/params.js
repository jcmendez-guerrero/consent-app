// Funciones puras del acceso a datos, sin dependencias: CI las prueba sin `npm install`.

// Cadenas, identificadores entre comillas y comentarios se copian tal cual; solo un @nombre fuera
// de ellos es un parámetro.
const TOKENS =
  /'(?:[^']|'')*'|"(?:[^"]|"")*"|--[^\n]*|\/\*[\s\S]*?\*\/|@([A-Za-z_]\w*)/g;

// Convierte los @nombre de una consulta en $1…$n. params: Map nombre → valor.
export function toPgQuery(text, params) {
  const nombres = [];
  const traducido = text.replace(TOKENS, (trozo, nombre) => {
    if (!nombre) return trozo;
    if (!params.has(nombre)) {
      throw new Error(`Falta el parámetro @${nombre} de la consulta`);
    }
    let i = nombres.indexOf(nombre);
    if (i === -1) i = nombres.push(nombre) - 1;
    return `$${i + 1}`;
  });
  return { text: traducido, values: nombres.map((n) => params.get(n)) };
}

// OID de PostgreSQL → conversión, para que las respuestas sean como las que daba SQL Server.
export const TYPE_PARSERS = {
  20: Number, // int8 (recuentos)
  1082: (valor) => valor, // date: 'AAAA-MM-DD' tal cual, sin zona horaria
  1700: Number, // numeric
};
