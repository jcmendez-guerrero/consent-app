import { Link } from "react-router-dom";
import { useDB, useDBStatus, refetch } from "../lib/store";
import { fmtFecha, hoyISO } from "../lib/utils";
import { Card, Aviso, Estado, Badge } from "../components/ui";
import Icon from "../components/Icon";

function VisitaFila({ visita, mascota, cliente }) {
  const abierta = visita.estado === "ingresada";
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-outline-variant bg-surface-white px-4 py-3">
      <div>
        <div className="font-bold text-on-surface">
          {mascota?.nombre || "—"}
          <span className="ml-2 text-sm font-normal text-on-surface-variant">
            {cliente?.nombre_apellidos}
          </span>
        </div>
        <div className="text-sm text-on-surface-variant">
          {fmtFecha(visita.fecha)} · {(visita.servicios || []).join(", ")}
          {visita.precio && ` · ${visita.precio} €`}
          {visita.recargo_por_demora > 0 &&
            ` · recargo ${visita.recargo_por_demora} €`}
        </div>
      </div>
      {abierta ? (
        <div className="flex items-center gap-2">
          <Link
            to={`/visita/${visita.id}/incidencias`}
            className="min-h-11 inline-flex items-center justify-center rounded-lg border border-outline-variant bg-surface-white px-3 py-1.5 text-sm font-semibold text-brand-700 hover:bg-surface-ice"
          >
            Incidencias
          </Link>
          <Link
            to={`/entrega/${visita.id}`}
            className="min-h-11 inline-flex items-center justify-center rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            Entregar →
          </Link>
        </div>
      ) : (
        <Badge tipo="ok">Entregada</Badge>
      )}
    </li>
  );
}

export default function Dashboard() {
  const db = useDB();
  const { isLoading: cargandoDB, loadError: errorDB } = useDBStatus();
  const conDatos = (v) => ({
    visita: v,
    mascota: db.mascotas.find((m) => m.id === v.mascota_id),
    cliente: db.clientes.find(
      (c) =>
        c.id === db.mascotas.find((m) => m.id === v.mascota_id)?.cliente_id,
    ),
  });
  const abiertas = db.visitas
    .filter((v) => v.estado === "ingresada")
    .map(conDatos);
  const cerradas = db.visitas
    .filter((v) => v.estado === "entregada")
    .sort((a, b) => (a.fecha < b.fecha ? 1 : -1))
    .slice(0, 10)
    .map(conDatos);
  // Visit dates are stored as local YYYY-MM-DD (hoyISO) when the pet is checked in.
  const hoy = hoyISO();
  const metricas = [
    { label: "En el establecimiento", valor: abiertas.length },
    {
      label: "Ingresos de hoy",
      valor: db.visitas.filter((v) => v.fecha?.slice(0, 10) === hoy).length,
    },
    { label: "Clientes", valor: db.clientes.length },
  ];

  return (
    <div className="space-y-5">
      {cargandoDB && (
        <Estado
          tipo="cargando"
          mensaje="Cargando datos… Por favor, espera un momento."
        />
      )}

      {errorDB && (
        <Estado
          tipo="error"
          mensaje={`Error al conectar con la base de datos: ${errorDB}. Comprueba tu conexión.`}
          onReintentar={refetch}
        />
      )}

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-on-surface">
            Mostrador DermoSpa
          </h1>
          <p className="text-sm text-on-surface-variant">
            {abiertas.length} mascota(s) en el establecimiento.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/consentimiento"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-brand-600 px-5 text-base font-semibold text-white shadow-sm transition hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 focus-visible:ring-offset-2"
          >
            <Icon name="draw" />
            Nuevo cliente
          </Link>
          <Link
            to="/ingreso"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-outline-variant bg-surface-white px-5 text-base font-semibold text-brand-700 transition hover:bg-surface-ice focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
          >
            <Icon name="login" />
            Ingreso
          </Link>
          <Link
            to="/entrega"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-outline-variant bg-surface-white px-5 text-base font-semibold text-brand-700 transition hover:bg-surface-ice focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
          >
            <Icon name="logout" />
            Entrega
          </Link>
        </div>
      </div>

      <dl className="grid grid-cols-3 gap-3">
        {metricas.map((m) => (
          <div
            key={m.label}
            className="rounded-xl border border-outline-variant bg-surface-white p-4 shadow-sm"
          >
            <dt className="text-xs font-semibold text-on-surface-variant">
              {m.label}
            </dt>
            <dd className="font-display text-3xl font-bold text-on-surface tabular-nums">
              {m.valor}
            </dd>
          </div>
        ))}
      </dl>

      <Card
        title="Visitas abiertas"
        subtitle="Mascotas actualmente en el establecimiento."
      >
        {abiertas.length === 0 ? (
          <Aviso tipo="info">
            No hay mascotas en el establecimiento ahora mismo.
          </Aviso>
        ) : (
          <ul className="space-y-2">
            {abiertas.map((x) => (
              <VisitaFila key={x.visita.id} {...x} />
            ))}
          </ul>
        )}
      </Card>

      <Card title="Últimas visitas cerradas">
        {cerradas.length === 0 ? (
          <Aviso tipo="info">Todavía no hay visitas cerradas.</Aviso>
        ) : (
          <ul className="space-y-2">
            {cerradas.map((x) => (
              <VisitaFila key={x.visita.id} {...x} />
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
