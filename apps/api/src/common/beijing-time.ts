/** 统一使用北京时间（UTC+8）计算自然日/自然月，避免服务器时区差异 */
export type BeijingPeriodParts = { dayKey: string; monthKey: string };

export function beijingParts(date = new Date()): BeijingPeriodParts {
  const shifted = new Date(date.getTime() + 8 * 3600 * 1000);
  const y = shifted.getUTCFullYear();
  const m = shifted.getUTCMonth() + 1;
  const d = shifted.getUTCDate();
  const p = (n: number) => String(n).padStart(2, '0');
  return {
    dayKey: `${y}-${p(m)}-${p(d)}`,
    monthKey: `${y}-${p(m)}`,
  };
}

export function shiftMonth(monthKey: string, offset: number) {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + offset, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}
