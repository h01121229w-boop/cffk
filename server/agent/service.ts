import { and, asc, desc, eq } from "drizzle-orm";
import { createDrizzleDb } from "@/database/drizzle";
import { agent, agentLedger, agentSkuPrice, agentWithdrawal, order, productSku, productV2, user } from "@/database/drizzle/schema";
import { appError } from "@/lib/app-error";
import { formatCnyMinor } from "@/lib/money";

export type AgentStatus = "PENDING" | "ACTIVE" | "DISABLED";

const RESERVED_SLUGS = new Set(["admin", "api", "account", "agent", "login", "signup", "setup", "order", "checkout", "product", "s"]);

export function normalizeAgentSlug(value: unknown): string {
  const slug = String(value ?? "").trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{2,31}$/.test(slug) || RESERVED_SLUGS.has(slug)) appError("AGENT_SLUG_INVALID");
  return slug;
}

function text(value: unknown, code: string, maxLength: number): string {
  const normalized = String(value ?? "").trim();
  if (!normalized || normalized.length > maxLength) appError(code);
  return normalized;
}

function positiveMinor(value: unknown, code: string): number {
  const amount = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(amount) || amount <= 0) appError(code);
  return amount;
}

export async function getAgentBySlug(database: D1Database, slug: string, activeOnly = true) {
  const normalized = slug.trim().toLowerCase();
  if (!normalized) return null;
  const [record] = await createDrizzleDb(database).select().from(agent)
    .where(activeOnly ? and(eq(agent.slug, normalized), eq(agent.status, "ACTIVE")) : eq(agent.slug, normalized))
    .limit(1);
  return record ?? null;
}

export async function getAgentByUserId(database: D1Database, userId: string) {
  const [record] = await createDrizzleDb(database).select().from(agent).where(eq(agent.userId, userId)).limit(1);
  return record ?? null;
}

/** Agent price overrides (CNY minor) keyed by SKU id. */
export async function getAgentSkuPrices(database: D1Database, agentId: number): Promise<Map<number, number>> {
  const rows = await createDrizzleDb(database).select({ productSkuId: agentSkuPrice.productSkuId, priceMinor: agentSkuPrice.priceMinor })
    .from(agentSkuPrice).where(eq(agentSkuPrice.agentId, agentId));
  return new Map(rows.map((row) => [row.productSkuId, row.priceMinor]));
}

/**
 * Resolve the agent pricing for one SKU at order time.
 * Returns null when no agent slug is supplied; throws when the slug is
 * present but the agent is missing/disabled so orders never silently
 * fall back to main-store pricing.
 */
export async function resolveAgentPricing(database: D1Database, slug: string | undefined, productSkuId: number, baseUnitPriceMinor: number) {
  if (!slug?.trim()) return null;
  const record = await getAgentBySlug(database, slug);
  if (!record) appError("AGENT_NOT_AVAILABLE");
  const prices = await getAgentSkuPrices(database, record.id);
  const override = prices.get(productSkuId);
  const unitPriceMinor = override !== undefined && override >= baseUnitPriceMinor ? override : baseUnitPriceMinor;
  return { agentId: record.id, slug: record.slug, shopName: record.shopName, unitPriceMinor };
}

export async function applyForAgent(database: D1Database, userId: string, input: { slug?: unknown; shopName?: unknown }) {
  const slug = normalizeAgentSlug(input.slug);
  const shopName = text(input.shopName, "AGENT_SHOP_NAME_INVALID", 60);
  const existing = await getAgentByUserId(database, userId);
  if (existing) appError("AGENT_ALREADY_EXISTS");
  const slugTaken = await getAgentBySlug(database, slug, false);
  if (slugTaken) appError("AGENT_SLUG_TAKEN");
  const now = new Date();
  const [created] = await createDrizzleDb(database).insert(agent)
    .values({ userId, slug, shopName, status: "PENDING", balanceMinor: 0, createdAt: now, updatedAt: now })
    .returning();
  return created;
}

async function requireOwnAgent(database: D1Database, userId: string) {
  const record = await getAgentByUserId(database, userId);
  if (!record) appError("AGENT_NOT_FOUND");
  return record;
}

export async function getAgentDashboard(database: D1Database, userId: string) {
  const db = createDrizzleDb(database);
  const record = await getAgentByUserId(database, userId);
  if (!record) return { agent: null, products: [], orders: [], ledger: [], withdrawals: [] };
  const [products, prices, orders, ledger, withdrawals] = await Promise.all([
    db.select({
      productId: productV2.id, productName: productV2.name, productSlug: productV2.slug,
      skuId: productSku.id, skuName: productSku.name, basePriceMinor: productSku.price,
    }).from(productSku)
      .innerJoin(productV2, eq(productSku.productId, productV2.id))
      .where(and(eq(productV2.status, "ACTIVE"), eq(productSku.status, "ACTIVE")))
      .orderBy(asc(productV2.sort), asc(productV2.id), asc(productSku.sort), asc(productSku.id)),
    getAgentSkuPrices(database, record.id),
    db.select({
      orderNo: order.orderNo, productName: order.productNameSnapshot, skuName: order.productSkuNameSnapshot,
      quantity: order.quantity, amountMinor: order.baseAmount, commissionMinor: order.agentCommissionMinor,
      paymentStatus: order.paymentStatus, status: order.status, createdAt: order.createdAt,
    }).from(order).where(eq(order.agentId, record.id)).orderBy(desc(order.createdAt), desc(order.id)).limit(50),
    db.select().from(agentLedger).where(eq(agentLedger.agentId, record.id)).orderBy(desc(agentLedger.createdAt), desc(agentLedger.id)).limit(50),
    db.select().from(agentWithdrawal).where(eq(agentWithdrawal.agentId, record.id)).orderBy(desc(agentWithdrawal.createdAt), desc(agentWithdrawal.id)).limit(50),
  ]);
  return {
    agent: {
      id: record.id, slug: record.slug, shopName: record.shopName, status: record.status,
      balanceMinor: record.balanceMinor, balance: formatCnyMinor(record.balanceMinor),
      shopPath: `/s/${record.slug}`,
    },
    products: products.map((item) => ({
      ...item,
      basePrice: formatCnyMinor(item.basePriceMinor),
      agentPriceMinor: prices.get(item.skuId) ?? null,
      agentPrice: prices.has(item.skuId) ? formatCnyMinor(prices.get(item.skuId)!) : null,
    })),
    orders: orders.map((item) => ({ ...item, amount: formatCnyMinor(item.amountMinor), commission: formatCnyMinor(item.commissionMinor) })),
    ledger: ledger.map((item) => ({ ...item, amount: formatCnyMinor(Math.abs(item.amountMinor)), balanceAfter: formatCnyMinor(item.balanceAfterMinor) })),
    withdrawals: withdrawals.map((item) => ({ ...item, amount: formatCnyMinor(item.amountMinor) })),
  };
}

export async function setAgentSkuPrice(database: D1Database, userId: string, input: { productSkuId?: unknown; priceMinor?: unknown }) {
  const record = await requireOwnAgent(database, userId);
  const skuId = positiveMinor(input.productSkuId, "AGENT_SKU_INVALID");
  const db = createDrizzleDb(database);
  const [sku] = await db.select({ price: productSku.price }).from(productSku)
    .innerJoin(productV2, eq(productSku.productId, productV2.id))
    .where(and(eq(productSku.id, skuId), eq(productSku.status, "ACTIVE"), eq(productV2.status, "ACTIVE"))).limit(1);
  if (!sku) appError("AGENT_SKU_NOT_AVAILABLE");
  // priceMinor null/0 clears the override back to the main-store price.
  if (input.priceMinor === null || input.priceMinor === 0 || input.priceMinor === "") {
    await db.delete(agentSkuPrice).where(and(eq(agentSkuPrice.agentId, record.id), eq(agentSkuPrice.productSkuId, skuId)));
    return { cleared: true };
  }
  const priceMinor = positiveMinor(input.priceMinor, "AGENT_PRICE_INVALID");
  if (priceMinor < sku.price) appError("AGENT_PRICE_BELOW_BASE");
  const now = new Date();
  await db.insert(agentSkuPrice)
    .values({ agentId: record.id, productSkuId: skuId, priceMinor, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({ target: [agentSkuPrice.agentId, agentSkuPrice.productSkuId], set: { priceMinor, updatedAt: now } });
  return { cleared: false, priceMinor };
}

export async function requestWithdrawal(database: D1Database, userId: string, input: { amountMinor?: unknown; accountInfo?: unknown }) {
  const record = await requireOwnAgent(database, userId);
  if (record.status !== "ACTIVE") appError("AGENT_NOT_ACTIVE");
  const amountMinor = positiveMinor(input.amountMinor, "AGENT_WITHDRAW_AMOUNT_INVALID");
  const accountInfo = text(input.accountInfo, "AGENT_WITHDRAW_ACCOUNT_INVALID", 200);
  const now = Date.now();
  // Deduct the balance atomically; the guard row makes the batch fail when
  // the balance is insufficient.
  try {
    await database.batch([
      database.prepare("UPDATE agent SET balanceMinor = balanceMinor - ?, updatedAt = ? WHERE id = ? AND status = 'ACTIVE' AND balanceMinor >= ?")
        .bind(amountMinor, now, record.id, amountMinor),
      database.prepare("INSERT INTO transactionGuard (id, value) VALUES (1, changes()) ON CONFLICT(id) DO UPDATE SET value = excluded.value"),
      database.prepare("INSERT INTO agentWithdrawal (agentId, amountMinor, accountInfo, status, createdAt, updatedAt) VALUES (?, ?, ?, 'PENDING', ?, ?)")
        .bind(record.id, amountMinor, accountInfo, now, now),
      database.prepare("INSERT INTO agentLedger (agentId, orderId, type, amountMinor, balanceAfterMinor, note, createdAt) SELECT id, NULL, 'WITHDRAW', ?, balanceMinor, '提现申请', ? FROM agent WHERE id = ?")
        .bind(-amountMinor, now, record.id),
    ]);
  } catch {
    appError("AGENT_BALANCE_NOT_ENOUGH");
  }
  return { amountMinor };
}

// ---- Admin ----

export async function listAgentsForAdmin(database: D1Database) {
  const db = createDrizzleDb(database);
  const [agents, withdrawals] = await Promise.all([
    db.select({
      id: agent.id, slug: agent.slug, shopName: agent.shopName, status: agent.status,
      balanceMinor: agent.balanceMinor, createdAt: agent.createdAt,
      userName: user.name, userEmail: user.email,
    }).from(agent).innerJoin(user, eq(agent.userId, user.id))
      .orderBy(desc(agent.createdAt), desc(agent.id)).limit(200),
    db.select({
      id: agentWithdrawal.id, agentId: agentWithdrawal.agentId, amountMinor: agentWithdrawal.amountMinor,
      accountInfo: agentWithdrawal.accountInfo, status: agentWithdrawal.status,
      createdAt: agentWithdrawal.createdAt, processedAt: agentWithdrawal.processedAt,
      agentSlug: agent.slug, shopName: agent.shopName,
    }).from(agentWithdrawal).innerJoin(agent, eq(agentWithdrawal.agentId, agent.id))
      .orderBy(desc(agentWithdrawal.createdAt), desc(agentWithdrawal.id)).limit(200),
  ]);
  return {
    agents: agents.map((item) => ({ ...item, balance: formatCnyMinor(item.balanceMinor), shopPath: `/s/${item.slug}` })),
    withdrawals: withdrawals.map((item) => ({ ...item, amount: formatCnyMinor(item.amountMinor) })),
  };
}

export async function setAgentStatus(database: D1Database, input: { agentId?: unknown; status?: unknown }) {
  const agentId = positiveMinor(input.agentId, "AGENT_ID_INVALID");
  const status = String(input.status ?? "");
  if (status !== "ACTIVE" && status !== "DISABLED" && status !== "PENDING") appError("AGENT_STATUS_INVALID");
  const db = createDrizzleDb(database);
  const [updated] = await db.update(agent).set({ status: status as AgentStatus, updatedAt: new Date() })
    .where(eq(agent.id, agentId)).returning({ id: agent.id, status: agent.status });
  if (!updated) appError("AGENT_NOT_FOUND");
  return updated;
}

export async function processWithdrawal(database: D1Database, input: { withdrawalId?: unknown; action?: unknown }) {
  const withdrawalId = positiveMinor(input.withdrawalId, "AGENT_WITHDRAW_ID_INVALID");
  const action = String(input.action ?? "");
  if (action !== "PAID" && action !== "REJECTED") appError("AGENT_WITHDRAW_ACTION_INVALID");
  const db = createDrizzleDb(database);
  const [record] = await db.select().from(agentWithdrawal).where(eq(agentWithdrawal.id, withdrawalId)).limit(1);
  if (!record) appError("AGENT_WITHDRAW_NOT_FOUND");
  if (record.status !== "PENDING") appError("AGENT_WITHDRAW_ALREADY_PROCESSED");
  const now = Date.now();
  const statements: D1PreparedStatement[] = [
    database.prepare("UPDATE agentWithdrawal SET status = ?, processedAt = ?, updatedAt = ? WHERE id = ? AND status = 'PENDING'")
      .bind(action, now, now, withdrawalId),
    database.prepare("INSERT INTO transactionGuard (id, value) VALUES (1, changes()) ON CONFLICT(id) DO UPDATE SET value = excluded.value"),
  ];
  if (action === "REJECTED") {
    // Refund the deducted balance and record the reversal.
    statements.push(
      database.prepare("UPDATE agent SET balanceMinor = balanceMinor + ?, updatedAt = ? WHERE id = ?")
        .bind(record.amountMinor, now, record.agentId),
      database.prepare("INSERT INTO agentLedger (agentId, orderId, type, amountMinor, balanceAfterMinor, note, createdAt) SELECT id, NULL, 'ADJUST', ?, balanceMinor, '提现驳回退回', ? FROM agent WHERE id = ?")
        .bind(record.amountMinor, now, record.agentId),
    );
  }
  try {
    await database.batch(statements);
  } catch {
    appError("AGENT_WITHDRAW_ALREADY_PROCESSED");
  }
  return { id: withdrawalId, status: action };
}

export async function getAgentShop(database: D1Database, slug: string) {
  const record = await getAgentBySlug(database, slug);
  if (!record) return null;
  const db = createDrizzleDb(database);
  const [products, prices] = await Promise.all([
    db.select({
      productId: productV2.id, productName: productV2.name, productSlug: productV2.slug,
      subtitle: productV2.subtitle, coverImage: productV2.coverImage,
      skuId: productSku.id, skuName: productSku.name, basePriceMinor: productSku.price,
    }).from(productSku)
      .innerJoin(productV2, eq(productSku.productId, productV2.id))
      .where(and(eq(productV2.status, "ACTIVE"), eq(productSku.status, "ACTIVE")))
      .orderBy(asc(productV2.sort), asc(productV2.id), asc(productSku.sort), asc(productSku.id)),
    getAgentSkuPrices(database, record.id),
  ]);
  const byProduct = new Map<number, {
    productId: number; productName: string; productSlug: string; subtitle: string | null; coverImage: string | null;
    skus: Array<{ skuId: number; skuName: string; priceMinor: number; price: string }>;
  }>();
  for (const item of products) {
    const priceMinor = Math.max(item.basePriceMinor, prices.get(item.skuId) ?? item.basePriceMinor);
    const entry = byProduct.get(item.productId) ?? {
      productId: item.productId, productName: item.productName, productSlug: item.productSlug,
      subtitle: item.subtitle, coverImage: item.coverImage, skus: [],
    };
    entry.skus.push({ skuId: item.skuId, skuName: item.skuName, priceMinor, price: formatCnyMinor(priceMinor) });
    byProduct.set(item.productId, entry);
  }
  return {
    agent: { slug: record.slug, shopName: record.shopName },
    products: [...byProduct.values()].map((item) => ({
      ...item,
      price: item.skus.length ? formatCnyMinor(Math.min(...item.skus.map((sku) => sku.priceMinor))) : formatCnyMinor(0),
      href: `/product/${item.productSlug}?agent=${encodeURIComponent(record.slug)}`,
    })),
  };
}

