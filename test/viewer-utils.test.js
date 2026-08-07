const test = require('node:test');
const assert = require('node:assert/strict');

const {
    adjustFontSize,
    renderMarkdown,
    isJsonlFilename,
    parseApiResponse,
    parseDeepSeekSseLine,
    buildJsonSystemPrompt,
    buildJsonContextMessage,
    shouldAttachJsonContext,
    normalizeReasoningEffort,
    normalizeDeepSeekModel,
    getThinkingConfig
} = require('../public/viewer-utils');

test('floating window font size changes in bounded steps', () => {
    assert.equal(adjustFontSize(15, 1), 16);
    assert.equal(adjustFontSize(24, 1), 24);
    assert.equal(adjustFontSize(12, -1), 12);
});

test('markdown rendering supports common formatting and escapes raw HTML', () => {
    const html = renderMarkdown('# 标题\n\n**重点** <script>alert(1)</script>');

    assert.match(html, /<h1>标题<\/h1>/);
    assert.match(html, /<strong>重点<\/strong>/);
    assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.doesNotMatch(html, /<script>/);
});

test('markdown rendering supports tables used in AI answers', () => {
    const html = renderMarkdown('| 字段 | 含义 |\n| --- | --- |\n| score | 分数 |');
    assert.match(html, /<table>/);
    assert.match(html, /<th>字段<\/th>/);
    assert.match(html, /<td>score<\/td>/);
});

test('markdown rendering keeps multiline display math in one HTML container', () => {
    const html = renderMarkdown('计算如下：\n\\[\n\\frac{1}{5}\n\\]\n后续内容');

    assert.match(html, /<div class="math-block">\\\[\n\\frac\{1\}\{5\}\n\\\]<\/div>/);
    assert.doesNotMatch(html, /<p>\\\[<\/p>/);
});

test('markdown rendering converts horizontal rules', () => {
    assert.equal(renderMarkdown('上文\n\n---\n\n下文'), '<p>上文</p>\n<hr>\n<p>下文</p>');
});

test('local file selection accepts only jsonl filenames', () => {
    assert.equal(isJsonlFilename('sample.jsonl'), true);
    assert.equal(isJsonlFilename('SAMPLE.JSONL'), true);
    assert.equal(isJsonlFilename('sample.json'), false);
    assert.equal(isJsonlFilename('../sample.jsonl.exe'), false);
});

test('HTML API responses explain that the local service must be restarted', async () => {
    const response = new Response('<!DOCTYPE html><p>Cannot POST /api/open-jsonl</p>', {
        status: 404,
        headers: { 'Content-Type': 'text/html' }
    });

    await assert.rejects(
        () => parseApiResponse(response),
        /后端服务不支持此功能.*重启/
    );
});

test('DeepSeek stream separates thinking from final content', () => {
    const reasoning = parseDeepSeekSseLine('data: {"choices":[{"delta":{"reasoning_content":"thinking"}}]}');
    const content = parseDeepSeekSseLine('data: {"choices":[{"delta":{"content":"answer"}}]}');
    assert.deepEqual(reasoning, { type: 'reasoning', text: 'thinking' });
    assert.deepEqual(content, { type: 'content', text: 'answer' });
    assert.deepEqual(parseDeepSeekSseLine('data: [DONE]'), { type: 'done' });
});

test('AI system prompt describes the task but never embeds concrete JSON', () => {
    const prompt = buildJsonSystemPrompt();
    assert.match(prompt, /正在查看一条 JSON/);
    assert.doesNotMatch(prompt, /fractions/);
});

test('JSON is formatted as a separate conversation context message', () => {
    const message = buildJsonContextMessage({ lesson: 'fractions' });
    assert.match(message, /当前正在查看的 JSON/);
    assert.match(message, /"lesson": "fractions"/);
});

test('the same JSON context is attached only once per conversation', () => {
    const attached = new Set(['file.jsonl:1']);
    assert.equal(shouldAttachJsonContext(true, attached, 'file.jsonl:1'), false);
    assert.equal(shouldAttachJsonContext(true, attached, 'file.jsonl:2'), true);
    assert.equal(shouldAttachJsonContext(false, attached, 'file.jsonl:2'), false);
});

test('reasoning effort accepts supported values and falls back safely', () => {
    assert.equal(normalizeReasoningEffort('low'), 'low');
    assert.equal(normalizeReasoningEffort('max'), 'max');
    assert.equal(normalizeReasoningEffort('invalid'), 'high');
});

test('thinking slider maps off low high and max to API settings', () => {
    assert.deepEqual(getThinkingConfig('off'), { enabled: false, effort: null });
    assert.deepEqual(getThinkingConfig('low'), { enabled: true, effort: 'low' });
    assert.deepEqual(getThinkingConfig('high'), { enabled: true, effort: 'high' });
    assert.deepEqual(getThinkingConfig('max'), { enabled: true, effort: 'max' });
});

test('model selection permits only the two supported DeepSeek models', () => {
    assert.equal(normalizeDeepSeekModel('deepseek-v4-pro'), 'deepseek-v4-pro');
    assert.equal(normalizeDeepSeekModel('deepseek-v4-flash'), 'deepseek-v4-flash');
    assert.equal(normalizeDeepSeekModel('other'), 'deepseek-v4-flash');
});
