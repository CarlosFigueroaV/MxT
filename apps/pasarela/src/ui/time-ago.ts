const ago = new Intl.RelativeTimeFormat("es", { numeric: "auto" });

/** "hace 5 minutos", "ayer"… a partir de una fecha ISO. */
export function timeAgo(iso: string): string {
  const s = Math.round((new Date(iso).getTime() - Date.now()) / 1000);
  if (s > -60) return ago.format(s, "second");
  if (s > -3600) return ago.format(Math.round(s / 60), "minute");
  if (s > -86400) return ago.format(Math.round(s / 3600), "hour");
  return ago.format(Math.round(s / 86400), "day");
}
