<template>
  <section class="flex w-full flex-col gap-6">
    <AdminPageHeader />
    <Card>
      <CardHeader><CardTitle>代理列表</CardTitle><CardDescription>审核启用代理子站，或禁用违规代理。禁用后子站不可访问、不可下单。</CardDescription></CardHeader>
      <CardContent class="grid gap-2">
        <div v-for="item in agents" :key="item.id" class="flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 text-sm">
          <span class="font-medium">{{ item.shopName }}</span>
          <a class="underline underline-offset-4" :href="item.shopPath" target="_blank" rel="noreferrer">{{ item.shopPath }}</a>
          <span class="text-muted-foreground">{{ item.userName }} · {{ item.userEmail }}</span>
          <span>余额 {{ item.balance }}</span>
          <Badge :variant="item.status === 'ACTIVE' ? 'default' : item.status === 'DISABLED' ? 'destructive' : 'outline'">{{ statusLabel(item.status) }}</Badge>
          <span class="ml-auto flex gap-2">
            <Button v-if="item.status !== 'ACTIVE'" size="sm" :disabled="busyId === item.id" @click="setStatus(item.id, 'ACTIVE')">启用</Button>
            <Button v-if="item.status === 'ACTIVE'" size="sm" variant="outline" :disabled="busyId === item.id" @click="setStatus(item.id, 'DISABLED')">禁用</Button>
          </span>
        </div>
        <p v-if="!loading && !agents.length" class="text-sm text-muted-foreground">暂无代理申请。</p>
      </CardContent>
    </Card>

    <Card>
      <CardHeader><CardTitle>提现申请</CardTitle><CardDescription>打款后点“标记已打款”；驳回会把金额退回代理余额。</CardDescription></CardHeader>
      <CardContent class="grid gap-2">
        <div v-for="item in withdrawals" :key="item.id" class="flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 text-sm">
          <span class="font-medium">{{ item.shopName }}（{{ item.agentSlug }}）</span>
          <span>{{ item.amount }}</span>
          <span class="text-muted-foreground">{{ item.accountInfo }}</span>
          <Badge :variant="item.status === 'PAID' ? 'default' : item.status === 'REJECTED' ? 'destructive' : 'outline'">{{ withdrawLabel(item.status) }}</Badge>
          <span class="text-xs text-muted-foreground">{{ formatDate(item.createdAt) }}</span>
          <span v-if="item.status === 'PENDING'" class="ml-auto flex gap-2">
            <Button size="sm" :disabled="busyWithdrawalId === item.id" @click="process(item.id, 'PAID')">标记已打款</Button>
            <Button size="sm" variant="outline" :disabled="busyWithdrawalId === item.id" @click="process(item.id, 'REJECTED')">驳回</Button>
          </span>
        </div>
        <p v-if="!loading && !withdrawals.length" class="text-sm text-muted-foreground">暂无提现申请。</p>
      </CardContent>
    </Card>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import AdminPageHeader from "@/components/admin/AdminPageHeader.vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { runTelefunc } from "@/lib/telefunc-client";
import { onListAgents, onProcessAgentWithdrawal, onSetAgentStatus } from "@/server/agent/admin.telefunc";

type AgentList = Awaited<ReturnType<typeof onListAgents>>;
const loading = ref(true);
const agents = ref<AgentList["agents"]>([]);
const withdrawals = ref<AgentList["withdrawals"]>([]);
const busyId = ref<number | null>(null);
const busyWithdrawalId = ref<number | null>(null);

function statusLabel(status: string) {
  return { PENDING: "待审核", ACTIVE: "已启用", DISABLED: "已禁用" }[status] ?? status;
}
function withdrawLabel(status: string) {
  return { PENDING: "待打款", PAID: "已打款", REJECTED: "已驳回" }[status] ?? status;
}
function formatDate(value: Date | string) {
  return new Date(value).toLocaleString("zh-CN");
}

async function load() {
  loading.value = true;
  try {
    const result = await runTelefunc(() => onListAgents());
    agents.value = result.agents;
    withdrawals.value = result.withdrawals;
  } catch { /* runTelefunc owns feedback */ } finally { loading.value = false; }
}

async function setStatus(agentId: number, status: string) {
  busyId.value = agentId;
  try {
    await runTelefunc(() => onSetAgentStatus({ agentId, status }), { successMessage: status === "ACTIVE" ? "代理已启用。" : "代理已禁用。" });
    await load();
  } catch { /* runTelefunc owns feedback */ } finally { busyId.value = null; }
}

async function process(withdrawalId: number, action: string) {
  busyWithdrawalId.value = withdrawalId;
  try {
    await runTelefunc(() => onProcessAgentWithdrawal({ withdrawalId, action }), { successMessage: action === "PAID" ? "已标记打款。" : "已驳回，金额退回代理余额。" });
    await load();
  } catch { /* runTelefunc owns feedback */ } finally { busyWithdrawalId.value = null; }
}

onMounted(load);
</script>
