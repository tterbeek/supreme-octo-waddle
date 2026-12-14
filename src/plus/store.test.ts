import { beforeEach, describe, it, vi, expect } from "vitest";
import { connect } from "./store";

const sdk = vi.hoisted(() => ({
  user: "first",
  isSandbox: () => true,
  getAppUserId: () => sdk.user,
  changeUser: async (user: string) => {
    sdk.user = user;
  },
  purchase: vi.fn(),
  getCustomerInfo: vi.fn(),
  getOfferings: vi.fn(),
}));
vi.mock("@revenuecat/purchases-js", () => ({
  Purchases: { isConfigured: () => true, getSharedInstance: () => sdk },
}));
const offer = (period: string, price: string, trial = false) => ({
  webBillingProduct: {
    normalPeriodDuration: period,
    price: { formattedPrice: price },
    defaultSubscriptionOption: {},
    freeTrialPhase: trial || null,
  },
});
describe("Web store", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_RC_WEB_SANDBOX", "fixture");
    sdk.user = "first";
    vi.clearAllMocks();
    sdk.getOfferings.mockResolvedValue({
      current: { monthly: offer("P1M", "£3"), annual: offer("P1Y", "£29") },
    });
  });
  it("uses provider terms and prices and requires explicit checkout", async () => {
    const billing = await connect("first", true, false);
    expect(billing.plans.map((p) => [p.period, p.price])).toEqual([
      ["month", "£3"],
      ["year", "£29"],
    ]);
    expect(sdk.purchase).not.toHaveBeenCalled();
    await billing.plans[0].purchase({} as HTMLElement);
    expect(sdk.purchase).toHaveBeenCalledOnce();
  });
  it("rejects a stale checkout after switching accounts and supports restore", async () => {
    const old = await connect("first", true, false);
    const current = await connect("second", true, true);
    await expect(old.plans[1].purchase({} as HTMLElement)).rejects.toThrow(
      "Account changed",
    );
    expect(current.plans).toHaveLength(0);
    await current.restore();
    expect(sdk.getCustomerInfo).toHaveBeenCalledOnce();
  });
  it("does not offer missing configuration, trials or unrelated plans", async () => {
    sdk.getOfferings.mockResolvedValue({
      current: {
        monthly: offer("P1M", "£3", true),
        annual: offer("P1W", "£1"),
      },
    });
    expect((await connect("first", true, false)).plans).toEqual([]);
    vi.stubEnv("VITE_RC_WEB_SANDBOX", "");
    await expect(connect("first", true, false)).rejects.toThrow();
  });
});
