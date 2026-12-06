/** La app publicada (GitHub Pages): abre en cualquier celular, esté en la red que esté. */
export const PUBLISHED_URL = "https://carlosfigueroav.github.io/MxT/";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
/** IPv4 privadas (10/8, 172.16/12, 192.168/16): la app corre en la red local, no en internet. */
const PRIVATE_IP = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;

type Where = Pick<Location, "hostname" | "href">;

/**
 * Base para los enlaces y QR que se comparten. Tienen que abrir en el celular de cualquier
 * persona, con datos o en otro Wi-Fi, así que se usa, en orden: VITE_PUBLIC_URL si está definida,
 * la app publicada si esta corre en este computador o en la red local (un enlace con "localhost"
 * o con una IP privada no abre desde otra red), o la dirección actual.
 */
export function publicBase(loc: Where = location, configured = import.meta.env.VITE_PUBLIC_URL as string | undefined): string {
  if (configured) return configured;
  if (LOCAL_HOSTS.has(loc.hostname) || PRIVATE_IP.test(loc.hostname)) return PUBLISHED_URL;
  return loc.href.split("#")[0];
}
