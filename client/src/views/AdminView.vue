<template>
  <div class="admin-page">
    <el-header style="display:flex;align-items:center;justify-content:space-between">
      <h2>管理后台</h2>
      <el-button @click="$router.push('/')" :icon="ArrowLeft">返回对话</el-button>
    </el-header>

    <el-main>
      <!-- Stats cards -->
      <el-row :gutter="16" style="margin-bottom: 24px">
        <el-col :span="6">
          <el-statistic-card title="总用户" :value="stats.totalUsers" />
        </el-col>
        <el-col :span="6">
          <el-statistic-card title="今日活跃" :value="stats.todayActiveUsers" />
        </el-col>
        <el-col :span="6">
          <el-statistic-card title="今日消耗 Token" :value="stats.todayTokensConsumed?.toLocaleString()" />
        </el-col>
        <el-col :span="6">
          <el-statistic-card title="今日收入 (分)" :value="stats.todayRevenue?.toLocaleString()" />
        </el-col>
      </el-row>

      <!-- Recharge dialog -->
      <el-dialog v-model="rechargeVisible" title="手动充值" width="400px">
        <el-form :model="rechargeForm" label-width="100px">
          <el-form-item label="手机号">
            <el-input v-model="rechargeForm.phone" disabled />
          </el-form-item>
          <el-form-item label="金额 (分)">
            <el-input-number v-model="rechargeForm.amount" :min="1" />
          </el-form-item>
          <el-form-item label="Token 数量">
            <el-input-number v-model="rechargeForm.tokens" :min="1" :step="10000" />
          </el-form-item>
        </el-form>
        <template #footer>
          <el-button @click="rechargeVisible = false">取消</el-button>
          <el-button type="primary" @click="doRecharge" :loading="recharging">确认充值</el-button>
        </template>
      </el-dialog>

      <!-- User table -->
      <h3 style="margin-bottom: 12px">用户管理</h3>
      <div style="margin-bottom: 12px">
        <el-input
          v-model="search"
          placeholder="搜索手机号"
          style="width: 240px"
          clearable
          @change="loadUsers"
        />
      </div>
      <el-table :data="users" stripe v-loading="loadingUsers">
        <el-table-column prop="phone" label="手机号" width="140" />
        <el-table-column prop="nickname" label="昵称" width="120" />
        <el-table-column prop="role" label="角色" width="80">
          <template #default="{ row }">
            <el-tag :type="row.role === 'admin' ? 'danger' : ''" size="small">{{ row.role }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="balance" label="剩余 Token" width="140">
          <template #default="{ row }">{{ row.balance?.toLocaleString() || 0 }}</template>
        </el-table-column>
        <el-table-column label="操作" width="100">
          <template #default="{ row }">
            <el-button size="small" type="primary" @click="openRecharge(row)">充值</el-button>
          </template>
        </el-table-column>
      </el-table>

      <el-pagination
        v-model:current-page="page"
        :total="total"
        :page-size="20"
        layout="prev, pager, next"
        @current-change="loadUsers"
        style="margin-top: 16px; justify-content: center"
      />
    </el-main>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue';
import { ArrowLeft } from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';
import { adminApi } from '../api/index.js';

// Stats
const stats = ref({});
async function loadStats() {
  const { data } = await adminApi.getStatistics();
  stats.value = data;
}

// Users
const users = ref([]);
const search = ref('');
const page = ref(1);
const total = ref(0);
const loadingUsers = ref(false);
async function loadUsers() {
  loadingUsers.value = true;
  const { data } = await adminApi.getUsers({ search: search.value, page: page.value, limit: 20 });
  users.value = data.users;
  total.value = data.total;
  loadingUsers.value = false;
}

// Recharge
const rechargeVisible = ref(false);
const recharging = ref(false);
const rechargeForm = reactive({ phone: '', amount: 999, tokens: 100000 });

function openRecharge(user) {
  rechargeForm.phone = user.phone;
  rechargeForm.amount = 999;
  rechargeForm.tokens = 100000;
  rechargeVisible.value = true;
}

async function doRecharge() {
  recharging.value = true;
  try {
    await adminApi.recharge(rechargeForm);
    ElMessage.success('充值成功');
    rechargeVisible.value = false;
    loadUsers();
    loadStats();
  } catch (err) {
    ElMessage.error(err.response?.data?.error || '充值失败');
  } finally {
    recharging.value = false;
  }
}

onMounted(() => {
  loadStats();
  loadUsers();
});
</script>

<style scoped>
.admin-page {
  min-height: 100vh;
  background: #f5f7fa;
}
</style>
