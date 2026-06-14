<template>
  <div class="profile-page">
    <el-header style="display:flex;align-items:center;justify-content:space-between">
      <h2>个人中心</h2>
      <el-button @click="$router.push('/')" :icon="ArrowLeft">返回对话</el-button>
    </el-header>

    <el-main>
      <!-- Plan cards -->
      <h3>我的套餐</h3>
      <el-row :gutter="16" style="margin-bottom: 24px">
        <el-col v-for="p in plans" :key="p.id" :span="8">
          <el-card :class="{ expired: p.isExpired || p.isEmpty }">
            <template #header>{{ p.planName }}</template>
            <p>剩余 Token: <strong>{{ p.tokensRemaining.toLocaleString() }}</strong></p>
            <p>总量: {{ p.tokensIncluded.toLocaleString() }}</p>
            <p>有效期至: {{ new Date(p.expiresAt).toLocaleDateString() }}</p>
            <el-tag v-if="p.isExpired" type="danger" size="small">已过期</el-tag>
            <el-tag v-else-if="p.isEmpty" type="warning" size="small">已用完</el-tag>
            <el-tag v-else type="success" size="small">使用中</el-tag>
          </el-card>
        </el-col>
        <el-empty v-if="plans.length === 0" description="暂无套餐" />
      </el-row>

      <!-- Transaction history -->
      <h3 style="margin-bottom: 12px">消费记录（近 30 天）</h3>
      <el-table :data="transactions" stripe>
        <el-table-column prop="type" label="类型" width="100">
          <template #default="{ row }">
            <el-tag :type="row.type === 'recharge' ? 'success' : 'info'" size="small">
              {{ row.type === 'recharge' ? '充值' : row.type === 'consume' ? '消费' : '过期' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="amount" label="数量" width="120">
          <template #default="{ row }">{{ row.amount > 0 ? '+' : '' }}{{ row.amount.toLocaleString() }}</template>
        </el-table-column>
        <el-table-column prop="note" label="备注" />
        <el-table-column prop="createdAt" label="时间" width="180">
          <template #default="{ row }">{{ new Date(row.createdAt).toLocaleString() }}</template>
        </el-table-column>
      </el-table>
    </el-main>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { ArrowLeft } from '@element-plus/icons-vue';
import { plansApi } from '../api/index.js';

const plans = ref([]);
const transactions = ref([]);

onMounted(async () => {
  const [plansRes, txRes] = await Promise.all([
    plansApi.getUserPlans(),
    plansApi.getTransactions(),
  ]);
  plans.value = plansRes.data;
  transactions.value = txRes.data;
});
</script>

<style scoped>
.profile-page {
  min-height: 100vh;
  background: #f5f7fa;
}

.expired {
  opacity: 0.6;
}
</style>
