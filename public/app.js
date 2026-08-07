// 全局状态
const state = {
    filePath: '',
    totalLines: 0,
    currentLine: 1,
    currentData: null,
    annotations: {},
    expandedNodes: new Set(),
    fieldWindows: FieldWindowState.createFieldWindowState(),
    aiMessages: [],
    attachedJsonContexts: new Set(),
    aiConversations: [],
    currentConversationId: null,
    aiPanelWidth: 360
};

// API基础URL
const API_BASE = 'http://localhost:8765/api';

// DOM元素
const elements = {
    filePathInput: document.getElementById('filePathInput'),
    loadFileBtn: document.getElementById('loadFileBtn'),
    openFileBtn: document.getElementById('openFileBtn'),
    localFileInput: document.getElementById('localFileInput'),
    selectedFileName: document.getElementById('selectedFileName'),
    fileStatus: document.getElementById('fileStatus'),
    progressStatus: document.getElementById('progressStatus'),
    lineInput: document.getElementById('lineInput'),
    totalLines: document.getElementById('totalLines'),
    firstBtn: document.getElementById('firstBtn'),
    prevBtn: document.getElementById('prevBtn'),
    nextBtn: document.getElementById('nextBtn'),
    lastBtn: document.getElementById('lastBtn'),
    goToBtn: document.getElementById('goToBtn'),
    expandAllBtn: document.getElementById('expandAllBtn'),
    collapseAllBtn: document.getElementById('collapseAllBtn'),
    copyJsonBtn: document.getElementById('copyJsonBtn'),
    showStatsBtn: document.getElementById('showStatsBtn'),
    mainContent: document.querySelector('.main-content'),
    treePanel: document.querySelector('.tree-panel'),
    valuePanel: document.querySelector('.value-panel'),
    paneResizer: document.getElementById('paneResizer'),
    aiResizer: document.getElementById('aiResizer'),
    aiPanel: document.getElementById('aiPanel'),
    collapseAiBtn: document.getElementById('collapseAiBtn'),
    aiMessages: document.getElementById('aiMessages'),
    includeJsonContext: document.getElementById('includeJsonContext'),
    contextHint: document.getElementById('contextHint'),
    thinkingLevel: document.getElementById('thinkingLevel'),
    thinkingLevelLabel: document.getElementById('thinkingLevelLabel'),
    deepSeekModel: document.getElementById('deepSeekModel'),
    aiConversationSelect: document.getElementById('aiConversationSelect'),
    newAiConversationBtn: document.getElementById('newAiConversationBtn'),
    openAiBtn: document.getElementById('openAiBtn'),
    aiQuestion: document.getElementById('aiQuestion'),
    sendAiBtn: document.getElementById('sendAiBtn'),
    annotationPanel: document.querySelector('.annotation-panel'),
    annotationResizer: document.getElementById('annotationResizer'),
    treeView: document.getElementById('treeView'),
    valueView: document.getElementById('valueView'),
    valueEmptyState: document.getElementById('valueEmptyState'),
    windowCount: document.getElementById('windowCount'),
    tileWindowsBtn: document.getElementById('tileWindowsBtn'),
    closeAllWindowsBtn: document.getElementById('closeAllWindowsBtn'),
    searchInput: document.getElementById('searchInput'),
    annotationText: document.getElementById('annotationText'),
    saveAnnotationBtn: document.getElementById('saveAnnotationBtn'),
    exportJsonBtn: document.getElementById('exportJsonBtn'),
    exportCsvBtn: document.getElementById('exportCsvBtn'),
    statsModal: document.getElementById('statsModal'),
    statsContent: document.getElementById('statsContent'),
    closeStatsModal: document.getElementById('closeStatsModal')
};

// 初始化
document.addEventListener('DOMContentLoaded', () => {
    initEventListeners();
});

// 事件监听器
function initEventListeners() {
    elements.loadFileBtn.addEventListener('click', loadFile);
    elements.openFileBtn.addEventListener('click', () => elements.localFileInput.click());
    elements.localFileInput.addEventListener('change', openLocalJsonlFile);
    elements.goToBtn.addEventListener('click', () => goToLine(parseInt(elements.lineInput.value)));
    elements.firstBtn.addEventListener('click', () => goToLine(1));
    elements.lastBtn.addEventListener('click', () => goToLine(state.totalLines));
    elements.prevBtn.addEventListener('click', () => goToLine(state.currentLine - 1));
    elements.nextBtn.addEventListener('click', () => goToLine(state.currentLine + 1));
    elements.expandAllBtn.addEventListener('click', expandAll);
    elements.collapseAllBtn.addEventListener('click', collapseAll);
    elements.copyJsonBtn.addEventListener('click', copyJson);
    elements.saveAnnotationBtn.addEventListener('click', saveAnnotation);
    elements.exportJsonBtn.addEventListener('click', exportJson);
    elements.exportCsvBtn.addEventListener('click', exportCsv);
    elements.showStatsBtn.addEventListener('click', showStats);
    elements.closeStatsModal.addEventListener('click', closeStatsModal);
    elements.lineInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') goToLine(parseInt(elements.lineInput.value));
    });
    elements.searchInput.addEventListener('input', handleSearch);
    elements.tileWindowsBtn.addEventListener('click', tileFieldWindows);
    elements.closeAllWindowsBtn.addEventListener('click', closeAllFieldWindows);
    initPaneResizer();
    initAiPanelResizer();
    initAnnotationResizer();
    elements.collapseAiBtn.addEventListener('click', toggleAiPanel);
    elements.openAiBtn.addEventListener('click', openAiPanel);
    elements.newAiConversationBtn.addEventListener('click', createAiConversation);
    elements.aiConversationSelect.addEventListener('change', () => switchAiConversation(elements.aiConversationSelect.value));
    elements.sendAiBtn.addEventListener('click', sendAiMessage);
    elements.thinkingLevel.addEventListener('input', updateThinkingLevelLabel);
    elements.includeJsonContext.addEventListener('change', updateJsonContextControl);
    elements.aiQuestion.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            sendAiMessage();
        }
    });
    new ResizeObserver(() => {
        if (state.fieldWindows.layoutMode === 'tiled') tileFieldWindows(true);
    }).observe(elements.valueView);
    loadAiConversations();

    // 点击弹窗外部关闭
    elements.statsModal.addEventListener('click', (e) => {
        if (e.target === elements.statsModal) {
            closeStatsModal();
        }
    });

    // 标注标签按钮
    document.querySelectorAll('.tag-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            btn.classList.toggle('active');
        });
    });
}

async function openLocalJsonlFile(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    if (!ViewerUtils.isJsonlFilename(file.name)) {
        showError('只能选择 .jsonl 文件');
        return;
    }

    try {
        elements.openFileBtn.disabled = true;
        elements.fileStatus.textContent = `正在打开 ${file.name}...`;
        const response = await fetch(`${API_BASE}/open-jsonl`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/octet-stream',
                'X-File-Name': encodeURIComponent(file.name)
            },
            body: file
        });
        const result = await ViewerUtils.parseApiResponse(response);

        state.filePath = result.path;
        state.totalLines = result.lineCount;
        elements.filePathInput.value = result.path;
        elements.selectedFileName.textContent = result.filename;
        elements.selectedFileName.title = result.filename;
        elements.totalLines.textContent = ` / ${result.lineCount}`;
        elements.lineInput.max = result.lineCount;
        elements.fileStatus.textContent = `已加载: ${result.lineCount} 行 (${result.sizeFormatted})`;

        await loadAnnotationsFromServer();
        await updateProgress();
        await goToLine(1);
    } catch (error) {
        showError(`打开文件失败: ${error.message}`);
        elements.fileStatus.textContent = '文件打开失败';
    } finally {
        elements.openFileBtn.disabled = false;
    }
}

// 加载文件
async function loadFile() {
    const filePath = elements.filePathInput.value.trim();
    if (!filePath) {
        showError('请输入文件路径');
        return;
    }

    try {
        elements.loadFileBtn.disabled = true;
        elements.fileStatus.textContent = '加载中...';

        const response = await fetch(`${API_BASE}/file-info?path=${encodeURIComponent(filePath)}`);
        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || '加载失败');
        }

        state.filePath = filePath;
        state.totalLines = data.lineCount;
        elements.totalLines.textContent = ` / ${data.lineCount}`;
        elements.lineInput.max = data.lineCount;
        elements.fileStatus.textContent = `已加载: ${data.lineCount} 行 (${data.sizeFormatted})`;

        // 从服务器加载标注
        await loadAnnotationsFromServer();

        // 更新进度显示
        await updateProgress();

        // 加载第一行
        await goToLine(1);
    } catch (error) {
        showError(`加载文件失败: ${error.message}`);
    } finally {
        elements.loadFileBtn.disabled = false;
    }
}

// 跳转到指定行
async function goToLine(lineNumber) {
    if (!state.filePath) {
        showError('请先加载文件');
        return;
    }

    if (lineNumber < 1 || lineNumber > state.totalLines) {
        showError(`行号必须在 1 到 ${state.totalLines} 之间`);
        return;
    }

    try {
        elements.treeView.innerHTML = '<div class="loading">加载数据中</div>';

        const response = await fetch(`${API_BASE}/line/${lineNumber}?path=${encodeURIComponent(state.filePath)}`);
        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || '加载失败');
        }

        state.currentLine = lineNumber;
        state.currentData = result.data;
        FieldWindowState.refreshFieldValues(state.fieldWindows, result.data);
        elements.lineInput.value = lineNumber;
        updateJsonContextControl();

        // 更新按钮状态
        elements.firstBtn.disabled = lineNumber === 1;
        elements.prevBtn.disabled = lineNumber === 1;
        elements.nextBtn.disabled = lineNumber === state.totalLines;
        elements.lastBtn.disabled = lineNumber === state.totalLines;

        // 渲染树形视图
        renderTree(result.data);
        renderFieldWindows();

        // 加载该行的标注
        loadAnnotationForLine(lineNumber);

    } catch (error) {
        elements.treeView.innerHTML = `<div class="empty-state">错误: ${error.message}</div>`;
        showError(`加载数据失败: ${error.message}`);
    }
}

// 渲染JSON树
function renderTree(data) {
    state.expandedNodes.clear();
    elements.treeView.innerHTML = '';

    // 直接渲染数据内容，而不是包裹在root下
    if (typeof data === 'object' && data !== null) {
        if (Array.isArray(data)) {
            data.forEach((item, index) => {
                elements.treeView.appendChild(createTreeNode(`[${index}]`, item, []));
            });
        } else {
            Object.entries(data).forEach(([key, value]) => {
                elements.treeView.appendChild(createTreeNode(key, value, []));
            });
        }
    } else {
        elements.treeView.appendChild(createTreeNode('value', data, []));
    }

    // 默认展开所有节点
    setTimeout(() => {
        expandAll();
    }, 0);
}

// 创建树节点
function createTreeNode(key, value, path) {
    const nodeDiv = document.createElement('div');
    nodeDiv.className = 'tree-node';

    const itemDiv = document.createElement('div');
    itemDiv.className = 'tree-item';

    const currentPath = [...path, key];
    const pathString = currentPath.join('.');

    // 判断值类型
    const valueType = getValueType(value);
    const isExpandable = valueType === 'object' || valueType === 'array';

    // 展开/折叠按钮
    const toggle = document.createElement('span');
    toggle.className = isExpandable ? 'tree-toggle collapsed' : 'tree-toggle leaf';
    itemDiv.appendChild(toggle);

    // 键名
    const keySpan = document.createElement('span');
    keySpan.className = 'tree-key';
    keySpan.textContent = key;
    itemDiv.appendChild(keySpan);

    // 类型标识
    const typeSpan = document.createElement('span');
    typeSpan.className = 'tree-type';

    if (valueType === 'object') {
        const keys = Object.keys(value);
        typeSpan.textContent = `{${keys.length}}`;
    } else if (valueType === 'array') {
        typeSpan.textContent = `[${value.length}]`;
    } else {
        // 值预览
        const valueSpan = document.createElement('span');
        valueSpan.className = `tree-value ${valueType}`;
        valueSpan.textContent = formatValue(value, valueType);
        itemDiv.appendChild(valueSpan);
    }

    if (valueType === 'object' || valueType === 'array') {
        itemDiv.appendChild(typeSpan);
    }

    // 点击事件
    itemDiv.addEventListener('click', (e) => {
        e.stopPropagation();

        // 选中当前项
        document.querySelectorAll('.tree-item').forEach(el => el.classList.remove('selected'));
        itemDiv.classList.add('selected');

        // 在右侧打开可同时存在的字段浮窗
        openFieldWindow(value, pathString);
    });

    // 如果可展开，添加toggle点击事件
    if (isExpandable) {
        toggle.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleNode(toggle, childrenDiv, pathString);
        });
    }

    nodeDiv.appendChild(itemDiv);

    // 子节点
    if (isExpandable) {
        const childrenDiv = document.createElement('div');
        childrenDiv.className = 'tree-children collapsed';

        if (valueType === 'array') {
            value.forEach((item, index) => {
                childrenDiv.appendChild(createTreeNode(`[${index}]`, item, currentPath));
            });
        } else {
            Object.entries(value).forEach(([k, v]) => {
                childrenDiv.appendChild(createTreeNode(k, v, currentPath));
            });
        }

        nodeDiv.appendChild(childrenDiv);
    }

    return nodeDiv;
}

// 切换节点展开/折叠
function toggleNode(toggle, childrenDiv, path) {
    const isCollapsed = toggle.classList.contains('collapsed');

    if (isCollapsed) {
        toggle.classList.remove('collapsed');
        toggle.classList.add('expanded');
        childrenDiv.classList.remove('collapsed');
        state.expandedNodes.add(path);
    } else {
        toggle.classList.remove('expanded');
        toggle.classList.add('collapsed');
        childrenDiv.classList.add('collapsed');
        state.expandedNodes.delete(path);
    }
}

// 展开所有节点
function expandAll() {
    document.querySelectorAll('.tree-toggle:not(.leaf)').forEach(toggle => {
        toggle.classList.remove('collapsed');
        toggle.classList.add('expanded');
    });
    document.querySelectorAll('.tree-children').forEach(children => {
        children.classList.remove('collapsed');
    });
}

// 折叠所有节点
function collapseAll() {
    document.querySelectorAll('.tree-toggle:not(.leaf)').forEach(toggle => {
        toggle.classList.remove('expanded');
        toggle.classList.add('collapsed');
    });
    document.querySelectorAll('.tree-children').forEach(children => {
        children.classList.add('collapsed');
    });
}

function openFieldWindow(value, path) {
    FieldWindowState.openField(state.fieldWindows, path, value);
    state.fieldWindows.layoutMode = 'tiled';
    tileFieldWindows(true);
}

function formatFieldWindowValue(windowState) {
    if (windowState.missing) return '当前行不存在该字段';
    return typeof windowState.value === 'string'
        ? windowState.value
        : JSON.stringify(windowState.value, null, 2);
}

function renderFieldWindows() {
    elements.valueEmptyState.style.display = state.fieldWindows.windows.length ? 'none' : '';
    elements.windowCount.textContent = state.fieldWindows.windows.length;
    const stateByPath = new Map(state.fieldWindows.windows.map((windowState) => [windowState.path, windowState]));
    const elementByPath = new Map();

    elements.valueView.querySelectorAll('.field-window').forEach((windowEl) => {
        if (!stateByPath.has(windowEl.dataset.path)) {
            windowEl.remove();
            return;
        }
        elementByPath.set(windowEl.dataset.path, windowEl);
    });

    state.fieldWindows.windows.forEach((windowState) => {
        let windowEl = elementByPath.get(windowState.path);
        if (!windowEl) {
            windowEl = createFieldWindowElement(windowState);
            elements.valueView.appendChild(windowEl);
            windowEl.classList.add('entering');
            windowEl.addEventListener('animationend', () => windowEl.classList.remove('entering'), { once: true });
        }
        updateFieldWindowElement(windowEl, windowState);
    });
}

function createFieldWindowElement(windowState) {
    const windowEl = document.createElement('section');
    windowEl.className = 'field-window';
    windowEl.dataset.path = windowState.path;

    const header = document.createElement('div');
    header.className = 'field-window-header';

    const title = document.createElement('span');
    title.className = 'field-window-title';
    title.textContent = windowState.path;
    title.title = windowState.path;

    const actions = document.createElement('div');
    actions.className = 'field-window-actions';

    const markdownButton = document.createElement('button');
    markdownButton.type = 'button';
    markdownButton.className = 'field-window-markdown';
    markdownButton.title = '切换 Markdown 渲染';
    markdownButton.textContent = 'MD';
    markdownButton.addEventListener('click', (event) => {
        event.stopPropagation();
        const current = state.fieldWindows.windows.find((item) => item.path === windowEl.dataset.path);
        if (!current) return;
        current.markdown = !current.markdown;
        updateFieldWindowElement(windowEl, current);
    });

    const decreaseFontButton = document.createElement('button');
    decreaseFontButton.type = 'button';
    decreaseFontButton.title = '缩小字号';
    decreaseFontButton.textContent = 'A−';

    const fontSizeLabel = document.createElement('span');
    fontSizeLabel.className = 'field-window-font-size';

    const increaseFontButton = document.createElement('button');
    increaseFontButton.type = 'button';
    increaseFontButton.title = '放大字号';
    increaseFontButton.textContent = 'A+';

    const changeFontSize = (direction) => (event) => {
        event.stopPropagation();
        const current = state.fieldWindows.windows.find((item) => item.path === windowEl.dataset.path);
        if (!current) return;
        current.fontSize = ViewerUtils.adjustFontSize(current.fontSize, direction);
        updateFieldWindowElement(windowEl, current);
    };
    decreaseFontButton.addEventListener('click', changeFontSize(-1));
    increaseFontButton.addEventListener('click', changeFontSize(1));

    const copyButton = document.createElement('button');
    copyButton.type = 'button';
    copyButton.title = '复制字段值';
    copyButton.textContent = '复制';
    copyButton.addEventListener('click', (event) => {
        event.stopPropagation();
        const current = state.fieldWindows.windows.find((item) => item.path === windowEl.dataset.path);
        if (!current) return;
        navigator.clipboard.writeText(formatFieldWindowValue(current))
            .then(() => showSuccess('字段值已复制'))
            .catch((error) => showError(`复制失败: ${error.message}`));
    });

    const closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.className = 'field-window-close';
    closeButton.title = '关闭浮窗';
    closeButton.textContent = '×';
    closeButton.addEventListener('click', (event) => {
        event.stopPropagation();
        FieldWindowState.closeField(state.fieldWindows, windowEl.dataset.path);
        state.fieldWindows.layoutMode = 'tiled';
        if (state.fieldWindows.windows.length) tileFieldWindows(true);
        else renderFieldWindows();
    });

    actions.append(markdownButton, decreaseFontButton, fontSizeLabel, increaseFontButton, copyButton, closeButton);
    header.append(title, actions);

    const meta = document.createElement('div');
    meta.className = 'field-window-meta';

    const content = document.createElement('div');
    content.className = 'field-window-content';

    windowEl.append(header, meta, content);
    ['top', 'right', 'bottom', 'left', 'top-left', 'top-right', 'bottom-left', 'bottom-right'].forEach((edge) => {
        const handle = document.createElement('div');
        handle.className = `field-resize-handle ${edge}`;
        handle.dataset.edge = edge;
        windowEl.appendChild(handle);
        enableFieldWindowResize(handle, windowEl, windowState, edge);
    });
    windowEl.addEventListener('pointerdown', () => focusFieldWindow(windowState, windowEl));
    enableFieldWindowDrag(header, windowEl, windowState);
    if (typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(() => {
            if (!windowEl.isConnected) return;
            windowState.width = windowEl.offsetWidth;
            windowState.height = windowEl.offsetHeight;
        }).observe(windowEl);
    }
    return windowEl;
}

function updateFieldWindowElement(windowEl, windowState) {
    windowEl.classList.toggle('tiled', state.fieldWindows.layoutMode === 'tiled');
    windowEl.style.left = `${windowState.left}px`;
    windowEl.style.top = `${windowState.top}px`;
    windowEl.style.width = `${windowState.width}px`;
    windowEl.style.height = `${windowState.height}px`;
    windowEl.style.zIndex = windowState.zIndex;
    const meta = windowEl.querySelector('.field-window-meta');
    const content = windowEl.querySelector('.field-window-content');
    const fontSizeLabel = windowEl.querySelector('.field-window-font-size');
    const markdownButton = windowEl.querySelector('.field-window-markdown');
    meta.textContent = windowState.missing ? '字段缺失' : getValueType(windowState.value);
    content.classList.toggle('missing', windowState.missing);
    content.classList.toggle('markdown-rendered', windowState.markdown && !windowState.missing);
    content.style.fontSize = `${windowState.fontSize}px`;
    fontSizeLabel.textContent = windowState.fontSize;
    markdownButton.classList.toggle('active', windowState.markdown);
    markdownButton.title = windowState.markdown ? '返回原文' : '渲染 Markdown';
    const value = formatFieldWindowValue(windowState);
    if (windowState.markdown && !windowState.missing) {
        content.innerHTML = ViewerUtils.renderMarkdown(value);
        typesetMathContent(content);
    } else {
        content.textContent = value;
    }
}

function focusFieldWindow(windowState, windowEl) {
    windowState.zIndex = state.fieldWindows.nextZIndex++;
    windowEl.style.zIndex = windowState.zIndex;
}

function enableFieldWindowDrag(handle, windowEl, windowState) {
    handle.addEventListener('pointerdown', (event) => {
        if (event.target.closest('button')) return;
        event.preventDefault();
        state.fieldWindows.layoutMode = 'free';
        focusFieldWindow(windowState, windowEl);

        const startX = event.clientX;
        const startY = event.clientY;
        const startLeft = windowState.left;
        const startTop = windowState.top;
        let animationFrame = null;
        let pendingEvent = null;
        windowEl.classList.add('dragging');
        handle.setPointerCapture(event.pointerId);

        const onMove = (moveEvent) => {
            pendingEvent = moveEvent;
            if (animationFrame !== null) return;
            animationFrame = requestAnimationFrame(() => {
                const maxLeft = Math.max(0, elements.valueView.clientWidth - windowEl.offsetWidth);
                const maxTop = Math.max(0, elements.valueView.clientHeight - 44);
                windowState.left = Math.min(maxLeft, Math.max(0, startLeft + pendingEvent.clientX - startX));
                windowState.top = Math.min(maxTop, Math.max(0, startTop + pendingEvent.clientY - startY));
                windowEl.style.left = `${windowState.left}px`;
                windowEl.style.top = `${windowState.top}px`;
                animationFrame = null;
            });
        };

        const onUp = () => {
            if (animationFrame !== null) cancelAnimationFrame(animationFrame);
            windowEl.classList.remove('dragging');
            handle.removeEventListener('pointermove', onMove);
            handle.removeEventListener('pointerup', onUp);
            handle.removeEventListener('pointercancel', onUp);
        };
        handle.addEventListener('pointermove', onMove);
        handle.addEventListener('pointerup', onUp);
        handle.addEventListener('pointercancel', onUp);
    });
}

function enableFieldWindowResize(handle, windowEl, windowState, edge) {
    handle.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        event.stopPropagation();
        focusFieldWindow(windowState, windowEl);
        handle.setPointerCapture(event.pointerId);
        const startX = event.clientX;
        const startY = event.clientY;
        const snapshots = state.fieldWindows.windows.map((item) => ({
            left: item.left, top: item.top, width: item.width, height: item.height
        }));
        const index = state.fieldWindows.windows.indexOf(windowState);

        const onMove = (moveEvent) => {
            const dx = moveEvent.clientX - startX;
            const dy = moveEvent.clientY - startY;
            state.fieldWindows.windows.forEach((item, itemIndex) => Object.assign(item, snapshots[itemIndex]));
            if (state.fieldWindows.layoutMode === 'tiled') {
                const horizontalEdge = edge.includes('left') ? 'left' : edge.includes('right') ? 'right' : null;
                const verticalEdge = edge.includes('top') ? 'top' : edge.includes('bottom') ? 'bottom' : null;
                if (horizontalEdge) FieldWindowState.resizeTiledLayout(state.fieldWindows.windows, index, horizontalEdge, dx, 0, elements.valueView.clientWidth, elements.valueView.clientHeight);
                if (verticalEdge) FieldWindowState.resizeTiledLayout(state.fieldWindows.windows, index, verticalEdge, 0, dy, elements.valueView.clientWidth, elements.valueView.clientHeight);
            } else {
                resizeFreeWindow(windowState, edge, dx, dy);
            }
            renderFieldWindows();
        };
        const onUp = () => {
            handle.removeEventListener('pointermove', onMove);
            handle.removeEventListener('pointerup', onUp);
            handle.removeEventListener('pointercancel', onUp);
        };
        handle.addEventListener('pointermove', onMove);
        handle.addEventListener('pointerup', onUp);
        handle.addEventListener('pointercancel', onUp);
    });
}

function resizeFreeWindow(windowState, edge, dx, dy) {
    const minWidth = 260;
    const minHeight = 160;
    if (edge.includes('right')) windowState.width = Math.max(minWidth, Math.min(windowState.width + dx, elements.valueView.clientWidth - windowState.left));
    if (edge.includes('bottom')) windowState.height = Math.max(minHeight, Math.min(windowState.height + dy, elements.valueView.clientHeight - windowState.top));
    if (edge.includes('left')) {
        const nextLeft = Math.max(0, Math.min(windowState.left + dx, windowState.left + windowState.width - minWidth));
        windowState.width += windowState.left - nextLeft;
        windowState.left = nextLeft;
    }
    if (edge.includes('top')) {
        const nextTop = Math.max(0, Math.min(windowState.top + dy, windowState.top + windowState.height - minHeight));
        windowState.height += windowState.top - nextTop;
        windowState.top = nextTop;
    }
}

function tileFieldWindows(preserveMode = false) {
    const windows = state.fieldWindows.windows;
    if (!windows.length) return;
    if (!preserveMode) state.fieldWindows.layoutMode = 'tiled';
    const gap = 12;
    const layout = FieldWindowState.createTiledLayout(windows.length, elements.valueView.clientWidth, elements.valueView.clientHeight, gap);
    windows.forEach((windowState, index) => {
        Object.assign(windowState, layout[index]);
    });
    renderFieldWindows();
}

function closeAllFieldWindows() {
    state.fieldWindows.windows.length = 0;
    state.fieldWindows.layoutMode = 'tiled';
    renderFieldWindows();
}

function initPaneResizer() {
    const rightOccupiedWidth = () => elements.paneResizer.offsetWidth + elements.aiResizer.offsetWidth + elements.aiPanel.offsetWidth;
    const applyRatio = (ratio) => {
        const availableWidth = Math.max(0, elements.mainContent.clientWidth - rightOccupiedWidth());
        elements.treePanel.style.flexBasis = `${availableWidth * ratio}px`;
        elements.paneResizer.setAttribute('aria-valuenow', Math.round(ratio * 100));
    };

    const ratioFromPointer = (event) => {
        const rect = elements.mainContent.getBoundingClientRect();
        return FieldWindowState.calculateWorkspacePaneRatio(event.clientX, rect.left, rect.width, rightOccupiedWidth());
    };

    elements.paneResizer.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        elements.paneResizer.classList.add('dragging');
        elements.paneResizer.setPointerCapture(event.pointerId);

        const onMove = (moveEvent) => applyRatio(ratioFromPointer(moveEvent));
        const onUp = () => {
            elements.paneResizer.classList.remove('dragging');
            elements.paneResizer.removeEventListener('pointermove', onMove);
            elements.paneResizer.removeEventListener('pointerup', onUp);
            elements.paneResizer.removeEventListener('pointercancel', onUp);
        };

        elements.paneResizer.addEventListener('pointermove', onMove);
        elements.paneResizer.addEventListener('pointerup', onUp);
        elements.paneResizer.addEventListener('pointercancel', onUp);
    });

    elements.paneResizer.addEventListener('dblclick', () => applyRatio(0.5));
    elements.paneResizer.addEventListener('keydown', (event) => {
        const current = Number(elements.paneResizer.getAttribute('aria-valuenow')) / 100;
        let next = current;
        if (event.key === 'ArrowLeft') next -= 0.05;
        else if (event.key === 'ArrowRight') next += 0.05;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = 1;
        else return;
        event.preventDefault();
        applyRatio(Math.min(1, Math.max(0, next)));
    });
}

function initAiPanelResizer() {
    elements.aiResizer.addEventListener('pointerdown', (event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        let active = true;
        elements.aiResizer.classList.add('dragging');
        const onMove = (moveEvent) => {
            if (!active) return;
            if (moveEvent.buttons === 0) {
                cleanup();
                return;
            }
            const rect = elements.mainContent.getBoundingClientRect();
            const width = Math.min(rect.width * 0.65, Math.max(0, rect.right - moveEvent.clientX));
            state.aiPanelWidth = width || state.aiPanelWidth;
            elements.aiPanel.style.flexBasis = `${width}px`;
        };
        const cleanup = () => {
            if (!active) return;
            active = false;
            elements.aiResizer.classList.remove('dragging');
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', cleanup);
            window.removeEventListener('pointercancel', cleanup);
            elements.aiResizer.removeEventListener('lostpointercapture', cleanup);
            if (elements.aiPanel.offsetWidth === 0) closeAiPanel();
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', cleanup);
        window.addEventListener('pointercancel', cleanup);
        elements.aiResizer.addEventListener('lostpointercapture', cleanup);
    });
}

function toggleAiPanel() {
    if (elements.aiPanel.offsetWidth === 0) openAiPanel();
    else closeAiPanel();
}

function closeAiPanel() {
    elements.aiPanel.style.flexBasis = '0px';
    elements.openAiBtn.hidden = false;
}

function openAiPanel() {
    state.aiPanelWidth = 380;
    elements.aiPanel.style.flexBasis = '380px';
    elements.openAiBtn.hidden = true;
}

function initAnnotationResizer() {
    elements.annotationResizer.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        elements.annotationResizer.classList.add('dragging');
        elements.annotationResizer.setPointerCapture(event.pointerId);
        const onMove = (moveEvent) => {
            const rect = document.querySelector('.container').getBoundingClientRect();
            const maxHeight = Math.max(0, rect.height - 150);
            const height = Math.min(maxHeight, Math.max(0, rect.bottom - moveEvent.clientY));
            elements.annotationPanel.style.flexBasis = `${height}px`;
            elements.annotationResizer.setAttribute('aria-valuenow', Math.round(height / rect.height * 100));
        };
        const onUp = () => {
            elements.annotationResizer.classList.remove('dragging');
            elements.annotationResizer.removeEventListener('pointermove', onMove);
            elements.annotationResizer.removeEventListener('pointerup', onUp);
            elements.annotationResizer.removeEventListener('pointercancel', onUp);
        };
        elements.annotationResizer.addEventListener('pointermove', onMove);
        elements.annotationResizer.addEventListener('pointerup', onUp);
        elements.annotationResizer.addEventListener('pointercancel', onUp);
    });
}

function appendAiMessage(role, text) {
    elements.aiMessages.querySelector('.ai-empty')?.remove();
    const message = document.createElement('div');
    message.className = `ai-message ${role}`;
    message.textContent = text;
    elements.aiMessages.appendChild(message);
    elements.aiMessages.scrollTop = elements.aiMessages.scrollHeight;
    return message;
}

function updateThinkingLevelLabel() {
    const levels = ['off', 'low', 'high', 'max'];
    elements.thinkingLevelLabel.textContent = levels[Number(elements.thinkingLevel.value)] || 'high';
}

async function loadAiConversations() {
    try {
        const response = await fetch(`${API_BASE}/conversations`);
        const result = await ViewerUtils.parseApiResponse(response);
        state.aiConversations = Array.isArray(result.conversations) ? result.conversations : [];

        const browserHistory = JSON.parse(localStorage.getItem('dataViewerAiConversations') || '[]');
        if (!state.aiConversations.length && Array.isArray(browserHistory) && browserHistory.length) {
            const migrated = [];
            for (const conversation of browserHistory) {
                const migrationResponse = await fetch(`${API_BASE}/conversations`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(conversation)
                });
                migrated.push(await ViewerUtils.parseApiResponse(migrationResponse));
            }
            state.aiConversations = migrated;
            localStorage.removeItem('dataViewerAiConversations');
        }
    } catch (error) {
        showError(`读取本地对话历史失败: ${error.message}`);
        state.aiConversations = [];
    }
    if (!state.aiConversations.length) await createAiConversation();
    else switchAiConversation(state.aiConversations[0].id);
    updateThinkingLevelLabel();
}

async function createAiConversation() {
    const conversation = {
        id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: '新对话',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        messages: [],
        attachedContextKeys: []
    };
    state.aiConversations.unshift(conversation);
    switchAiConversation(conversation.id);
    try {
        const response = await fetch(`${API_BASE}/conversations`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(conversation)
        });
        await ViewerUtils.parseApiResponse(response);
    } catch (error) {
        showError(`新建对话保存失败: ${error.message}`);
    }
    elements.aiQuestion.focus();
}

async function persistAiConversation(conversation) {
    try {
        const response = await fetch(`${API_BASE}/conversations/${encodeURIComponent(conversation.id)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(conversation)
        });
        await ViewerUtils.parseApiResponse(response);
    } catch (error) {
        showError(`对话历史保存失败: ${error.message}`);
    }
    renderAiConversationOptions();
}

function renderAiConversationOptions() {
    elements.aiConversationSelect.innerHTML = '';
    state.aiConversations.forEach((conversation) => {
        const option = document.createElement('option');
        option.value = conversation.id;
        option.textContent = conversation.title || '新对话';
        option.selected = conversation.id === state.currentConversationId;
        elements.aiConversationSelect.appendChild(option);
    });
}

function switchAiConversation(conversationId) {
    const conversation = state.aiConversations.find((item) => item.id === conversationId);
    if (!conversation) return;
    state.currentConversationId = conversation.id;
    state.aiMessages = Array.isArray(conversation.messages) ? conversation.messages : [];
    state.attachedJsonContexts = new Set(conversation.attachedContextKeys || []);
    renderAiConversationOptions();
    renderAiConversationMessages();
    updateJsonContextControl();
}

function renderAiConversationMessages() {
    elements.aiMessages.innerHTML = '';
    const visibleMessages = state.aiMessages.filter((message) => !message.isJsonContext);
    if (!visibleMessages.length) {
        elements.aiMessages.innerHTML = '<div class="ai-empty">可以让 AI 帮你理解当前 JSON</div>';
        return;
    }
    visibleMessages.forEach((message) => {
        const element = appendAiMessage(message.role, '');
        if (message.role === 'assistant') {
            if (message.reasoningContent) {
                const thinking = document.createElement('details');
                thinking.className = 'ai-thinking';
                const summary = document.createElement('summary');
                summary.textContent = '思考过程';
                const body = document.createElement('div');
                body.className = 'ai-thinking-content';
                body.textContent = message.reasoningContent;
                thinking.append(summary, body);
                element.appendChild(thinking);
            }
            const answer = document.createElement('div');
            answer.className = 'ai-answer markdown-rendered';
            answer.innerHTML = ViewerUtils.renderMarkdown(message.content);
            element.appendChild(answer);
            element.classList.add('markdown-rendered');
            typesetMathContent(element);
        } else {
            element.textContent = message.content;
        }
    });
}

function saveCurrentAiConversation(question) {
    const conversation = state.aiConversations.find((item) => item.id === state.currentConversationId);
    if (!conversation) return;
    conversation.messages = state.aiMessages;
    conversation.attachedContextKeys = Array.from(state.attachedJsonContexts);
    conversation.updatedAt = new Date().toISOString();
    if (conversation.title === '新对话' && question) {
        conversation.title = question.length > 18 ? `${question.slice(0, 18)}…` : question;
    }
    state.aiConversations.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    persistAiConversation(conversation);
}

function typesetMathContent(element) {
    if (typeof renderMathInElement !== 'function') return;
    renderMathInElement(element, {
        delimiters: [
            { left: '$$', right: '$$', display: true },
            { left: '\\[', right: '\\]', display: true },
            { left: '$', right: '$', display: false },
            { left: '\\(', right: '\\)', display: false }
        ],
        throwOnError: false
    });
}

function currentJsonContextKey() {
    return state.filePath && state.currentLine ? `${state.filePath}:${state.currentLine}` : '';
}

function updateJsonContextControl() {
    const key = currentJsonContextKey();
    const included = key && state.attachedJsonContexts.has(key);
    elements.includeJsonContext.disabled = Boolean(included);
    if (included) {
        elements.includeJsonContext.checked = true;
        elements.contextHint.textContent = '当前 JSON 已加入对话历史，之后不会重复添加。';
    } else if (elements.includeJsonContext.checked) {
        elements.contextHint.textContent = '当前 JSON 尚未加入，将在下一次发送时作为对话上下文加入一次。';
    } else {
        elements.contextHint.textContent = '当前 JSON 未加入；本轮只发送你的问题和已有对话历史。';
    }
}

async function sendAiMessage() {
    const question = elements.aiQuestion.value.trim();
    if (!question || elements.sendAiBtn.disabled) return;
    appendAiMessage('user', question);
    elements.aiQuestion.value = '';
    elements.sendAiBtn.disabled = true;
    elements.sendAiBtn.textContent = '…';

    const assistant = appendAiMessage('assistant', '');
    const thinking = document.createElement('details');
    thinking.className = 'ai-thinking';
    thinking.hidden = true;
    thinking.open = true;
    const thinkingSummary = document.createElement('summary');
    thinkingSummary.textContent = '正在思考…';
    const thinkingBody = document.createElement('div');
    thinkingBody.className = 'ai-thinking-content';
    thinking.append(thinkingSummary, thinkingBody);
    const answer = document.createElement('div');
    answer.className = 'ai-answer markdown-rendered';
    assistant.append(thinking, answer);
    let reasoningText = '';
    let answerText = '';
    const contextKey = currentJsonContextKey();
    const attachContext = ViewerUtils.shouldAttachJsonContext(
        elements.includeJsonContext.checked,
        state.attachedJsonContexts,
        contextKey
    );
    const contextMessage = attachContext
        ? { role: 'user', content: ViewerUtils.buildJsonContextMessage(state.currentData), isJsonContext: true }
        : null;
    const requestMessages = contextMessage
        ? [...state.aiMessages, contextMessage]
        : state.aiMessages;
    const thinkingLevels = ['off', 'low', 'high', 'max'];
    const thinkingConfig = ViewerUtils.getThinkingConfig(
        thinkingLevels[Number(elements.thinkingLevel.value)] || 'high'
    );

    try {
        const response = await fetch(`${API_BASE}/ai/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                question,
                messages: requestMessages,
                thinking: thinkingConfig.enabled,
                reasoningEffort: thinkingConfig.effort,
                model: elements.deepSeekModel.value
            })
        });
        if (!response.ok) {
            const error = await ViewerUtils.parseApiResponse(response);
            throw new Error(error.error || 'AI 请求失败');
        }
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (true) {
            const { value, done } = await reader.read();
            buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';
            lines.filter(Boolean).forEach((line) => {
                const event = JSON.parse(line);
                if (event.type === 'reasoning') {
                    reasoningText += event.text;
                    thinking.hidden = false;
                    thinkingSummary.textContent = '思考过程';
                    thinkingBody.textContent = reasoningText;
                } else if (event.type === 'content') {
                    answerText += event.text;
                    answer.innerHTML = ViewerUtils.renderMarkdown(answerText);
                } else if (event.type === 'error') {
                    throw new Error(event.error);
                }
            });
            elements.aiMessages.scrollTop = elements.aiMessages.scrollHeight;
            if (done) break;
        }
        if (thinking.hidden === false) thinking.open = false;
        typesetMathContent(answer);
        if (contextMessage) {
            state.aiMessages.push(contextMessage);
            state.attachedJsonContexts.add(contextKey);
        }
        state.aiMessages.push(
            { role: 'user', content: question },
            { role: 'assistant', content: answerText, reasoningContent: reasoningText }
        );
        saveCurrentAiConversation(question);
        updateJsonContextControl();
    } catch (error) {
        answer.textContent = `请求失败：${error.message}`;
    } finally {
        elements.sendAiBtn.disabled = false;
        elements.sendAiBtn.textContent = '↑';
    }
}

// 复制JSON
function copyJson() {
    if (!state.currentData) {
        showError('没有数据可复制');
        return;
    }

    const json = JSON.stringify(state.currentData, null, 2);
    navigator.clipboard.writeText(json).then(() => {
        showSuccess('已复制到剪贴板');
    }).catch(err => {
        showError('复制失败: ' + err.message);
    });
}

// 搜索功能
function handleSearch(e) {
    const searchTerm = e.target.value.toLowerCase();

    document.querySelectorAll('.tree-key').forEach(keyEl => {
        const item = keyEl.closest('.tree-item');
        const node = item.closest('.tree-node');

        if (searchTerm === '' || keyEl.textContent.toLowerCase().includes(searchTerm)) {
            node.style.display = '';
            item.style.backgroundColor = searchTerm !== '' && keyEl.textContent.toLowerCase().includes(searchTerm)
                ? 'rgba(255, 255, 0, 0.2)'
                : '';
        } else {
            node.style.display = 'none';
        }
    });
}

// 标注相关
function loadAnnotationForLine(lineNumber) {
    const key = `${state.filePath}:${lineNumber}`;
    const annotation = state.annotations[key];

    if (annotation) {
        elements.annotationText.value = annotation.text || '';

        // 更新标签状态
        document.querySelectorAll('.tag-btn').forEach(btn => {
            const tag = btn.dataset.tag;
            btn.classList.toggle('active', annotation.tags && annotation.tags.includes(tag));
        });
    } else {
        elements.annotationText.value = '';
        document.querySelectorAll('.tag-btn').forEach(btn => btn.classList.remove('active'));
    }
}

function saveAnnotation() {
    if (!state.filePath || !state.currentLine) {
        showError('没有加载数据');
        return;
    }

    const key = `${state.filePath}:${state.currentLine}`;
    const text = elements.annotationText.value;
    const tags = Array.from(document.querySelectorAll('.tag-btn.active'))
        .map(btn => btn.dataset.tag);

    state.annotations[key] = {
        text,
        tags,
        timestamp: new Date().toISOString()
    };

    // 保存到服务器
    saveAnnotationsToServer();
}

async function saveAnnotationsToServer() {
    try {
        const response = await fetch(`${API_BASE}/annotations`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                filePath: state.filePath,
                annotations: state.annotations
            })
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || '保存失败');
        }

        showSuccess(`标注已保存 (共 ${result.count} 条)`);
        await updateProgress();
    } catch (error) {
        showError(`保存失败: ${error.message}`);
    }
}

async function loadAnnotationsFromServer() {
    try {
        const response = await fetch(`${API_BASE}/annotations?path=${encodeURIComponent(state.filePath)}`);
        const result = await response.json();

        if (response.ok) {
            state.annotations = result.annotations || {};
        }
    } catch (error) {
        console.error('Failed to load annotations:', error);
        state.annotations = {};
    }
}

async function updateProgress() {
    try {
        const response = await fetch(`${API_BASE}/annotations/stats?path=${encodeURIComponent(state.filePath)}`);
        const stats = await response.json();

        if (response.ok) {
            const percent = parseFloat(stats.progress);
            elements.progressStatus.textContent = `已标注: ${stats.annotatedLines}/${stats.totalLines} (${percent}%)`;
        }
    } catch (error) {
        console.error('Failed to update progress:', error);
    }
}

async function exportJson() {
    if (!state.filePath) {
        showError('请先加载文件');
        return;
    }

    try {
        const url = `${API_BASE}/export/json?path=${encodeURIComponent(state.filePath)}`;
        window.open(url, '_blank');
    } catch (error) {
        showError(`导出失败: ${error.message}`);
    }
}

async function exportCsv() {
    if (!state.filePath) {
        showError('请先加载文件');
        return;
    }

    try {
        const url = `${API_BASE}/export/csv?path=${encodeURIComponent(state.filePath)}`;
        window.open(url, '_blank');
    } catch (error) {
        showError(`导出失败: ${error.message}`);
    }
}

async function showStats() {
    if (!state.filePath) {
        showError('请先加载文件');
        return;
    }

    elements.statsModal.classList.add('show');
    elements.statsContent.innerHTML = '<div class="loading">加载统计信息中...</div>';

    try {
        const response = await fetch(`${API_BASE}/annotations/stats?path=${encodeURIComponent(state.filePath)}`);
        const stats = await response.json();

        if (!response.ok) {
            throw new Error(stats.error || '加载失败');
        }

        renderStats(stats);
    } catch (error) {
        elements.statsContent.innerHTML = `<div class="empty-state">加载失败: ${error.message}</div>`;
    }
}

function renderStats(stats) {
    const percent = parseFloat(stats.progress);

    let html = `
        <div class="stats-grid">
            <div class="stat-card">
                <div class="stat-label">总行数</div>
                <div class="stat-value">${stats.totalLines}</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">已标注</div>
                <div class="stat-value highlight">${stats.annotatedLines}</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">未标注</div>
                <div class="stat-value">${stats.unannotatedLines}</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">完成度</div>
                <div class="stat-value highlight">${percent}%</div>
            </div>
        </div>

        <div class="progress-bar-container">
            <div class="progress-bar">
                <div class="progress-bar-fill" style="width: ${percent}%">
                    ${percent > 10 ? percent + '%' : ''}
                </div>
            </div>
        </div>
    `;

    // 标签统计
    if (Object.keys(stats.tagStats).length > 0) {
        html += `
            <div class="tag-stats">
                <h3>标签统计</h3>
                ${Object.entries(stats.tagStats).map(([tag, count]) => `
                    <div class="tag-stat-item">
                        <span class="tag-stat-label">${tag}</span>
                        <span class="tag-stat-count">${count}</span>
                    </div>
                `).join('')}
            </div>
        `;
    }

    // 已标注行号
    if (stats.annotatedLineNumbers.length > 0) {
        html += `
            <div class="annotated-lines">
                <h3>已标注行号 (点击跳转)</h3>
                <div class="line-numbers">
                    ${stats.annotatedLineNumbers.map(line => `
                        <span class="line-number-chip" onclick="goToLineFromModal(${line})">${line}</span>
                    `).join('')}
                </div>
            </div>
        `;
    }

    elements.statsContent.innerHTML = html;
}

function closeStatsModal() {
    elements.statsModal.classList.remove('show');
}

// 从弹窗跳转到指定行
window.goToLineFromModal = function(lineNumber) {
    closeStatsModal();
    goToLine(lineNumber);
};

// 工具函数
function getValueType(value) {
    if (value === null) return 'null';
    if (Array.isArray(value)) return 'array';
    return typeof value;
}

function formatValue(value, type) {
    if (type === 'string') {
        return value.length > 50 ? `"${value.substring(0, 50)}..."` : `"${value}"`;
    }
    if (type === 'null') return 'null';
    return String(value);
}

function showError(message) {
    console.error(message);
    // 可以添加更友好的错误提示UI
    alert(message);
}

function showSuccess(message) {
    console.log(message);
    // 可以添加成功提示UI
    const fileStatus = elements.fileStatus;
    const originalText = fileStatus.textContent;
    fileStatus.textContent = message;
    fileStatus.style.color = '#89d185';
    setTimeout(() => {
        fileStatus.textContent = originalText;
        fileStatus.style.color = '';
    }, 2000);
}
