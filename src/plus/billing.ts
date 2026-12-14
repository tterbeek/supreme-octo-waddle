export type Plan = {
  period: "month" | "year";
  price: string;
  purchase: (target: HTMLElement) => Promise<void>;
};
export type Billing = {
  plans: Plan[];
  restore: () => Promise<void>;
  manage: () => Promise<string | null>;
};
export function periodFor(period: string | null) {
  return period === "P1M" ? "month" : period === "P1Y" ? "year" : null;
}
export function allowance(
  count: number,
  active: boolean,
  selected: number,
  replacing = 0,
) {
  const remaining = Math.max(0, 50 - count);
  return {
    remaining,
    card: !active && count >= 40,
    warn: !active && (count >= 45 || selected > remaining),
    exceeds:
      !active &&
      selected > 0 &&
      (remaining === 0 || selected > remaining + replacing),
  };
}
