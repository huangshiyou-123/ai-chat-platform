<template>
  <div class="message-input-container">
    <div class="model-selector">
      <el-select v-model="selectedModel" size="small" style="width: 180px">
        <el-option label="DeepSeek 对话" value="deepseek-chat" />
        <el-option label="DeepSeek 推理" value="deepseek-reasoner" />
      </el-select>
    </div>
    <div class="input-row">
      <el-input
        v-model="inputText"
        type="textarea"
        :rows="3"
        placeholder="输入消息，Enter 发送，Shift+Enter 换行"
        @keydown.enter.exact.prevent="handleSend"
        :disabled="disabled"
        resize="none"
      />
      <el-button
        type="primary"
        :icon="Promotion"
        @click="handleSend"
        :loading="disabled"
        :disabled="!inputText.trim()"
        class="send-btn"
      >
        发送
      </el-button>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue';
import { Promotion } from '@element-plus/icons-vue';
import { useChatStore } from '../stores/chat.js';

const chatStore = useChatStore();
const inputText = ref('');

const selectedModel = computed({
  get: () => chatStore.selectedModel,
  set: (v) => chatStore.selectedModel = v,
});

const disabled = computed(() => chatStore.isStreaming);

const emit = defineEmits(['send']);

function handleSend() {
  const text = inputText.value.trim();
  if (!text || disabled.value) return;
  emit('send', text);
  inputText.value = '';
}
</script>

<style scoped>
.message-input-container {
  border-top: 1px solid #e4e7ed;
  padding: 12px 20px 16px;
  background: #fff;
}

.model-selector {
  margin-bottom: 8px;
}

.input-row {
  display: flex;
  gap: 12px;
  align-items: flex-end;
}

.send-btn {
  height: 62px;
  width: 80px;
}
</style>
