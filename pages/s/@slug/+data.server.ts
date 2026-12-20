import { render } from "vike/abort";
import { env } from "cloudflare:workers";
import { getAgentShop } from "@/server/agent/service";
import { withServerDataErrorHandling } from "@/server/error-handling";

export type Data = Awaited<ReturnType<typeof data>>;

export async function data(pageContext: { routeParams: { slug: string } }) {
  return withServerDataErrorHandling("page data: agent shop", pageContext, async () => {
    const shop = await getAgentShop(env.DB, pageContext.routeParams.slug);
    if (!shop) throw render(404);
    return shop;
  });
}
