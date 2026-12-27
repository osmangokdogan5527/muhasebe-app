// 28.12.2026 geçişi. Eski kayıtlarda alan eksik, kurucunun süresiz seçimi ise açıkça null.
export const LEGACY_END = Date.parse('2027-12-28T23:59:59.999+03:00');
export const OFFLINE_LIMIT = 24 * 60 * 60 * 1000;

export function effectiveExpiry(data: Record<string, unknown>, parse: (v: unknown) => number | null) {
  if (!('licenseExpiresAt' in data)) return LEGACY_END;
  return data.licenseExpiresAt === null ? null : (parse(data.licenseExpiresAt) ?? 0);
}

export function offlineAllowed(verified: number, now: number) {
  return Number.isFinite(verified) && verified > 0 &&
    now >= verified - 300_000 && now < verified + OFFLINE_LIMIT;
}

export function warningTone(days: number) {
  return days <= 3 ? 'red' : days <= 7 ? 'orange' : 'amber';
}

export function nextYear(base: number | null, now: number) {
  const date = new Date(Math.max(base ?? now, now) + 3 * 3600000);
  const month = date.getUTCMonth();
  date.setUTCFullYear(date.getUTCFullYear() + 1);
  if (date.getUTCMonth() !== month) date.setUTCDate(0);
  date.setUTCHours(20, 59, 59, 999);
  return date;
}
