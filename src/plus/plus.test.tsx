import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import {
  membership,
  profiles,
  validPhoto,
} from "../../supabase/functions/_shared/plus";
import { allowance, periodFor } from "./billing";
import { PhotoAllowance } from "./PlusSheet";
import { PlusContext } from "./context";

vi.mock("../supabaseClient", () => ({ supabase: {} }));
describe("Plus billing", () => {
  const expires_date = "2027-01-01T00:00:00.000Z";
  const sub = { store: "play_store", is_sandbox: true, expires_date };
  const customer = (extra = {}) => ({
    entitlements: { plus: { product_identifier: "plan", expires_date } },
    subscriptions: { plan: { ...sub, ...extra } },
  });
  it("never applies sandbox payments to live or grants access based on a pending payment", () => {
    expect(membership(customer(), false).until_at).toBeNull();
    expect(
      membership({ ...customer(), entitlements: {} }, true).until_at,
    ).toBeNull();
  });
  it("keeps a cancelled plan through expiry, honours provider grace and removes refunds", () => {
    expect(
      membership(customer({ unsubscribe_detected_at: "yes" }), true),
    ).toMatchObject({ until_at: expires_date, renew: false });
    expect(
      membership(customer({ refunded_at: "yes" }), true).until_at,
    ).toBeNull();
    const grace = "2027-01-04T00:00:00.000Z";
    expect(
      membership(
        customer({
          grace_period_expires_date: grace,
          billing_issues_detected_at: "yes",
        }),
        true,
      ).until_at,
    ).toBe(grace);
    expect(() =>
      membership({ ...customer(), subscriptions: {} }, true),
    ).toThrow();
  });
  it("accepts only configured monthly and annual intervals", () => {
    expect(["P1M", "P1Y", "P1W", null].map(periodFor)).toEqual([
      "month",
      "year",
      null,
      null,
    ]);
  });
});
describe("Plus photos", () => {
  it("counts replacement capacity, retaining over-limit accounts read-only for new photos", () => {
    expect(allowance(49, false, 1).exceeds).toBe(false);
    expect(allowance(49, false, 2).exceeds).toBe(true);
    expect(allowance(49, false, 2, 1).exceeds).toBe(false);
    expect(allowance(120, false, 1, 1).exceeds).toBe(true);
    expect(allowance(120, true, 5).warn).toBe(false);
  });
  it("checks actual JPEG dimensions and rejects metadata and invalid files", async () => {
    const img = sharp({
      create: { width: 2000, height: 100, channels: 3, background: "white" },
    }).jpeg();
    const bytes = await img.toBuffer();
    expect(validPhoto(bytes, profiles.standard)).toBe(false);
    expect(validPhoto(bytes, profiles.enhanced)).toBe(true);
    expect(
      validPhoto(await img.withMetadata().toBuffer(), profiles.enhanced),
    ).toBe(false);
    expect(validPhoto(bytes.subarray(0, 100), profiles.enhanced)).toBe(false);
  });
  const render = (
    count: number,
    gallery: boolean,
    active = false,
    dismissed = false,
    enabled = true,
  ) =>
    renderToStaticMarkup(
      <PlusContext.Provider
        value={{
          refresh: () => {},
          status: {
            count,
            active,
            enabled,
            dismissed,
            user: "fixture",
            checked: null,
            until: null,
            renewing: false,
            store: null,
            sandbox: true,
          },
        }}
      >
        <PhotoAllowance gallery={gallery} selected={1} clear={() => {}} />
      </PlusContext.Provider>,
    );
  it("shows a single dismissible Photos campaign only for eligible free users", () => {
    expect(render(39, true)).toBe("");
    expect(render(40, true)).toContain("Dismiss");
    expect(render(50, true, false, true)).toBe("");
    expect(render(60, true, true)).toBe("");
    expect(render(50, true, false, false, false)).toBe("");
  });
  it("keeps upload warnings functional after campaign dismissal", () => {
    expect(render(44, false)).toBe("");
    expect(render(45, false)).toContain("5 photo slots");
    expect(render(50, false, false, true)).toContain("Continue without photos");
  });
});
