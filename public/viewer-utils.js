(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    root.ViewerUtils = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    function adjustFontSize(current, direction) {
        return Math.min(24, Math.max(12, current + direction));
    }

    function escapeHtml(value) {
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function renderInlineMarkdown(value) {
        return value
            .replace(/`([^`]+)`/g, '<code>$1</code>')
            .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
            .replace(/__([^_]+)__/g, '<strong>$1</strong>')
            .replace(/\*([^*]+)\*/g, '<em>$1</em>')
            .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    }

    function renderMarkdown(markdown) {
        const lines = escapeHtml(markdown).split(/\r?\n/);
        const output = [];
        let listType = null;
        let inCodeBlock = false;
        let skipThrough = -1;

        const closeList = () => {
            if (listType) output.push(`</${listType}>`);
            listType = null;
        };

        const tableCells = (line) => line.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map((cell) => cell.trim());

        lines.forEach((line, index) => {
            if (index <= skipThrough) return;
            if (/^```/.test(line)) {
                closeList();
                output.push(inCodeBlock ? '</code></pre>' : '<pre><code>');
                inCodeBlock = !inCodeBlock;
                return;
            }
            if (inCodeBlock) {
                output.push(`${line}\n`);
                return;
            }

            const trimmedLine = line.trim();
            const mathClose = trimmedLine === '\\[' ? '\\]' : (trimmedLine === '$$' ? '$$' : null);
            if (mathClose) {
                const closeIndex = lines.findIndex((candidate, candidateIndex) => (
                    candidateIndex > index && candidate.trim() === mathClose
                ));
                if (closeIndex > index) {
                    closeList();
                    output.push(`<div class="math-block">${lines.slice(index, closeIndex + 1).join('\n')}</div>`);
                    skipThrough = closeIndex;
                    return;
                }
            }

            if (/^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/.test(line)) {
                closeList();
                output.push('<hr>');
                return;
            }

            if (line.includes('|') && lines[index + 1] && /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(lines[index + 1])) {
                closeList();
                const headers = tableCells(line);
                const rows = [];
                let rowIndex = index + 2;
                while (rowIndex < lines.length && lines[rowIndex].includes('|') && lines[rowIndex].trim()) {
                    rows.push(tableCells(lines[rowIndex]));
                    rowIndex++;
                }
                output.push('<table><thead><tr>');
                headers.forEach((cell) => output.push(`<th>${renderInlineMarkdown(cell)}</th>`));
                output.push('</tr></thead><tbody>');
                rows.forEach((row) => {
                    output.push('<tr>');
                    headers.forEach((_, cellIndex) => output.push(`<td>${renderInlineMarkdown(row[cellIndex] || '')}</td>`));
                    output.push('</tr>');
                });
                output.push('</tbody></table>');
                skipThrough = rowIndex - 1;
                return;
            }

            const heading = line.match(/^(#{1,6})\s+(.+)$/);
            const unordered = line.match(/^\s*[-*+]\s+(.+)$/);
            const ordered = line.match(/^\s*\d+\.\s+(.+)$/);
            if (heading) {
                closeList();
                const level = heading[1].length;
                output.push(`<h${level}>${renderInlineMarkdown(heading[2])}</h${level}>`);
            } else if (unordered || ordered) {
                const nextListType = unordered ? 'ul' : 'ol';
                if (listType !== nextListType) {
                    closeList();
                    listType = nextListType;
                    output.push(`<${listType}>`);
                }
                output.push(`<li>${renderInlineMarkdown((unordered || ordered)[1])}</li>`);
            } else if (/^&gt;\s?/.test(line)) {
                closeList();
                output.push(`<blockquote>${renderInlineMarkdown(line.replace(/^&gt;\s?/, ''))}</blockquote>`);
            } else if (!line.trim()) {
                closeList();
            } else {
                closeList();
                output.push(`<p>${renderInlineMarkdown(line)}</p>`);
            }
        });
        closeList();
        if (inCodeBlock) output.push('</code></pre>');
        return output.join('\n');
    }

    function isJsonlFilename(filename) {
        return typeof filename === 'string' && /^[^/\\]+\.jsonl$/i.test(filename);
    }

    async function parseApiResponse(response) {
        const contentType = response.headers.get('content-type') || '';
        if (!contentType.toLowerCase().includes('application/json')) {
            await response.text();
            throw new Error('当前后端服务不支持此功能，请重启 data-viewer 服务后再试');
        }
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || `请求失败 (${response.status})`);
        return result;
    }

    function parseDeepSeekSseLine(line) {
        if (!line.startsWith('data:')) return null;
        const data = line.slice(5).trim();
        if (data === '[DONE]') return { type: 'done' };
        if (!data) return null;
        const chunk = JSON.parse(data);
        const delta = chunk.choices && chunk.choices[0] && chunk.choices[0].delta;
        if (!delta) return null;
        if (delta.reasoning_content) return { type: 'reasoning', text: delta.reasoning_content };
        if (delta.content) return { type: 'content', text: delta.content };
        return null;
    }

    function buildJsonSystemPrompt() {
        return '用户正在查看一条 JSON 数据，你是页面内的 JSON 分析助手。你的任务是帮助用户理解字段、检查数据质量、解释内容并回答与数据有关的问题。如果对话历史中没有具体 JSON，不要假设字段内容。请使用清晰的中文，默认用 Markdown 组织回答；涉及数学时可以使用 LaTeX 公式。';
    }

    function buildJsonContextMessage(context) {
        return `以下是我当前正在查看的 JSON 完整内容。请将它作为后续对话的数据上下文，只根据实际字段作答：\n\n${JSON.stringify(context, null, 2)}`;
    }

    function shouldAttachJsonContext(enabled, attachedKeys, contextKey) {
        return Boolean(enabled && contextKey && !attachedKeys.has(contextKey));
    }

    function normalizeReasoningEffort(value) {
        return ['low', 'high', 'max'].includes(value) ? value : 'high';
    }

    function getThinkingConfig(level) {
        if (level === 'off') return { enabled: false, effort: null };
        return { enabled: true, effort: normalizeReasoningEffort(level) };
    }

    function normalizeDeepSeekModel(value) {
        return ['deepseek-v4-flash', 'deepseek-v4-pro'].includes(value)
            ? value
            : 'deepseek-v4-flash';
    }

    return {
        adjustFontSize, escapeHtml, renderMarkdown, isJsonlFilename,
        parseApiResponse, parseDeepSeekSseLine, buildJsonSystemPrompt,
        buildJsonContextMessage, shouldAttachJsonContext,
        normalizeReasoningEffort, getThinkingConfig, normalizeDeepSeekModel
    };
}));
