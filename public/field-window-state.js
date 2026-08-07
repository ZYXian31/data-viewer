(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    root.FieldWindowState = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    function createFieldWindowState() {
        return { windows: [], nextZIndex: 1, layoutMode: 'tiled' };
    }

    function openField(state, path, value) {
        const existing = state.windows.find((window) => window.path === path);
        if (existing) {
            existing.value = value;
            existing.missing = false;
            existing.zIndex = state.nextZIndex++;
            return existing;
        }

        const offset = (state.windows.length % 8) * 24;
        const windowState = {
            path,
            value,
            missing: false,
            left: 18 + offset,
            top: 18 + offset,
            width: 430,
            height: 260,
            fontSize: 15,
            markdown: false,
            zIndex: state.nextZIndex++
        };
        state.windows.push(windowState);
        return windowState;
    }

    function closeField(state, path) {
        const index = state.windows.findIndex((window) => window.path === path);
        if (index !== -1) state.windows.splice(index, 1);
    }

    function getValueAtPath(data, path) {
        const segments = path.split('.').map((segment) => {
            const match = segment.match(/^\[(\d+)\]$/);
            return match ? Number(match[1]) : segment;
        });
        let value = data;
        for (const segment of segments) {
            if (value == null || !Object.prototype.hasOwnProperty.call(Object(value), segment)) {
                return { found: false, value: undefined };
            }
            value = value[segment];
        }
        return { found: true, value };
    }

    function refreshFieldValues(state, data) {
        state.windows.forEach((window) => {
            const result = getValueAtPath(data, window.path);
            window.value = result.value;
            window.missing = !result.found;
        });
    }

    function calculatePaneRatio(pointerX, containerLeft, containerWidth) {
        if (containerWidth <= 0) return 0.5;
        return Math.min(1, Math.max(0, (pointerX - containerLeft) / containerWidth));
    }

    function calculateWorkspacePaneRatio(pointerX, containerLeft, containerWidth, rightOccupiedWidth) {
        return calculatePaneRatio(pointerX, containerLeft, Math.max(0, containerWidth - rightOccupiedWidth));
    }

    function createTiledLayout(count, width, height, gap) {
        if (!count) return [];
        const columns = count === 1 ? 1 : 2;
        const rows = Math.ceil(count / columns);
        const cellWidth = Math.max(0, (width - gap * (columns + 1)) / columns);
        const cellHeight = Math.max(0, (height - gap * (rows + 1)) / rows);
        return Array.from({ length: count }, (_, index) => ({
            left: gap + (index % columns) * (cellWidth + gap),
            top: gap + Math.floor(index / columns) * (cellHeight + gap),
            width: cellWidth,
            height: cellHeight
        }));
    }

    function overlaps(aStart, aSize, bStart, bSize) {
        return Math.min(aStart + aSize, bStart + bSize) > Math.max(aStart, bStart);
    }

    function resizeTiledLayout(windows, index, edge, dx, dy, boundsWidth, boundsHeight, minSize = 120, gap = 12) {
        const current = windows[index];
        if (!current) return;
        let neighbor;
        let delta;
        if (edge === 'top') {
            neighbor = windows.find((item, i) => i !== index && Math.abs(item.top + item.height + gap - current.top) < 2 && overlaps(item.left, item.width, current.left, current.width));
            delta = Math.max(-(neighbor ? neighbor.height - minSize : current.top), Math.min(current.height - minSize, dy));
            current.top += delta; current.height -= delta;
            if (neighbor) neighbor.height += delta;
        } else if (edge === 'bottom') {
            neighbor = windows.find((item, i) => i !== index && Math.abs(current.top + current.height + gap - item.top) < 2 && overlaps(item.left, item.width, current.left, current.width));
            delta = Math.max(-(current.height - minSize), Math.min(neighbor ? neighbor.height - minSize : boundsHeight - current.top - current.height, dy));
            current.height += delta;
            if (neighbor) { neighbor.top += delta; neighbor.height -= delta; }
        } else if (edge === 'left') {
            neighbor = windows.find((item, i) => i !== index && Math.abs(item.left + item.width + gap - current.left) < 2 && overlaps(item.top, item.height, current.top, current.height));
            delta = Math.max(-(neighbor ? neighbor.width - minSize : current.left), Math.min(current.width - minSize, dx));
            current.left += delta; current.width -= delta;
            if (neighbor) neighbor.width += delta;
        } else if (edge === 'right') {
            neighbor = windows.find((item, i) => i !== index && Math.abs(current.left + current.width + gap - item.left) < 2 && overlaps(item.top, item.height, current.top, current.height));
            delta = Math.max(-(current.width - minSize), Math.min(neighbor ? neighbor.width - minSize : boundsWidth - current.left - current.width, dx));
            current.width += delta;
            if (neighbor) { neighbor.left += delta; neighbor.width -= delta; }
        }
    }

    return {
        createFieldWindowState,
        openField,
        closeField,
        getValueAtPath,
        refreshFieldValues,
        calculatePaneRatio,
        calculateWorkspacePaneRatio,
        createTiledLayout,
        resizeTiledLayout
    };
}));
