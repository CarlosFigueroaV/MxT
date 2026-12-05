import { StrKey } from "@stellar/stellar-sdk";
import { fromStroops, toStroops } from "./amounts";
import { isValidGoal } from "./goal";
import { isAssetId, type AssetId } from "./network";

/** Un cobro. Viaja completo dentro del enlace: no hay servidor. */
export interface Charge {
  v: 1;
  /** Cuenta Stellar del comercio (G...). */
  to: string;
  /** Moneda que recibe el comercio. */
  asset: AssetId;
  /** Monto que recibe el comercio, en formato Stellar ("10.17"). */
  amount: string;
  /** Código del cobro: memo de texto "MxT-XXXXXX". */
  memo: string;
  /** Nombre del negocio, declarado por quien cobra. */
  merchant: string;
  /** Concepto ("2 cafés"). */
  title: string;
  /**
   * Tesorería Truway (budget-treasury, C...) de la fundación. Si está, la donación se hace con
   * `fund()` y queda registrada en Truway; si no, es un pago directo a `to`.
   */
  treasury?: string;
  /** Campaña dentro de la tesorería (se guarda como SHA-256). Por defecto, el código del cobro. */
  campaign?: string;
  /** Meta de la campaña en pesos enteros ("5000000"). Sin meta, la campaña no tiene límite. */
  goal?: string;
}

const MEMO_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** "MxT-" + 6 caracteres sin letras confundibles (sin O/0, I/1). */
export function newMemo(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return "MxT-" + Array.from(bytes, (b) => MEMO_ALPHABET[b % MEMO_ALPHABET.length]).join("");
}

function toBase64Url(text: string): string {
  const bin = Array.from(new TextEncoder().encode(text), (b) => String.fromCharCode(b)).join("");
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(data: string): string {
  const b64 = data.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export function encodeCharge(charge: Charge): string {
  return toBase64Url(JSON.stringify(charge));
}

/** Lo máximo que cabe en un monto de Stellar (int64 de stroops). */
const MAX_STROOPS = 9_223_372_036_854_775_807n;

/** Monto del enlace en formato Stellar canónico ("10.5"), o null si no es un monto válido. */
function validAmount(value: unknown): string | null {
  try {
    const stroops = typeof value === "string" ? toStroops(value) : 0n;
    return stroops > 0n && stroops <= MAX_STROOPS ? fromStroops(stroops) : null;
  } catch {
    return null;
  }
}

const clip = (value: unknown, max: number) =>
  typeof value === "string" ? value.replace(/[\u0000-\u001f]/g, "").trim().slice(0, max) : "";

/** Lee un cobro de un enlace. El enlace no es confiable: todo se valida aquí. */
export function decodeCharge(data: string): Charge {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(fromBase64Url(data));
  } catch {
    throw new Error("El enlace de pago está incompleto o dañado.");
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new Error("El enlace de pago está incompleto o dañado.");
  }
  if (typeof raw.to !== "string" || !StrKey.isValidEd25519PublicKey(raw.to)) {
    throw new Error("La cuenta del comercio no es válida.");
  }
  if (!isAssetId(raw.asset)) throw new Error("La moneda del cobro no es válida.");
  const amount = validAmount(raw.amount);
  if (!amount) throw new Error("El monto del cobro no es válido.");
  if (typeof raw.memo !== "string" || !/^MxT-[A-Z0-9]{6}$/.test(raw.memo)) {
    throw new Error("El código del cobro no es válido.");
  }
  if (raw.treasury !== undefined && (typeof raw.treasury !== "string" || !StrKey.isValidContract(raw.treasury))) {
    throw new Error("La tesorería de la fundación no es válida.");
  }
  if (raw.campaign !== undefined && (typeof raw.campaign !== "string" || !/^[A-Za-z0-9-]{1,40}$/.test(raw.campaign))) {
    throw new Error("La campaña del enlace no es válida.");
  }
  if (raw.goal !== undefined && !isValidGoal(raw.goal)) throw new Error("La meta de la campaña no es válida.");
  return {
    v: 1,
    to: raw.to,
    asset: raw.asset,
    amount,
    memo: raw.memo,
    merchant: clip(raw.merchant, 40) || "Comercio",
    title: clip(raw.title, 60),
    ...(raw.treasury ? { treasury: raw.treasury as string, campaign: (raw.campaign as string | undefined) ?? raw.memo } : {}),
    ...(raw.goal ? { goal: raw.goal as string } : {}),
  };
}

/** Enlace que abre el checkout del cliente. */
export function chargeLink(charge: Charge, base: string): string {
  return `${base.split("#")[0]}#/pagar/${encodeCharge(charge)}`;
}
