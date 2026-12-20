import { requireAdmin } from "@/server/telefunc-context";
import { telefuncAction } from "@/server/telefunc-action";
import { listAgentsForAdmin, processWithdrawal, setAgentStatus } from "./service";

async function internalOnListAgents() {
  const { database } = requireAdmin();
  return listAgentsForAdmin(database);
}

async function internalOnSetAgentStatus(input: { agentId?: unknown; status?: unknown }) {
  const { database } = requireAdmin();
  return setAgentStatus(database, input ?? {});
}

async function internalOnProcessAgentWithdrawal(input: { withdrawalId?: unknown; action?: unknown }) {
  const { database } = requireAdmin();
  return processWithdrawal(database, input ?? {});
}

export const onListAgents = telefuncAction(internalOnListAgents);
export const onSetAgentStatus = telefuncAction(internalOnSetAgentStatus);
export const onProcessAgentWithdrawal = telefuncAction(internalOnProcessAgentWithdrawal);
