import { Purchases } from "@revenuecat/purchases-capacitor";
import { periodFor, type Billing, type Plan } from "../../src/plus/billing";

let configuredKey: string | undefined;

export async function connect(
  user: string,
  sandbox: boolean,
  active: boolean,
): Promise<Billing> {
  const apiKey = sandbox
    ? import.meta.env.VITE_RC_ANDROID_SANDBOX
    : import.meta.env.VITE_RC_ANDROID_PRODUCTION;
  if (!apiKey) throw Error("Unavailable");
  if (configuredKey && configuredKey !== apiKey) throw Error("Restart to change billing environment");
  if (!(await Purchases.isConfigured()).isConfigured) {
    await Purchases.configure({ apiKey, appUserID: user });
    configuredKey = apiKey;
  } else if ((await Purchases.getAppUserID()).appUserID !== user)
    await Purchases.logIn({ appUserID: user });
  const check = async () => {
    if ((await Purchases.getAppUserID()).appUserID !== user)
      throw Error("Account changed");
  };
  const testStore = sandbox && apiKey.startsWith("test_");
  const plans: Plan[] = [];
  if (!active) {
    const { current } = await Purchases.getOfferings();
    for (const pkg of [current?.monthly, current?.annual]) {
      if (!pkg) continue;
      const product = pkg.product;
      const period = periodFor(product.subscriptionPeriod);
      if (
        !period ||
        product.introPrice ||
        (!testStore && (!product.defaultOption?.isBasePlan || product.defaultOption.isPrepaid))
      )
        continue;
      plans.push({
        period,
        price: product.priceString,
        purchase: async () => {
          await check();
          await Purchases.purchasePackage({ aPackage: pkg });
        },
      });
    }
  }
  return {
    plans,
    restore: async () => {
      await check();
      await Purchases.restorePurchases();
    },
    manage: async () => {
      await check();
      return (await Purchases.getCustomerInfo()).customerInfo.managementURL;
    },
  };
}
