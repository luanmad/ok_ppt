/** 积分统一保留 1 位小数，避免浮点累加出现 0.30000000000000004 */
export function roundPoints(value: number) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 10) / 10;
}

/** 将输入收敛为 0.1 精度，用于后台配置与手动加减分 */
export function toPointAmount(value: any, fallback: number, min: number, max: number) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, roundPoints(n)));
}

/** 展示积分：整数不带 .0，小数保留 1 位 */
export function formatPoints(value: number) {
  return String(roundPoints(value));
}
