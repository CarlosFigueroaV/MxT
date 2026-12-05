/** IP de la red local de esta computadora (la inyecta vite.config.ts solo en desarrollo). */
declare const __LAN_HOST__: string;

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

type Where = Pick<Location, "hostname" | "protocol" | "port" | "pathname" | "href">;

/**
 * Base para los enlaces y QR que se comparten. Un enlace con "localhost" no abre en otro
 * dispositivo, así que se usa, en orden: VITE_PUBLIC_URL (la URL publicada), la IP de la red
 * local si la app corre en localhost, o la dirección actual. El puerto es siempre el de la
 * dirección actual: si otra app ya ocupaba el 5173 y Vite eligió otro, el QR sigue apuntando
 * a esta app.
 */
export function publicBase(loc: Where = location, lanHost: string = typeof __LAN_HOST__ === "string" ? __LAN_HOST__ : ""): string {
  const configured = import.meta.env.VITE_PUBLIC_URL as string | undefined;
  if (configured) return configured;
  if (LOCAL_HOSTS.has(loc.hostname) && lanHost) return `${loc.protocol}//${lanHost}${loc.port ? `:${loc.port}` : ""}${loc.pathname}`;
  return loc.href.split("#")[0];
}
