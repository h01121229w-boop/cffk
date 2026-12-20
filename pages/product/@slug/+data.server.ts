import { render } from "vike/abort";
import { env } from "cloudflare:workers";
import { getPublicProductDetail } from "@/server/catalog/public";
import { getEnabledPaymentProviders } from "@/server/payment/config";
import { getAgentBySlug, getAgentSkuPrices } from "@/server/agent/service";
import { getSiteSettings, storeCurrency, storeExchangeRate } from "@/server/site/public-settings";
import { convertFromBaseMinor, formatMinor } from "@/lib/money";
import { withServerDataErrorHandling } from "@/server/error-handling";

export type Data = Awaited<ReturnType<typeof data>>;

export async function data(pageContext: { routeParams: { slug: string }; urlParsed?: { search: Record<string, string | string[] | undefined> } }) {
  return withServerDataErrorHandling("page data: product", pageContext, async () => {
    const product = await getPublicProductDetail(env.DB, pageContext.routeParams.slug);
    if (!product) throw render(404);
    const enabledProviders = await getEnabledPaymentProviders(env.DB);
    const allowedIds = product.paymentProviderIds;
    const paymentProviders = allowedIds === null ? enabledProviders : enabledProviders.filter((provider) => allowedIds.includes(provider.id));

    // Agent sub-shop: ?agent=<slug> shows the agent's own prices and tags the
    // order so the price difference is credited to the agent after payment.
    const agentSlugParam = pageContext.urlParsed?.search.agent;
    const agentSlug = typeof agentSlugParam === "string" ? agentSlugParam.trim().toLowerCase() : "";
    let agent: { slug: string; shopName: string } | null = null;
    let skus = product.skus;
    if (agentSlug) {
      const record = await getAgentBySlug(env.DB, agentSlug);
      if (record) {
        agent = { slug: record.slug, shopName: record.shopName };
        const prices = await getAgentSkuPrices(env.DB, record.id);
        const site = await getSiteSettings(env.DB);
        const currency = storeCurrency(site);
        const exchangeRate = storeExchangeRate(site);
        skus = product.skus.map((sku) => {
          const override = prices.get(sku.id);
          if (override === undefined) return sku;
          const priceMinor = convertFromBaseMinor(override, currency, exchangeRate);
          if (priceMinor < sku.priceMinor) return sku;
          return { ...sku, price: formatMinor(priceMinor, currency), priceMinor };
        });
      }
    }
    const primary = skus[0] ?? product;
    return { ...product, skus, price: primary.price, priceMinor: primary.priceMinor, paymentProviders, agent };
  });
}
