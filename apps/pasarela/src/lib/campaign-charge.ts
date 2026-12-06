import { STROOPS_PER_UNIT, fromStroops, mulDiv, roundStroops, toStroops } from "./amounts";
import type { Charge } from "./charge";
import { TRUWAY } from "./truway";

/** Monto de referencia del enlace: quien dona elige libre, pero el enlace siempre lleva uno. */
const REFERENCE_PESOS = 50_000n;

export interface CampaignChargeInput {
  /** Cuenta de la fundación que recibe. */
  to: string;
  name: string;
  title: string;
  /** Código de la campaña ("MxT-AB23CD"): sirve de memo y de identificador en la tesorería. */
  id: string;
  /** Meta en pesos enteros; sin meta, la campaña no tiene límite. */
  goal?: string;
  copPerUsd: string;
  /** Tesorería donde caen las donaciones; sin ella, la de demostración. */
  treasury?: string;
}

/**
 * El cobro que representa una campaña. Cada enlace es una campaña en la tesorería Truway: así cada
 * donación queda registrada. Se usa al crearla y al volver a abrir su enlace desde "Mi fundación".
 */
export function buildCampaignCharge(input: CampaignChargeInput): Charge {
  const reference = roundStroops(mulDiv(REFERENCE_PESOS * STROOPS_PER_UNIT, STROOPS_PER_UNIT, toStroops(input.copPerUsd)), 2, true);
  return {
    v: 1,
    to: input.to,
    asset: "USDC",
    amount: fromStroops(reference),
    memo: input.id,
    merchant: input.name.trim() || "Mi fundación",
    title: input.title,
    treasury: input.treasury ?? TRUWAY.demoTreasury,
    campaign: input.id,
    ...(input.goal ? { goal: input.goal } : {}),
  };
}
