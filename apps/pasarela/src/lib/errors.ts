// Errores de Horizon traducidos a frases que entiende cualquiera (docs/GUIA-UX.md, principio 6).
const MESSAGES: Record<string, string> = {
  op_underfunded: "No te alcanza el saldo para este pago.",
  op_no_trust: "La cuenta del comercio todavía no acepta dólares digitales.",
  op_no_destination: "La cuenta del comercio no existe en la red.",
  op_over_source_max: "El precio cambió mientras confirmabas. Vuelve a intentarlo.",
  op_too_few_offers: "Ahora mismo no hay cómo convertir esa moneda. Prueba pagando con la otra.",
  op_line_full: "La cuenta del comercio no puede recibir más de esa moneda.",
  tx_bad_seq: "Hubo un cruce con otro pago tuyo. Vuelve a intentarlo.",
  tx_insufficient_balance: "No te alcanza el saldo para el costo de la red.",
  tx_too_late: "El pago tardó demasiado en confirmarse. Vuelve a intentarlo.",
};

/** Saca los códigos de resultado de un error de envío de Horizon. */
export function resultCodes(error: unknown): string[] {
  const codes = (error as { response?: { data?: { extras?: { result_codes?: { transaction?: string; operations?: string[] } } } } })
    ?.response?.data?.extras?.result_codes;
  return codes ? [...(codes.operations ?? []), codes.transaction ?? ""].filter(Boolean) : [];
}

export function friendlyError(error: unknown): string {
  for (const code of resultCodes(error)) if (MESSAGES[code]) return MESSAGES[code];
  return "No pudimos completar el pago. Tu dinero no se movió; inténtalo de nuevo.";
}

/**
 * Mensaje para la persona usuaria. Los errores propios de la pasarela (`Error` simple, escritos
 * en español) se muestran tal cual; los de Horizon se traducen; los técnicos del navegador o de
 * las librerías (TypeError, errores de red...) nunca llegan a la pantalla.
 */
export function userMessage(error: unknown): string {
  if (error instanceof Error && error.name === "Error" && !("response" in error)) return error.message;
  return friendlyError(error);
}
