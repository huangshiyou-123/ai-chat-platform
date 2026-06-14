<template>
  <div class="chat-window">
    <div class="messages-area" ref="messagesEl">
      <div v-if="messages.length === 0 && !isStreaming" class="empty-state">
        <h2>AI 对话助手</h2>
        <p>选择或创建一个对话开始聊天</p>
      </div>

      <MessageBubble
        v-for="msg in messages"
        :key="msg.id"
        :role="msg.role"
        :content="msg.content"
      />
    </div>

    <MessageInput @send="$emit('send', $event)" />
  </div>
</template>

<script setup>
import { ref, watch, nextTick } from 'vue';
import MessageBubble from './MessageBubble.vue';
import MessageInput from './MessageInput.vue';

const props = defineProps({
  messages: Array,
  isStreaming: Boolean,
});

defineEmits(['send']);

const messagesEl = ref(null);

// Auto-scroll when new messages arrive
watch(
  () => [props.messages.length, props.messages.at(-1)?.content],
  () => {
    nextTick(() => {
      if (messagesEl.value) {
        messagesEl.value.scrollTop = messagesEl.value.scrollHeight;
      }
    });
  },
  { deep: true }
);
</script>

<style scoped>
.chat-window {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  background: #fff;
}

.messages-area {
  flex: 1;
  overflow-y: auto;
  padding: 20px 0;
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  color: #909399;
}

.empty-state h2 {
  font-size: 24px;
  color: #303133;
  margin-bottom: 8px;
}
</style>
