import { isTxHash } from "./receipt";

/**
 * Donaciones que esta persona hizo desde este navegador. La verdad está en la red Stellar (el
 * comprobante se lee de ahí y no se puede borrar); esto solo recuerda dónde encontrarlas al volver.
 */
export interface SavedDonation {
  /** Hash de la transacción: con él se abre el comprobante. */
  hash: string;
  /** Monto como se mostró al donar, por ejemplo "$50.000". */
  label: string;
  foundation: string;
  cause: string;
  /** Fecha ISO de la donación. */
  at: string;
  /** Ruta del panel de la campaña, por ejemplo "#/panel/<tesorería>/<campaña>". */
  panel: string;
}

const KEY = "mxt.donaciones";
const MAX_SAVED = 50;

const text = (value: unknown, max: number): string | null => (typeof value === "string" ? value.slice(0, max) : null);

/** Lo guardado puede estar dañado o manipulado: solo pasa lo que tiene la forma esperada. */
function parse(value: unknown): SavedDonation | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  const [label, foundation, cause, at, panel] = [text(v.label, 24), text(v.foundation, 40), text(v.cause, 60), text(v.at, 40), text(v.panel, 200)];
  if (typeof v.hash !== "string" || !isTxHash(v.hash)) return null;
  if (label === null || foundation === null || cause === null || at === null || panel === null) return null;
  if (Number.isNaN(Date.parse(at)) || !panel.startsWith("#/panel/")) return null;
  return { hash: v.hash, label, foundation, cause, at, panel };
}

function read(): SavedDonation[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw.map(parse).filter((d): d is SavedDonation => d !== null);
  } catch {
    return [];
  }
}

/** Las donaciones guardadas, las más recientes primero. */
export function savedDonations(): SavedDonation[] {
  return read().sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

/** Guarda una donación confirmada. Si el navegador bloquea el almacenamiento, no pasa nada. */
export function saveDonation(donation: SavedDonation): void {
  const rest = read().filter((d) => d.hash !== donation.hash);
  const next = [donation, ...rest].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, MAX_SAVED);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // sin almacenamiento la donación igual quedó registrada en la red; solo no se recuerda aquí
  }
}
