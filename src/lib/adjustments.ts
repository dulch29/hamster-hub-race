export const MAX_BALANCE = 2147483647;

export function validateDelta(delta: number): void {
  if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > MAX_BALANCE) {
    throw new Error("Enter a nonzero whole number within the supported balance range");
  }
}

export function applyCoinDelta(coins: number, delta: number): number {
  validateDelta(delta);
  const next = Math.max(0, coins + delta);
  if (next > MAX_BALANCE) throw new Error("Balance exceeds the supported maximum");
  return next;
}
