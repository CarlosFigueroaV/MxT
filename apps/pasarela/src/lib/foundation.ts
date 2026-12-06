import { BASE_FEE, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import type { Wallet } from "../wallet/types";
import { isValidGoal } from "./goal";
import { NETWORK, horizon } from "./network";
import { TRUWAY } from "./truway";

/**
 * Las campañas de una fundación. Se recuerdan en este navegador y además se escriben como datos de su
 * propia cuenta en la red Stellar (un dato por campaña, de 64 bytes como máximo). Así, quien entra con
 * su código de acceso desde otro equipo recupera sus campañas sin que haya un servidor.
 */
export interface FoundationCampaign {
  /** Código de la campaña ("MxT-AB23CD"). */
  id: string;
  /** Meta en pesos enteros; sin meta, la campaña no tiene límite. */
  goal?: string;
  title: string;
  /** Cuándo se creó (milisegundos). */
  at: number;
}

export interface Foundation {
  name: string;
  /** País, como código de dos letras ("CO"). */
  country?: string;
  /** Más nueva primero. */
  campaigns: FoundationCampaign[];
  /** Tesorería (contrato) propia de la fundación, si ya se le creó una. */
  treasury?: string;
  /** Cuándo se creó esa tesorería (milisegundos): las campañas anteriores siguen en la de demostración. */
  treasuryAt?: number;
}

const MAX_CAMPAIGNS = 30;
const MAX_BYTES = 64; // lo que cabe en un dato de cuenta de Stellar
const NAME_KEY = "mxt:name";
const COUNTRY_KEY = "mxt:country";
const TREASURY_KEY = "mxt:treasury";
const TREASURY_AT_KEY = "mxt:tre-at";
const COUNTRY = /^[A-Z]{2}$/;
const CONTRACT = /^C[A-Z2-7]{55}$/;
const BASE36_SECONDS = /^[0-9a-z]{1,9}$/;
const CAMPAIGN_PREFIX = "c:";
const ID = /^MxT-[A-Za-z0-9]{6}$/;
const storageKey = (publicKey: string) => `mxt.fundacion.${publicKey}`;

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: false });

/** Recorta por bytes sin partir una letra con tilde a la mitad. */
function clip(text: string, maxBytes: number): string {
  let out = "";
  for (const char of text) {
    if (encoder.encode(out + char).length > maxBytes) break;
    out += char;
  }
  return out;
}

/** "<fecha en base 36>|<meta>|<causa>", recortada a 64 bytes. */
export function encodeCampaignValue(c: Pick<FoundationCampaign, "goal" | "title" | "at">): string {
  const head = `${Math.floor(c.at / 1000).toString(36)}|${c.goal ?? ""}|`;
  return head + clip(c.title, MAX_BYTES - encoder.encode(head).length);
}

export function decodeCampaignValue(value: string): Pick<FoundationCampaign, "goal" | "title" | "at"> | null {
  const [date, goal, ...rest] = value.split("|");
  if (rest.length === 0 || !/^[0-9a-z]{1,9}$/.test(date)) return null;
  const seconds = parseInt(date, 36);
  if (goal !== "" && !isValidGoal(goal)) return null;
  return { ...(goal ? { goal } : {}), title: rest.join("|"), at: seconds * 1000 };
}

function parseCampaign(value: unknown): FoundationCampaign | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  if (typeof v.id !== "string" || !ID.test(v.id) || typeof v.title !== "string" || typeof v.at !== "number" || !Number.isFinite(v.at)) return null;
  if (v.goal !== undefined && !isValidGoal(v.goal)) return null;
  return { id: v.id, ...(v.goal ? { goal: v.goal as string } : {}), title: v.title.slice(0, 60), at: v.at };
}

const newestFirst = (a: FoundationCampaign, b: FoundationCampaign) => b.at - a.at;
const EMPTY: Foundation = { name: "", campaigns: [] };

/** Lo recordado en este navegador para esa cuenta. Si está dañado o bloqueado, una fundación vacía. */
export function localFoundation(publicKey: string): Foundation {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(storageKey(publicKey)) ?? "null");
    if (typeof raw !== "object" || raw === null) return { ...EMPTY };
    const { name, country, campaigns, treasury, treasuryAt } = raw as { name?: unknown; country?: unknown; campaigns?: unknown; treasury?: unknown; treasuryAt?: unknown };
    return {
      name: typeof name === "string" ? name.slice(0, 40) : "",
      ...(typeof country === "string" && COUNTRY.test(country) ? { country } : {}),
      ...(typeof treasury === "string" && CONTRACT.test(treasury) && typeof treasuryAt === "number" && Number.isFinite(treasuryAt) ? { treasury, treasuryAt } : {}),
      campaigns: Array.isArray(campaigns) ? campaigns.map(parseCampaign).filter((c): c is FoundationCampaign => c !== null).sort(newestFirst) : [],
    };
  } catch {
    return { ...EMPTY };
  }
}

function saveLocal(publicKey: string, foundation: Foundation): void {
  try {
    localStorage.setItem(storageKey(publicKey), JSON.stringify(foundation));
  } catch {
    // sin almacenamiento igual queda en la cuenta de la red; solo no se recuerda aquí
  }
}

/** Recuerda una campaña nueva (o la actualiza) en este navegador, para esa fundación. */
export function rememberCampaign(publicKey: string, name: string, campaign: FoundationCampaign): void {
  const current = localFoundation(publicKey);
  const rest = current.campaigns.filter((c) => c.id !== campaign.id);
  saveLocal(publicKey, { ...current, name: name || current.name, campaigns: [campaign, ...rest].sort(newestFirst).slice(0, MAX_CAMPAIGNS) });
}

/** Guarda el nombre de la fundación en este navegador (por ejemplo, al crearla), sin tocar sus campañas. */
export function rememberName(publicKey: string, name: string): void {
  const clean = name.trim().slice(0, 40);
  if (!clean) return;
  saveLocal(publicKey, { ...localFoundation(publicKey), name: clean });
}

/** Guarda el país de la fundación en este navegador. Solo acepta un código de dos letras mayúsculas. */
export function rememberCountry(publicKey: string, country: string): void {
  if (!COUNTRY.test(country)) return;
  saveLocal(publicKey, { ...localFoundation(publicKey), country });
}

/** Guarda en este navegador la tesorería propia de la fundación. Solo acepta la dirección de un contrato. */
export function rememberTreasury(publicKey: string, treasury: string, at: number): void {
  if (!CONTRACT.test(treasury) || !Number.isFinite(at)) return;
  saveLocal(publicKey, { ...localFoundation(publicKey), treasury, treasuryAt: at });
}

/**
 * La tesorería de una campaña: la propia de la fundación para las que se crearon después de tenerla,
 * y la de demostración para las anteriores (sus donaciones ya están ahí).
 */
export function treasuryFor(foundation: Pick<Foundation, "treasury" | "treasuryAt">, campaign: Pick<FoundationCampaign, "at">): string {
  return foundation.treasury && campaign.at >= (foundation.treasuryAt ?? 0) ? foundation.treasury : TRUWAY.demoTreasury;
}

/** Intentos y espera al escribir en la cuenta (se pueden achicar en las pruebas). */
export const RETRY = { attempts: 3, delayMs: 1500 };

async function publishOnce(wallet: Wallet, foundation: Foundation): Promise<void> {
  const server = horizon();
  const builder = new TransactionBuilder(await server.loadAccount(wallet.publicKey), { fee: BASE_FEE, networkPassphrase: NETWORK.passphrase });
  if (foundation.name) builder.addOperation(Operation.manageData({ name: NAME_KEY, value: clip(foundation.name, MAX_BYTES) }));
  if (foundation.country && COUNTRY.test(foundation.country)) builder.addOperation(Operation.manageData({ name: COUNTRY_KEY, value: foundation.country }));
  if (foundation.treasury && CONTRACT.test(foundation.treasury) && foundation.treasuryAt !== undefined) {
    builder.addOperation(Operation.manageData({ name: TREASURY_KEY, value: foundation.treasury }));
    builder.addOperation(Operation.manageData({ name: TREASURY_AT_KEY, value: Math.floor(foundation.treasuryAt / 1000).toString(36) }));
  }
  for (const c of foundation.campaigns.slice(0, MAX_CAMPAIGNS)) {
    builder.addOperation(Operation.manageData({ name: CAMPAIGN_PREFIX + c.id, value: encodeCampaignValue(c) }));
  }
  const tx = builder.setTimeout(60).build();
  await server.submitTransaction(TransactionBuilder.fromXDR(await wallet.sign(tx.toXDR()), NETWORK.passphrase));
}

/** Las escrituras a la cuenta van una tras otra: dos a la vez usarían el mismo número de secuencia y una se perdería. */
let queue: Promise<unknown> = Promise.resolve();

/** Escribe el nombre y las campañas como datos de la cuenta; firma la propia cuenta. Reintenta si la red la rechaza. */
export function publishFoundation(wallet: Wallet, foundation: Foundation): Promise<void> {
  const run = queue.then(async () => {
    for (let attempt = 1; ; attempt++) {
      try {
        return await publishOnce(wallet, foundation);
      } catch (e) {
        if (attempt >= RETRY.attempts) throw e;
        await new Promise((r) => setTimeout(r, RETRY.delayMs));
      }
    }
  });
  queue = run.catch(() => undefined);
  return run;
}

const fromBase64 = (value: string): string => decoder.decode(Uint8Array.from(atob(value), (c) => c.charCodeAt(0)));

/** Lee de la cuenta en la red el nombre y las campañas. Lo que no sea nuestro o esté dañado se descarta. */
export async function readFoundation(publicKey: string): Promise<Foundation> {
  const account = await horizon().loadAccount(publicKey);
  const data = (account as { data_attr?: Record<string, string> }).data_attr ?? {};
  const campaigns: FoundationCampaign[] = [];
  for (const [key, value] of Object.entries(data)) {
    if (!key.startsWith(CAMPAIGN_PREFIX)) continue;
    const id = key.slice(CAMPAIGN_PREFIX.length);
    try {
      const decoded = ID.test(id) ? decodeCampaignValue(fromBase64(value)) : null;
      if (decoded) campaigns.push({ id, ...decoded });
    } catch {
      // dato dañado: se ignora
    }
  }
  let name = "";
  try {
    name = data[NAME_KEY] ? fromBase64(data[NAME_KEY]).slice(0, 40) : "";
  } catch {
    name = "";
  }
  let country = "";
  try {
    country = data[COUNTRY_KEY] ? fromBase64(data[COUNTRY_KEY]) : "";
  } catch {
    country = "";
  }
  let treasury = "";
  let treasuryAtSeconds = "";
  try {
    treasury = data[TREASURY_KEY] ? fromBase64(data[TREASURY_KEY]) : "";
    treasuryAtSeconds = data[TREASURY_AT_KEY] ? fromBase64(data[TREASURY_AT_KEY]) : "";
  } catch {
    treasury = "";
  }
  const ownTreasury = CONTRACT.test(treasury) && BASE36_SECONDS.test(treasuryAtSeconds) ? { treasury, treasuryAt: parseInt(treasuryAtSeconds, 36) * 1000 } : {};
  return { name, ...(COUNTRY.test(country) ? { country } : {}), ...ownTreasury, campaigns: campaigns.sort(newestFirst) };
}

/**
 * Abre la fundación: junta lo que hay en su cuenta con lo recordado en este navegador. Lo que solo está
 * aquí (porque la red falló al crear la campaña) se sube a la cuenta; lo que solo está en la cuenta
 * (otro equipo) se recuerda aquí.
 */
export async function loadFoundation(wallet: Wallet): Promise<Foundation> {
  const local = localFoundation(wallet.publicKey);
  let remote: Foundation;
  try {
    remote = await readFoundation(wallet.publicKey);
  } catch {
    return local; // sin red se muestra lo recordado
  }
  const known = new Set(remote.campaigns.map((c) => c.id));
  const missingOnChain = local.campaigns.filter((c) => !known.has(c.id));
  const country = remote.country ?? local.country;
  const own = remote.treasury ? remote : local;
  const ownTreasury = own.treasury && own.treasuryAt !== undefined ? { treasury: own.treasury, treasuryAt: own.treasuryAt } : {};
  const merged: Foundation = {
    name: remote.name || local.name,
    ...(country ? { country } : {}),
    ...ownTreasury,
    campaigns: [...remote.campaigns, ...missingOnChain].sort(newestFirst).slice(0, MAX_CAMPAIGNS),
  };
  saveLocal(wallet.publicKey, merged);
  if (missingOnChain.length > 0 || (!remote.name && merged.name) || (!remote.country && merged.country) || (!remote.treasury && merged.treasury)) {
    try {
      await publishFoundation(wallet, { name: merged.name, ...(merged.country ? { country: merged.country } : {}), ...ownTreasury, campaigns: missingOnChain });
    } catch {
      // se reintenta la próxima vez que se abra la fundación
    }
  }
  return merged;
}
