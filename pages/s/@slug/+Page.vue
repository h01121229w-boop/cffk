<template>
  <main class="min-h-screen bg-muted/30">
    <header class="border-b bg-background">
      <div class="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-4 px-5">
        <a :href="`/s/${data.agent.slug}`" class="font-semibold">{{ data.agent.shopName }}</a>
        <a href="/agent" class="text-sm text-muted-foreground underline underline-offset-4">代理中心</a>
      </div>
    </header>
    <section class="mx-auto w-full max-w-6xl px-5 py-10">
      <h1 class="text-xl font-semibold">{{ data.agent.shopName }}</h1>
      <p class="mt-1 text-sm text-muted-foreground">欢迎光临，付款后自动发货。</p>
      <div v-if="data.products.length" class="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card v-for="product in data.products" :key="product.productId">
          <CardHeader>
            <CardTitle class="text-base">{{ product.productName }}</CardTitle>
            <CardDescription v-if="product.subtitle">{{ product.subtitle }}</CardDescription>
          </CardHeader>
          <CardContent>
            <p class="text-2xl font-semibold text-orange-600">{{ product.price }}</p>
            <p v-if="product.skus.length > 1" class="mt-1 text-xs text-muted-foreground">{{ product.skus.length }} 个规格可选</p>
          </CardContent>
          <CardFooter>
            <Button as-child class="w-full"><a :href="product.href">立即购买</a></Button>
          </CardFooter>
        </Card>
      </div>
      <p v-else class="py-16 text-center text-sm text-muted-foreground">暂无可购买商品，商品上架后会显示在这里。</p>
    </section>
  </main>
</template>

<script setup lang="ts">
import { useData } from "vike-vue/useData";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import type { Data } from "./+data.server";

const data = useData<Data>();
</script>
