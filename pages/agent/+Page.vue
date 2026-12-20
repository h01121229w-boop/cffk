<template>
  <main class="min-h-screen bg-muted/30">
    <header class="border-b bg-background">
      <div class="mx-auto flex min-h-16 max-w-5xl items-center justify-between gap-4 px-5">
        <a href="/" class="font-semibold">代理中心</a>
        <a href="/account" class="text-sm text-muted-foreground underline underline-offset-4">我的账户</a>
      </div>
    </header>
    <section class="mx-auto flex max-w-5xl flex-col gap-6 px-5 py-10">
      <p v-if="loading" class="py-16 text-center text-sm text-muted-foreground">加载中…</p>

      <Card v-else-if="!dashboard?.agent">
        <CardHeader>
          <CardTitle>申请成为代理</CardTitle>
          <CardDescription>开通后你将拥有自己的子站链接，可自行为商品定价，卖出差价计入余额。提交后等待管理员审核启用。</CardDescription>
        </CardHeader>
        <CardContent class="grid gap-4">
          <label class="grid gap-2 text-sm font-medium">子站标识（小写字母/数字/连字符，3-32 位）
            <Input v-model="applySlug" placeholder="例如 xiaoming" />
          </label>
          <label class="grid gap-2 text-sm font-medium">店铺名称
            <Input v-model="applyShopName" placeholder="例如 小明的数卡小店" />
          </label>
        </CardContent>
        <CardFooter class="justify-end">
          <Button :disabled="applying" @click="apply">{{ applying ? "提交中…" : "提交申请" }}</Button>
        </CardFooter>
      </Card>

      <template v-else>
        <Card>
          <CardHeader>
            <CardTitle>{{ dashboard.agent.shopName }}</CardTitle>
            <CardDescription>
              状态：{{ statusLabel(dashboard.agent.status) }}
              <span v-if="dashboard.agent.status === 'PENDING'">（等待管理员审核启用）</span>
              <span v-else-if="dashboard.agent.status === 'DISABLED'">（已被禁用，子站不可访问）</span>
            </CardDescription>
          </CardHeader>
          <CardContent class="grid gap-3">
            <p class="text-sm">子站链接：<a class="font-medium underline underline-offset-4" :href="dashboard.agent.shopPath">{{ shopUrl }}</a></p>
            <p class="text-sm">可用余额：<span class="text-xl font-semibold text-orange-600">{{ dashboard.agent.balance }}</span></p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>商品定价</CardTitle>
            <CardDescription>售价不得低于主站价；留空保存则恢复主站价。差价在订单支付成功后计入余额。</CardDescription>
          </CardHeader>
          <CardContent class="grid gap-3">
            <div v-for="item in dashboard.products" :key="item.skuId" class="flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3">
              <div class="min-w-0 flex-1">
                <p class="truncate font-medium">{{ item.productName }} · {{ item.skuName }}</p>
                <p class="text-xs text-muted-foreground">主站价 {{ item.basePrice }}<span v-if="item.agentPrice">，当前售价 {{ item.agentPrice }}</span></p>
              </div>
              <Input v-model="priceInputs[item.skuId]" class="w-32" type="number" min="0" step="0.01" placeholder="售价(元)" />
              <Button size="sm" :disabled="savingSkuId === item.skuId" @click="savePrice(item)">{{ savingSkuId === item.skuId ? "保存中…" : "保存" }}</Button>
            </div>
            <p v-if="!dashboard.products.length" class="text-sm text-muted-foreground">主站暂无上架商品。</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>子站订单</CardTitle></CardHeader>
          <CardContent class="grid gap-2">
            <div v-for="item in dashboard.orders" :key="item.orderNo" class="flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 text-sm">
              <span class="font-medium">{{ item.productName }}</span>
              <span class="text-muted-foreground">{{ item.orderNo }}</span>
              <span>金额 {{ item.amount }}</span>
              <span>差价 {{ item.commission }}</span>
              <Badge :variant="item.paymentStatus === 'PAID' ? 'default' : 'outline'">{{ item.paymentStatus === 'PAID' ? "已支付" : "未支付" }}</Badge>
              <span class="text-xs text-muted-foreground">{{ formatDate(item.createdAt) }}</span>
            </div>
            <p v-if="!dashboard.orders.length" class="text-sm text-muted-foreground">暂无订单。</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>申请提现</CardTitle>
            <CardDescription>提交后余额立即扣除，管理员打款后标记完成；被驳回则退回余额。</CardDescription>
          </CardHeader>
          <CardContent class="grid gap-4">
            <label class="grid gap-2 text-sm font-medium">提现金额（元）
              <Input v-model="withdrawAmount" type="number" min="0" step="0.01" />
            </label>
            <label class="grid gap-2 text-sm font-medium">收款信息（支付宝账号/微信/QQ 等）
              <Input v-model="withdrawAccount" placeholder="例如 支付宝 138xxxxxxxx" />
            </label>
            <div v-if="dashboard.withdrawals.length" class="grid gap-2">
              <div v-for="item in dashboard.withdrawals" :key="item.id" class="flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 text-sm">
                <span class="font-medium">{{ item.amount }}</span>
                <span class="text-muted-foreground">{{ item.accountInfo }}</span>
                <Badge :variant="item.status === 'PAID' ? 'default' : item.status === 'REJECTED' ? 'destructive' : 'outline'">{{ withdrawLabel(item.status) }}</Badge>
                <span class="text-xs text-muted-foreground">{{ formatDate(item.createdAt) }}</span>
              </div>
            </div>
          </CardContent>
          <CardFooter class="justify-end">
            <Button :disabled="withdrawing" @click="withdraw">{{ withdrawing ? "提交中…" : "提交提现" }}</Button>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader><CardTitle>余额流水</CardTitle></CardHeader>
          <CardContent class="grid gap-2">
            <div v-for="item in dashboard.ledger" :key="item.id" class="flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 text-sm">
              <span>{{ ledgerLabel(item.type) }}</span>
              <span :class="item.amountMinor >= 0 ? 'text-green-600' : 'text-destructive'">{{ item.amountMinor >= 0 ? "+" : "-" }}{{ item.amount }}</span>
              <span class="text-muted-foreground">余额 {{ item.balanceAfter }}</span>
              <span v-if="item.note" class="text-muted-foreground">{{ item.note }}</span>
              <span class="text-xs text-muted-foreground">{{ formatDate(item.createdAt) }}</span>
            </div>
            <p v-if="!dashboard.ledger.length" class="text-sm text-muted-foreground">暂无流水。</p>
          </CardContent>
        </Card>
      </template>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { runTelefunc } from "@/lib/telefunc-client";
import { onApplyForAgent, onGetAgentDashboard, onRequestAgentWithdrawal, onSetAgentSkuPrice } from "@/server/agent/agent.telefunc";

type Dashboard = Awaited<ReturnType<typeof onGetAgentDashboard>>;
const loading = ref(true);
const dashboard = ref<Dashboard | null>(null);
const applySlug = ref("");
const applyShopName = ref("");
const applying = ref(false);
const priceInputs = reactive<Record<number, string>>({});
const savingSkuId = ref<number | null>(null);
const withdrawAmount = ref("");
const withdrawAccount = ref("");
const withdrawing = ref(false);

const shopUrl = computed(() => dashboard.value?.agent ? `${window.location.origin}${dashboard.value.agent.shopPath}` : "");

function statusLabel(status: string) {
  return { PENDING: "待审核", ACTIVE: "已启用", DISABLED: "已禁用" }[status] ?? status;
}
function withdrawLabel(status: string) {
  return { PENDING: "待打款", PAID: "已打款", REJECTED: "已驳回" }[status] ?? status;
}
function ledgerLabel(type: string) {
  return { COMMISSION: "订单差价", WITHDRAW: "提现", ADJUST: "调整" }[type] ?? type;
}
function formatDate(value: Date | string) {
  return new Date(value).toLocaleString("zh-CN");
}
function yuanToMinor(value: string): number | null {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return Math.round(amount * 100);
}

async function load() {
  loading.value = true;
  try {
    dashboard.value = await runTelefunc(() => onGetAgentDashboard());
    for (const item of dashboard.value.products) {
      priceInputs[item.skuId] = item.agentPriceMinor === null ? "" : String(item.agentPriceMinor / 100);
    }
  } catch { /* runTelefunc owns feedback */ } finally { loading.value = false; }
}

async function apply() {
  applying.value = true;
  try {
    await runTelefunc(() => onApplyForAgent({ slug: applySlug.value, shopName: applyShopName.value }), { successMessage: "申请已提交，等待管理员审核。" });
    await load();
  } catch { /* runTelefunc owns feedback */ } finally { applying.value = false; }
}

async function savePrice(item: Dashboard["products"][number]) {
  const raw = (priceInputs[item.skuId] ?? "").trim();
  const priceMinor = raw === "" ? null : yuanToMinor(raw);
  if (raw !== "" && priceMinor === null) return;
  savingSkuId.value = item.skuId;
  try {
    await runTelefunc(() => onSetAgentSkuPrice({ productSkuId: item.skuId, priceMinor }), { successMessage: "售价已保存。" });
    await load();
  } catch { /* runTelefunc owns feedback */ } finally { savingSkuId.value = null; }
}

async function withdraw() {
  const amountMinor = yuanToMinor(withdrawAmount.value);
  if (amountMinor === null || !withdrawAccount.value.trim()) return;
  withdrawing.value = true;
  try {
    await runTelefunc(() => onRequestAgentWithdrawal({ amountMinor, accountInfo: withdrawAccount.value }), { successMessage: "提现申请已提交。" });
    withdrawAmount.value = "";
    await load();
  } catch { /* runTelefunc owns feedback */ } finally { withdrawing.value = false; }
}

onMounted(load);
</script>
