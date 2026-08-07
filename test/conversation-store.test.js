const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { ConversationStore } = require('../conversation-store');

function createStore() {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'data-viewer-conversations-'));
    return {
        directory,
        store: new ConversationStore(path.join(directory, 'conversations.json'))
    };
}

test('conversation store creates and reloads conversations from disk', () => {
    const { directory, store } = createStore();
    try {
        store.upsert({ id: 'chat-1', title: '分析 JSON', messages: [{ role: 'user', content: '你好' }] });
        const reloaded = new ConversationStore(store.filePath);
        assert.equal(reloaded.list().length, 1);
        assert.equal(reloaded.list()[0].title, '分析 JSON');
    } finally {
        fs.rmSync(directory, { recursive: true, force: true });
    }
});

test('conversation store updates one conversation without duplicating it', () => {
    const { directory, store } = createStore();
    try {
        store.upsert({ id: 'chat-1', title: '旧标题', messages: [] });
        store.upsert({ id: 'chat-1', title: '新标题', messages: [{ role: 'assistant', content: '回答' }] });
        assert.equal(store.list().length, 1);
        assert.equal(store.list()[0].title, '新标题');
    } finally {
        fs.rmSync(directory, { recursive: true, force: true });
    }
});

test('conversation store deletes only the requested conversation', () => {
    const { directory, store } = createStore();
    try {
        store.upsert({ id: 'chat-1', title: '一', messages: [] });
        store.upsert({ id: 'chat-2', title: '二', messages: [] });
        assert.equal(store.delete('chat-1'), true);
        assert.deepEqual(store.list().map((item) => item.id), ['chat-2']);
    } finally {
        fs.rmSync(directory, { recursive: true, force: true });
    }
});
