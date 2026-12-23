// Reglas de búsqueda de clientes y mascotas (spec 013, research R-06).

export function normalizar(texto) {
  return String(texto ?? "")
    .normalize("NFD")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}

const MINIMO = 2;
// Muchos teléfonos están guardados sin el prefijo de España.
const PREFIJO = /^\s*(\+|00)34(?=[\s.-]*\d)/;

// Formas de leer la consulta (tal cual y sin prefijo); ninguna si no llega al mínimo.
function variantes(consulta) {
  return [...new Set([consulta, consulta.replace(PREFIJO, "")])]
    .map((v) => ({
      entera: normalizar(v),
      palabras: v.split(/\s+/).map(normalizar).filter(Boolean),
    }))
    .filter((v) => v.entera.length >= MINIMO);
}

// Un campo contiene toda la consulta, o cada palabra está en algún campo.
export function coincide(consulta, campos) {
  const normalizados = campos.map(normalizar);
  const esta = (trozo) => normalizados.some((c) => c.includes(trozo));
  return variantes(consulta).some(
    (v) => esta(v.entera) || v.palabras.every(esta),
  );
}

const camposCliente = (c) => [
  c.nombre_apellidos,
  c.dni_nie,
  c.telefono,
  c.email,
];
const camposMascota = (m) => [m.nombre, m.microchip];

export function buscar(db, consulta) {
  const trozos = variantes(consulta)
    .flatMap((v) => [v.entera, ...v.palabras])
    .filter((t) => t.length >= MINIMO);
  if (!trozos.length) return [];
  return db.clientes.flatMap((cliente) => {
    const delCliente = camposCliente(cliente);
    const mascotas = db.mascotas.filter(
      (m) =>
        m.cliente_id === cliente.id &&
        trozos.some((t) =>
          camposMascota(m)
            .map(normalizar)
            .some((c) => c.includes(t)),
        ) &&
        coincide(consulta, [...delCliente, ...camposMascota(m)]),
    );
    return [
      ...(coincide(consulta, delCliente) ? [{ tipo: "cliente", cliente }] : []),
      ...mascotas.map((mascota) => ({ tipo: "mascota", cliente, mascota })),
    ];
  });
}

// Con menos de 2 caracteres útiles no filtra.
export function filtrarClientes(db, consulta) {
  if (!variantes(consulta).length) return db.clientes;
  return db.clientes.filter((c) =>
    coincide(consulta, [
      ...camposCliente(c),
      ...db.mascotas
        .filter((m) => m.cliente_id === c.id)
        .flatMap(camposMascota),
    ]),
  );
}
