<template>
  <div class="sidebar">
    <div class="sidebar-header">
      <el-button type="primary" @click="$emit('newChat')" :icon="Plus" class="new-chat-btn">
        新对话
      </el-button>
    </div>

    <div class="conversation-list">
      <div
        v-for="conv in conversations"
        :key="conv.id"
        :class="['conv-item', { active: conv.id === activeId }]"
        @click="$emit('select', conv.id)"
      >
        <span class="conv-title">{{ conv.title }}</span>
        <el-popconfirm
          title="确定删除此对话？"
          @confirm.stop="$emit('delete', conv.id)"
        >
          <template #reference>
            <el-button :icon="Delete" circle size="small" text @click.stop />
          </template>
        </el-popconfirm>
      </div>

      <el-empty v-if="conversations.length === 0" description="暂无对话" :image-size="60" />
    </div>

    <div class="sidebar-footer">
      <div class="token-info">
        <span>剩余 Token: {{ balance?.toLocaleString() || '--' }}</span>
      </div>
      <el-button text @click="$router.push('/profile')">个人中心</el-button>
      <el-button v-if="isAdmin" text type="warning" @click="$router.push('/admin')">
        管理后台
      </el-button>
    </div>
  </div>
</template>

<script setup>
import { Plus, Delete } from '@element-plus/icons-vue';

defineProps({
  conversations: Array,
  activeId: Number,
  balance: Number,
  isAdmin: Boolean,
});

defineEmits(['newChat', 'select', 'delete']);
</script>

<style scoped>
.sidebar {
  width: 280px;
  height: 100%;
  background: #f5f7fa;
  display: flex;
  flex-direction: column;
  border-right: 1px solid #e4e7ed;
}

.sidebar-header {
  padding: 16px;
}

.new-chat-btn {
  width: 100%;
}

.conversation-list {
  flex: 1;
  overflow-y: auto;
  padding: 0 8px;
}

.conv-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-radius: 8px;
  cursor: pointer;
  margin-bottom: 4px;
  transition: background 0.2s;
}

.conv-item:hover, .conv-item.active {
  background: #e8eaed;
}

.conv-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
  font-size: 14px;
}

.sidebar-footer {
  padding: 12px 16px;
  border-top: 1px solid #e4e7ed;
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.token-info {
  width: 100%;
  font-size: 13px;
  color: #606266;
  margin-bottom: 4px;
}
</style>
