import { Keypair } from "@stellar/stellar-sdk";

/**
 * Entrar con correo y contraseña sin servidor: la llave de la cuenta de la fundación se deriva del
 * correo y la contraseña (PBKDF2). Con los mismos datos sale la misma cuenta en cualquier equipo,
 * y la contraseña nunca sale del navegador ni se guarda. Solo para la red de pruebas: quien adivine
 * la contraseña tiene la cuenta, y no hay forma de recuperarla si se olvida.
 */
const ITERATIONS = 600_000;
const SALT_PREFIX = "truway-pay:v1:";
const MIN_PASSWORD = 8;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

/** El texto de error en español si lo escrito no sirve, o null si está bien. */
export function validateCredentials(email: string, password: string): string | null {
  if (!EMAIL.test(normalizeEmail(email))) return "Escribe un correo válido, por ejemplo ana@fundacion.org.";
  if (password.length < MIN_PASSWORD) return `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`;
  return null;
}

/** La llave secreta de la cuenta que corresponde a ese correo y contraseña. */
export async function deriveSecret(email: string, password: string): Promise<string> {
  const encoder = new TextEncoder();
  const material = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: encoder.encode(SALT_PREFIX + normalizeEmail(email)), iterations: ITERATIONS },
    material,
    256,
  );
  return Keypair.fromRawEd25519Seed(new Uint8Array(bits) as never).secret();
}

const emailKey = (publicKey: string) => `mxt.fundacion.${publicKey}.email`;

/** El correo con que entró la cuenta, para mostrarlo en "Mi fundación". Nunca la contraseña. */
export function rememberEmail(publicKey: string, email: string): void {
  try {
    localStorage.setItem(emailKey(publicKey), normalizeEmail(email));
  } catch {
    // sin almacenamiento simplemente no se muestra el correo
  }
}

export function readEmail(publicKey: string): string | null {
  try {
    return localStorage.getItem(emailKey(publicKey));
  } catch {
    return null;
  }
}

export function forgetEmail(publicKey: string): void {
  try {
    localStorage.removeItem(emailKey(publicKey));
  } catch {
    // nada que borrar si el almacenamiento está bloqueado
  }
}
