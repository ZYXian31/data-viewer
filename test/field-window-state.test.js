const test = require('node:test');
const assert = require('node:assert/strict');

const {
    createFieldWindowState,
    openField,
    closeField,
    refreshFieldValues,
    calculatePaneRatio,
    createTiledLayout,
    resizeTiledLayout,
    calculateWorkspacePaneRatio
} = require('../public/field-window-state');

test('opening the same field twice keeps one window and focuses it', () => {
    const state = createFieldWindowState();

    openField(state, 'answer', ['first']);
    const firstZIndex = state.windows[0].zIndex;
    openField(state, 'answer', ['second']);

    assert.equal(state.windows.length, 1);
    assert.deepEqual(state.windows[0].value, ['second']);
    assert.ok(state.windows[0].zIndex > firstZIndex);
});

test('floating windows start in automatic tiled mode', () => {
    assert.equal(createFieldWindowState().layoutMode, 'tiled');
});

test('refreshing a row keeps open paths and resolves nested array fields', () => {
    const state = createFieldWindowState();
    openField(state, 'samples.[0].turns.[1].text', 'old value');

    refreshFieldValues(state, {
        samples: [{ turns: [{ text: 'student' }, { text: 'new teacher value' }] }]
    });

    assert.equal(state.windows.length, 1);
    assert.equal(state.windows[0].value, 'new teacher value');
    assert.equal(state.windows[0].missing, false);
});

test('refreshing marks a missing field without closing its window', () => {
    const state = createFieldWindowState();
    openField(state, 'usage.total_tokens', 3684);

    refreshFieldValues(state, { usage: {} });

    assert.equal(state.windows.length, 1);
    assert.equal(state.windows[0].missing, true);
    assert.equal(state.windows[0].value, undefined);
});

test('closing a field removes only its own window', () => {
    const state = createFieldWindowState();
    openField(state, 'query', 'q');
    openField(state, 'answer', 'a');

    closeField(state, 'query');

    assert.deepEqual(state.windows.map((window) => window.path), ['answer']);
});

test('pane divider can collapse either pane completely', () => {
    assert.equal(calculatePaneRatio(80, 100, 800), 0);
    assert.equal(calculatePaneRatio(900, 100, 800), 1);
});

test('pane divider ratio follows the pointer inside the container', () => {
    assert.equal(calculatePaneRatio(350, 100, 1000), 0.25);
});

test('pane divider uses the workspace width after excluding the AI panel', () => {
    assert.equal(calculateWorkspacePaneRatio(416, 100, 1000, 368), 0.5);
});

test('tiled windows expand to fill the available workspace', () => {
    const layout = createTiledLayout(2, 1000, 600, 12);
    assert.deepEqual(layout, [
        { left: 12, top: 12, width: 482, height: 576 },
        { left: 506, top: 12, width: 482, height: 576 }
    ]);
});

test('resizing a tiled lower window also adjusts the window above it', () => {
    const windows = [
        { left: 12, top: 12, width: 400, height: 250 },
        { left: 12, top: 274, width: 400, height: 250 }
    ];
    resizeTiledLayout(windows, 1, 'top', 0, 40, 800, 600, 120);
    assert.equal(windows[0].height, 290);
    assert.equal(windows[1].top, 314);
    assert.equal(windows[1].height, 210);
});
