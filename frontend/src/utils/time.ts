// WIB uses UTC+07:00 year-round. Only convert timestamps with an explicit zone.
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

export function toWibTimestamp(value: string | null) {
  if (typeof value !== 'string') return value;
  const zone = value.match(/(\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/i);
  if (!zone) return value;
  const instant = Date.parse(value);
  if (!Number.isFinite(instant)) return value;

  const local = new Date(instant + WIB_OFFSET_MS).toISOString();
  // Laravel can supply microseconds, which Date would truncate to milliseconds.
  return local.slice(0, 19) + (zone[1] || '') + '+07:00';
}

export function wibDate(timestamp: string | number) {
  const instant = new Date(timestamp).getTime();
  if (!Number.isFinite(instant)) return '';
  return new Date(instant + WIB_OFFSET_MS).toISOString().slice(0, 10);
}
