import { Purchases } from "@revenuecat/purchases-js";
import { periodFor, type Billing, type Plan } from "./billing";

export async function connect(
  user: string,
  sandbox: boolean,
  active: boolean,
): Promise<Billing> {
  const apiKey = sandbox
    ? import.meta.env.VITE_RC_WEB_SANDBOX
    : import.meta.env.VITE_RC_WEB_PRODUCTION;
  if (!apiKey) throw Error("Unavailable");
  const sdk = Purchases.isConfigured()
    ? Purchases.getSharedInstance()
    : Purchases.configure({ apiKey, appUserId: user });
  if (sdk.isSandbox() !== sandbox) throw Error("Billing environment mismatch");
  if (sdk.getAppUserId() !== user) await sdk.changeUser(user);
  const check = () => {
    if (sdk.getAppUserId() !== user) throw Error("Account changed");
  };
  const plans: Plan[] = [];
  if (!active) {
    const current = (await sdk.getOfferings()).current;
    for (const pkg of [current?.monthly, current?.annual]) {
      if (!pkg) continue;
      const product = pkg.webBillingProduct;
      const period = periodFor(product.normalPeriodDuration);
      if (
        !period ||
        !product.defaultSubscriptionOption ||
        product.freeTrialPhase ||
        product.introPricePhase
      )
        continue;
      plans.push({
        period,
        price: product.price.formattedPrice,
        purchase: async (htmlTarget) => {
          check();
          await sdk.purchase({ rcPackage: pkg, htmlTarget });
        },
      });
    }
  }
  return {
    plans,
    restore: async () => {
      check();
      await sdk.getCustomerInfo();
    },
    manage: async () => {
      check();
      return (await sdk.getCustomerInfo()).managementURL;
    },
  };
}
