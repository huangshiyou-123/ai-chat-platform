import { defineStore } from 'pinia';
import { ref } from 'vue';
import { chatApi } from '../api/index.js';

export const useChatStore = defineStore('chat', () => {
  const conversations = ref([]);
  const currentConversationId = ref(null);
  const messages = ref([]);
  const isStreaming = ref(false);
  const selectedModel = ref('deepseek-chat');

  async function loadConversations() {
    const { data } = await chatApi.getConversations();
    conversations.value = data;
  }

  async function createConversation(title, model) {
    const { data } = await chatApi.createConversation({ title, model: model || selectedModel.value });
    conversations.value.unshift(data);
    return data;
  }

  async function loadMessages(conversationId) {
    const { data } = await chatApi.getMessages(conversationId);
    messages.value = data;
  }

  async function sendMessage(content) {
    if (!currentConversationId.value) {
      const conv = await createConversation('新对话', selectedModel.value);
      currentConversationId.value = conv.id;
    }

    // Add user message to UI immediately
    messages.value.push({
      id: Date.now(),
      role: 'user',
      content,
      createdAt: new Date().toISOString(),
    });

    // Add placeholder AI message
    const aiMsgId = Date.now() + 1;
    messages.value.push({
      id: aiMsgId,
      role: 'assistant',
      content: '',
      createdAt: new Date().toISOString(),
    });

    isStreaming.value = true;

    const token = localStorage.getItem('token');
    const response = await chatApi.sendMessage(currentConversationId.value, content, token);

    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.error || '发送失败');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const data = line.slice(6).trim();
        if (data === '[DONE]') break;

        try {
          const parsed = JSON.parse(data);
          if (parsed.error) {
            throw new Error(parsed.error);
          }
          if (parsed.content) {
            const aiMsg = messages.value.find(m => m.id === aiMsgId);
            if (aiMsg) aiMsg.content += parsed.content;
          }
        } catch (e) {
          if (e.message) throw e;
        }
      }
    }

    isStreaming.value = false;
    // Reload to get real message IDs from backend
    await loadMessages(currentConversationId.value);
  }

  async function deleteConversation(id) {
    await chatApi.deleteConversation(id);
    conversations.value = conversations.value.filter(c => c.id !== id);
    if (currentConversationId.value === id) {
      currentConversationId.value = null;
      messages.value = [];
    }
  }

  function switchConversation(id) {
    currentConversationId.value = id;
    loadMessages(id);
  }

  return {
    conversations, currentConversationId, messages, isStreaming, selectedModel,
    loadConversations, createConversation, loadMessages, sendMessage,
    deleteConversation, switchConversation,
  };
});
