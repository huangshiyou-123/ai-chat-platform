<template>
  <div :class="['message-bubble', role]">
    <div class="message-avatar">
      <el-avatar :size="32" v-if="role === 'user'" :icon="UserFilled" />
      <el-avatar :size="32" v-else style="background: #409eff">
        AI
      </el-avatar>
    </div>
    <div class="message-body">
      <div class="message-content" v-html="renderedContent" />
      <div v-if="role === 'assistant' && content === ''" class="typing-indicator">
        <span></span><span></span><span></span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { UserFilled } from '@element-plus/icons-vue';
import { marked } from 'marked';

const props = defineProps({
  role: String,
  content: String,
});

const renderedContent = computed(() => {
  if (!props.content) return '';
  return marked.parse(props.content);
});
</script>

<style scoped>
.message-bubble {
  display: flex;
  gap: 12px;
  padding: 16px 20px;
  max-width: 800px;
  margin: 0 auto;
}

.message-bubble.user {
  flex-direction: row-reverse;
}

.message-body {
  flex: 1;
  min-width: 0;
}

.message-content {
  line-height: 1.7;
  font-size: 15px;
}

.typing-indicator {
  display: flex;
  gap: 4px;
  padding: 8px 0;
}

.typing-indicator span {
  width: 8px;
  height: 8px;
  background: #409eff;
  border-radius: 50%;
  animation: bounce 1.4s infinite ease-in-out both;
}

.typing-indicator span:nth-child(1) { animation-delay: -0.32s; }
.typing-indicator span:nth-child(2) { animation-delay: -0.16s; }

@keyframes bounce {
  0%, 80%, 100% { transform: scale(0); }
  40% { transform: scale(1); }
}
</style>
