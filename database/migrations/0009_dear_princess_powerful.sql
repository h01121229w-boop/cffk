CREATE TABLE `agent` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`userId` text NOT NULL,
	`slug` text NOT NULL,
	`shopName` text NOT NULL,
	`status` text DEFAULT 'PENDING' NOT NULL,
	`balanceMinor` integer DEFAULT 0 NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `agent_userId_unique` ON `agent` (`userId`);--> statement-breakpoint
CREATE UNIQUE INDEX `agent_slug_unique` ON `agent` (`slug`);--> statement-breakpoint
CREATE INDEX `agent_status_createdAt_idx` ON `agent` (`status`,`createdAt`);--> statement-breakpoint
CREATE TABLE `agentLedger` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`agentId` integer NOT NULL,
	`orderId` integer,
	`type` text NOT NULL,
	`amountMinor` integer NOT NULL,
	`balanceAfterMinor` integer NOT NULL,
	`note` text,
	`createdAt` integer NOT NULL,
	FOREIGN KEY (`agentId`) REFERENCES `agent`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`orderId`) REFERENCES `order`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `agentLedger_orderId_unique` ON `agentLedger` (`orderId`);--> statement-breakpoint
CREATE INDEX `agentLedger_agentId_createdAt_idx` ON `agentLedger` (`agentId`,`createdAt`);--> statement-breakpoint
CREATE TABLE `agentSkuPrice` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`agentId` integer NOT NULL,
	`productSkuId` integer NOT NULL,
	`priceMinor` integer NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	FOREIGN KEY (`agentId`) REFERENCES `agent`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`productSkuId`) REFERENCES `productSku`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `agentSkuPrice_agent_sku_unique` ON `agentSkuPrice` (`agentId`,`productSkuId`);--> statement-breakpoint
CREATE INDEX `agentSkuPrice_agentId_idx` ON `agentSkuPrice` (`agentId`);--> statement-breakpoint
CREATE TABLE `agentWithdrawal` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`agentId` integer NOT NULL,
	`amountMinor` integer NOT NULL,
	`accountInfo` text NOT NULL,
	`status` text DEFAULT 'PENDING' NOT NULL,
	`processedAt` integer,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	FOREIGN KEY (`agentId`) REFERENCES `agent`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `agentWithdrawal_agentId_createdAt_idx` ON `agentWithdrawal` (`agentId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `agentWithdrawal_status_createdAt_idx` ON `agentWithdrawal` (`status`,`createdAt`);--> statement-breakpoint
ALTER TABLE `order` ADD `agentId` integer;--> statement-breakpoint
ALTER TABLE `order` ADD `agentSlugSnapshot` text;--> statement-breakpoint
ALTER TABLE `order` ADD `agentBaseUnitPrice` integer;--> statement-breakpoint
ALTER TABLE `order` ADD `agentUnitPrice` integer;--> statement-breakpoint
ALTER TABLE `order` ADD `agentCommissionMinor` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `order_agentId_createdAt_idx` ON `order` (`agentId`,`createdAt`);