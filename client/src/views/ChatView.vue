<template>
  <div class="chat-layout">
    <ChatSidebar
      :conversations="chatStore.conversations"
      :activeId="chatStore.currentConversationId"
      :balance="balance"
      :isAdmin="authStore.isAdmin"
      @newChat="handleNewChat"
      @select="chatStore.switchConversation"
      @delete="chatStore.deleteConversation"
    />
    <ChatWindow
      :messages="chatStore.messages"
      :isStreaming="chatStore.isStreaming"
      @send="handleSend"
    />
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import ChatSidebar from '../components/ChatSidebar.vue';
import ChatWindow from '../components/ChatWindow.vue';
import { useAuthStore } from '../stores/auth.js';
import { useChatStore } from '../stores/chat.js';
import { plansApi } from '../api/index.js';

const authStore = useAuthStore();
const chatStore = useChatStore();
const router = useRouter();
const balance = ref(0);

async function loadBalance() {
  try {
    const { data } = await plansApi.getUserPlans();
    balance.value = data
      .filter(p => !p.isExpired)
      .reduce((sum, p) => sum + p.tokensRemaining, 0);
  } catch { /* ignore */ }
}

async function handleNewChat() {
  const conv = await chatStore.createConversation('新对话');
  chatStore.switchConversation(conv.id);
}

async function handleSend(text) {
  try {
    await chatStore.sendMessage(text);
    await loadBalance();
  } catch (err) {
    ElMessage.error(err.message || '发送失败');
  }
}

onMounted(async () => {
  await chatStore.loadConversations();
  await loadBalance();
});
</script>

<style scoped>
.chat-layout {
  display: flex;
  height: 100vh;
}
</style>
