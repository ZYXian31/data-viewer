const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const publicDir = path.join(__dirname, '..', 'public');
const appSource = fs.readFileSync(path.join(publicDir, 'app.js'), 'utf8');
const styles = fs.readFileSync(path.join(publicDir, 'styles.css'), 'utf8');

test('AI send button stays an icon after streaming finishes', () => {
    assert.doesNotMatch(appSource, /sendAiBtn\.textContent\s*=\s*['"]发送['"]/);
    assert.match(appSource, /sendAiBtn\.textContent\s*=\s*['"]↑['"]/);
});

test('AI composer reflows its controls instead of overflowing a narrow panel', () => {
    assert.match(styles, /\.ai-composer-footer\s*\{[^}]*flex-wrap:\s*wrap/s);
    assert.match(styles, /@container\s+ai-panel\s*\(max-width:\s*300px\)/);
});

test('rendered assistant markdown does not preserve HTML source whitespace', () => {
    assert.match(styles, /\.ai-message\.assistant\s*\{[^}]*white-space:\s*normal/s);
    assert.match(styles, /\.ai-answer\s*\{[^}]*white-space:\s*normal/s);
});

test('the global palette uses the same warm theme as the AI panel', () => {
    assert.match(styles, /--bg-primary:\s*#f5f0df/);
    assert.match(styles, /--accent-color:\s*#c77958/);
});

test('markdown field windows run KaTeX after rendering their HTML', () => {
    assert.match(
        appSource,
        /content\.innerHTML\s*=\s*ViewerUtils\.renderMarkdown\(value\);\s*typesetMathContent\(content\);/s
    );
});
