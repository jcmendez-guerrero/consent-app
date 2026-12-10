export function errorHandler(err, req, res, next) {
  // Un error de base de datos puede citar valores (p. ej. un DNI repetido): ni se devuelve ni se
  // registra su texto. La ruta se registra como patrón: la real puede llevar un token de firma.
  if (err.esBaseDeDatos) {
    console.error("[bd] error", {
      name: err.name,
      code: err.code,
      metodo: req.method,
      ruta: req.route?.path,
    });
    if (res.headersSent) return req.socket.destroy();
    return res.status(err.statusCode || 500).json({
      error:
        err.statusCode === 503
          ? "El servicio no está disponible en este momento. Inténtalo de nuevo en unos minutos."
          : "Error interno del servidor",
    });
  }

  console.error(err);
  if (res.headersSent) return next(err);
  const status = err.statusCode || 500;
  res
    .status(status)
    .json({ error: err.message || "Error interno del servidor" });
}
