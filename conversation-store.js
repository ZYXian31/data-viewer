const fs = require('fs');
const path = require('path');

class ConversationStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.conversations = this.read();
  }

  read() {
    try {
      if (!fs.existsSync(this.filePath)) return [];
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      throw new Error(`Failed to read conversation history: ${error.message}`);
    }
  }

  list() {
    return [...this.conversations].sort((a, b) =>
      String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
    );
  }

  upsert(conversation) {
    if (!conversation || typeof conversation.id !== 'string' || !conversation.id) {
      throw new Error('Conversation id is required');
    }
    const now = new Date().toISOString();
    const index = this.conversations.findIndex((item) => item.id === conversation.id);
    const previous = index === -1 ? null : this.conversations[index];
    const saved = {
      id: conversation.id,
      title: typeof conversation.title === 'string' ? conversation.title : '新对话',
      createdAt: conversation.createdAt || previous?.createdAt || now,
      updatedAt: conversation.updatedAt || now,
      messages: Array.isArray(conversation.messages) ? conversation.messages : [],
      attachedContextKeys: Array.isArray(conversation.attachedContextKeys) ? conversation.attachedContextKeys : []
    };
    if (index === -1) this.conversations.push(saved);
    else this.conversations[index] = saved;
    this.write();
    return saved;
  }

  delete(id) {
    const before = this.conversations.length;
    this.conversations = this.conversations.filter((item) => item.id !== id);
    if (this.conversations.length === before) return false;
    this.write();
    return true;
  }

  write() {
    const directory = path.dirname(this.filePath);
    fs.mkdirSync(directory, { recursive: true });
    const temporaryPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(temporaryPath, JSON.stringify(this.list(), null, 2), 'utf8');
    fs.renameSync(temporaryPath, this.filePath);
  }
}

module.exports = { ConversationStore };
