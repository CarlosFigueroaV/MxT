/** Dirección de red local del servidor de desarrollo (la inyecta vite.config.ts). */
declare const __LAN_URL__: string;

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Base para los enlaces y QR que se comparten. Un enlace con "localhost" no abre en otro
 * dispositivo, así que se usa, en orden: VITE_PUBLIC_URL (la URL publicada), la IP de la red
 * local si la app corre en localhost, o la dirección actual.
 */
export function publicBase(loc: Pick<Location, "hostname" | "href"> = location): string {
  const configured = import.meta.env.VITE_PUBLIC_URL as string | undefined;
  if (configured) return configured;
  const lan = typeof __LAN_URL__ === "string" ? __LAN_URL__ : "";
  if (LOCAL_HOSTS.has(loc.hostname) && lan) return lan;
  return loc.href.split("#")[0];
}
