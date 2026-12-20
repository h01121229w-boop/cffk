import { requireUser } from "@/server/telefunc-context";
import { telefuncAction } from "@/server/telefunc-action";
import { applyForAgent, getAgentDashboard, requestWithdrawal, setAgentSkuPrice } from "./service";

async function internalOnGetAgentDashboard() {
  const { database, user } = requireUser();
  return getAgentDashboard(database, user.id);
}

async function internalOnApplyForAgent(input: { slug?: unknown; shopName?: unknown }) {
  const { database, user } = requireUser();
  const created = await applyForAgent(database, user.id, input ?? {});
  return { id: created.id, slug: created.slug, shopName: created.shopName, status: created.status };
}

async function internalOnSetAgentSkuPrice(input: { productSkuId?: unknown; priceMinor?: unknown }) {
  const { database, user } = requireUser();
  return setAgentSkuPrice(database, user.id, input ?? {});
}

async function internalOnRequestAgentWithdrawal(input: { amountMinor?: unknown; accountInfo?: unknown }) {
  const { database, user } = requireUser();
  return requestWithdrawal(database, user.id, input ?? {});
}

export const onGetAgentDashboard = telefuncAction(internalOnGetAgentDashboard);
export const onApplyForAgent = telefuncAction(internalOnApplyForAgent);
export const onSetAgentSkuPrice = telefuncAction(internalOnSetAgentSkuPrice);
export const onRequestAgentWithdrawal = telefuncAction(internalOnRequestAgentWithdrawal);
