export const profiles = {
  standard: { edge: 1600, quality: 0.75, bytes: 3_000_000 },
  enhanced: { edge: 2560, quality: 0.88, bytes: 7_000_000 },
  thumbnail: { edge: 480, quality: 0.7, bytes: 500_000 },
};

export function acceptsBillingEvent(type: unknown, environment: unknown, sandbox: boolean) {
  // RevenueCat transfer events can omit the environment. The subscriber lookup
  // still verifies the actual purchase environment before changing access.
  if (type === "TRANSFER" && environment == null) return true;
  return environment === (sandbox ? "SANDBOX" : "PRODUCTION");
}

type Subscription = {
  store: string;
  is_sandbox: boolean;
  refunded_at?: string;
  unsubscribe_detected_at?: string;
  billing_issues_detected_at?: string;
  grace_period_expires_date?: string;
  expires_date: string;
};
type Subscriber = {
  entitlements: { plus?: { product_identifier: string; expires_date: string } };
  subscriptions: Record<string, Subscription>;
};

export function membership(customer: Subscriber, sandbox: boolean) {
  const inactive = { until_at: null, source: null, renew: false };
  if (!customer?.subscriptions || !customer.entitlements)
    throw Error("Incomplete subscriber");
  const entitlement = customer.entitlements.plus;
  if (!entitlement) return inactive;
  const sub = customer.subscriptions[entitlement.product_identifier];
  if (!sub || typeof sub.is_sandbox !== "boolean")
    throw Error("Incomplete subscription");
  if (sub.is_sandbox !== sandbox || sub.refunded_at) return inactive;
  const end = Math.min(
    Date.parse(entitlement.expires_date),
    Date.parse(sub.expires_date),
  );
  const grace = sub.billing_issues_detected_at && sub.grace_period_expires_date;
  return {
    until_at: new Date(
      grace ? Math.max(end, Date.parse(grace)) : end,
    ).toISOString(),
    source: sub.store,
    renew: !sub.unsubscribe_detected_at && !sub.billing_issues_detected_at,
  };
}

// Accept canvas JPEG only. Reject APP1/metadata, oversized frames and malformed segments.
export function validPhoto(
  bytes: Uint8Array,
  profile: typeof profiles.standard,
) {
  if (
    bytes.length > profile.bytes ||
    bytes[0] !== 255 ||
    bytes[1] !== 216 ||
    bytes.at(-2) !== 255 ||
    bytes.at(-1) !== 217
  )
    return false;
  let frame = false;
  const word = (i: number) => (bytes[i] << 8) + bytes[i + 1];
  for (let i = 2; i + 4 < bytes.length;) {
    if (bytes[i++] !== 255) return false;
    const tag = bytes[i++],
      size = word(i);
    if (size < 2 || i + size >= bytes.length) return false;
    if (tag === 218) return frame;
    if (tag === 192 || tag === 194) {
      if (
        frame ||
        size < 8 ||
        !word(i + 3) ||
        !word(i + 5) ||
        Math.max(word(i + 3), word(i + 5)) > profile.edge
      )
        return false;
      frame = true;
    } else if (![224, 226, 219, 196, 221].includes(tag)) return false;
    i += size;
  }
  return false;
}
