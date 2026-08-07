const express = require('express');
const fs = require('fs');
const readline = require('readline');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const cors = require('cors');
const { ConversationStore } = require('./conversation-store');
const {
  isJsonlFilename,
  parseDeepSeekSseLine,
  buildJsonSystemPrompt,
  normalizeReasoningEffort,
  normalizeDeepSeekModel
} = require('./public/viewer-utils');

const app = express();
const PORT = Number(process.env.PORT) || 8765;
const conversationPath = process.env.DATA_VIEWER_CONVERSATIONS_PATH || path.join(
  os.homedir(), 'Library', 'Application Support', 'data-viewer', 'conversations.json'
);
const conversationStore = new ConversationStore(conversationPath);

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use('/vendor/katex', express.static(path.join(__dirname, 'node_modules', 'katex', 'dist')));
app.use(express.static(path.join(__dirname, 'public')));

// Finder 选中的文件会流式写入本机临时目录，原文件不会被修改。
app.post('/api/open-jsonl', async (req, res) => {
  let filename;
  try {
    filename = decodeURIComponent(req.get('X-File-Name') || '');
  } catch (_) {
    return res.status(400).json({ error: 'Invalid filename encoding' });
  }
  if (!isJsonlFilename(filename)) {
    return res.status(400).json({ error: 'Only .jsonl files are allowed' });
  }

  const uploadDir = path.join(os.tmpdir(), 'data-viewer-jsonl');
  fs.mkdirSync(uploadDir, { recursive: true });
  const targetPath = path.join(uploadDir, `${crypto.randomUUID()}-${path.basename(filename)}`);
  const output = fs.createWriteStream(targetPath, { flags: 'wx' });
  let settled = false;

  const fail = (error) => {
    if (settled) return;
    settled = true;
    output.destroy();
    fs.rm(targetPath, { force: true }, () => {});
    res.status(500).json({ error: error.message });
  };

  req.on('error', fail);
  output.on('error', fail);
  output.on('finish', async () => {
    if (settled) return;
    settled = true;
    try {
      const lineCount = await getLineCount(targetPath);
      const stats = fs.statSync(targetPath);
      res.json({
        path: targetPath,
        filename,
        lineCount,
        size: stats.size,
        sizeFormatted: formatBytes(stats.size)
      });
    } catch (error) {
      fs.rm(targetPath, { force: true }, () => {});
      res.status(400).json({ error: `Unable to read JSONL file: ${error.message}` });
    }
  });
  req.pipe(output);
});

app.post('/api/ai/chat', async (req, res) => {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: '未配置 DEEPSEEK_API_KEY，请在启动服务前设置环境变量'
    });
  }

  const { question, messages = [], thinking = true, reasoningEffort, model } = req.body || {};
  if (typeof question !== 'string' || !question.trim()) {
    return res.status(400).json({ error: '问题不能为空' });
  }

  const systemContent = buildJsonSystemPrompt();
  const validHistory = Array.isArray(messages)
    ? messages.filter((item) => item && ['user', 'assistant'].includes(item.role) && typeof item.content === 'string')
    : [];
  const recentStart = Math.max(0, validHistory.length - 20);
  const safeHistory = validHistory
    .filter((item, index) => item.isJsonContext || index >= recentStart)
    .map(({ role, content }) => ({ role, content }));
  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });

  try {
    const body = {
      model: normalizeDeepSeekModel(model || process.env.DEEPSEEK_MODEL),
      messages: [
        { role: 'system', content: systemContent },
        ...safeHistory,
        { role: 'user', content: question.trim() }
      ],
      stream: true,
      thinking: { type: thinking ? 'enabled' : 'disabled' }
    };
    if (thinking) body.reasoning_effort = normalizeReasoningEffort(reasoningEffort);

    const upstream = await fetch(`${process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com'}/chat/completions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body),
      signal: controller.signal
    });
    if (!upstream.ok) {
      const detail = await upstream.text();
      return res.status(upstream.status).json({ error: `DeepSeek API 请求失败: ${detail.slice(0, 500)}` });
    }

    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('X-Accel-Buffering', 'no');
    const reader = upstream.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        const event = parseDeepSeekSseLine(line.trim());
        if (event) res.write(`${JSON.stringify(event)}\n`);
      }
      if (done) break;
    }
    res.end();
  } catch (error) {
    if (error.name === 'AbortError') return;
    if (res.headersSent) {
      res.write(`${JSON.stringify({ type: 'error', error: error.message })}\n`);
      return res.end();
    }
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/conversations', (req, res) => {
  res.json({ conversations: conversationStore.list(), path: conversationStore.filePath });
});

app.post('/api/conversations', (req, res) => {
  try {
    const saved = conversationStore.upsert(req.body);
    res.status(201).json(saved);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.put('/api/conversations/:id', (req, res) => {
  try {
    const saved = conversationStore.upsert({ ...req.body, id: req.params.id });
    res.json(saved);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.delete('/api/conversations/:id', (req, res) => {
  const deleted = conversationStore.delete(req.params.id);
  if (!deleted) return res.status(404).json({ error: 'Conversation not found' });
  res.json({ success: true });
});

// 获取文件总行数
async function getLineCount(filePath) {
  return new Promise((resolve, reject) => {
    let lineCount = 0;
    const rl = readline.createInterface({
      input: fs.createReadStream(filePath),
      crlfDelay: Infinity
    });

    rl.on('line', () => lineCount++);
    rl.on('close', () => resolve(lineCount));
    rl.on('error', reject);
  });
}

// 按行号读取数据
async function getLineByNumber(filePath, lineNumber) {
  return new Promise((resolve, reject) => {
    let currentLine = 0;
    const rl = readline.createInterface({
      input: fs.createReadStream(filePath),
      crlfDelay: Infinity
    });

    rl.on('line', (line) => {
      currentLine++;
      if (currentLine === lineNumber) {
        rl.close();
        try {
          resolve(JSON.parse(line));
        } catch (e) {
          reject(new Error(`Failed to parse JSON at line ${lineNumber}: ${e.message}`));
        }
      }
    });

    rl.on('close', () => {
      if (currentLine < lineNumber) {
        reject(new Error(`Line ${lineNumber} not found. File has only ${currentLine} lines.`));
      }
    });

    rl.on('error', reject);
  });
}

// 批量读取多行数据
async function getLines(filePath, startLine, endLine) {
  return new Promise((resolve, reject) => {
    let currentLine = 0;
    const lines = [];
    const rl = readline.createInterface({
      input: fs.createReadStream(filePath),
      crlfDelay: Infinity
    });

    rl.on('line', (line) => {
      currentLine++;
      if (currentLine >= startLine && currentLine <= endLine) {
        try {
          lines.push({
            lineNumber: currentLine,
            data: JSON.parse(line)
          });
        } catch (e) {
          lines.push({
            lineNumber: currentLine,
            error: `Parse error: ${e.message}`
          });
        }
      }
      if (currentLine >= endLine) {
        rl.close();
      }
    });

    rl.on('close', () => resolve(lines));
    rl.on('error', reject);
  });
}

// API: 获取文件信息
app.get('/api/file-info', async (req, res) => {
  try {
    const filePath = req.query.path;
    if (!filePath) {
      return res.status(400).json({ error: 'File path is required' });
    }

    const absolutePath = path.resolve(filePath);
    if (!fs.existsSync(absolutePath)) {
      return res.status(404).json({ error: 'File not found' });
    }

    const lineCount = await getLineCount(absolutePath);
    const stats = fs.statSync(absolutePath);

    res.json({
      path: absolutePath,
      lineCount,
      size: stats.size,
      sizeFormatted: formatBytes(stats.size),
      modified: stats.mtime
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// API: 获取指定行的数据
app.get('/api/line/:lineNumber', async (req, res) => {
  try {
    const filePath = req.query.path;
    const lineNumber = parseInt(req.params.lineNumber);

    if (!filePath) {
      return res.status(400).json({ error: 'File path is required' });
    }

    if (isNaN(lineNumber) || lineNumber < 1) {
      return res.status(400).json({ error: 'Invalid line number' });
    }

    const absolutePath = path.resolve(filePath);
    const data = await getLineByNumber(absolutePath, lineNumber);

    res.json({
      lineNumber,
      data
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// API: 批量获取多行数据
app.get('/api/lines', async (req, res) => {
  try {
    const filePath = req.query.path;
    const start = parseInt(req.query.start) || 1;
    const end = parseInt(req.query.end) || start;

    if (!filePath) {
      return res.status(400).json({ error: 'File path is required' });
    }

    const absolutePath = path.resolve(filePath);
    const lines = await getLines(absolutePath, start, end);

    res.json({ lines });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 辅助函数：格式化文件大小
function formatBytes(bytes) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}

// 获取标注文件路径
function getAnnotationFilePath(dataFilePath) {
  const parsed = path.parse(dataFilePath);
  return path.join(parsed.dir, `${parsed.name}.annotations.json`);
}

// 解析标注 key：格式为 `<文件路径>:<行号>`。
// 注意 Windows 路径本身含有盘符冒号（如 D:/...），因此必须按最后一个冒号切分。
function parseAnnotationKey(key) {
  const idx = key.lastIndexOf(':');
  if (idx === -1) {
    return { file: key, line: NaN };
  }
  return {
    file: key.slice(0, idx),
    line: parseInt(key.slice(idx + 1), 10)
  };
}

// 批量获取指定行的原始数据
async function getMultipleLines(filePath, lineNumbers) {
  return new Promise((resolve, reject) => {
    const lineSet = new Set(lineNumbers);
    const results = {};
    let currentLine = 0;

    const rl = readline.createInterface({
      input: fs.createReadStream(filePath),
      crlfDelay: Infinity
    });

    rl.on('line', (line) => {
      currentLine++;
      if (lineSet.has(currentLine)) {
        try {
          results[currentLine] = JSON.parse(line);
        } catch (e) {
          results[currentLine] = { error: `Parse error: ${e.message}` };
        }

        // 如果已经找到所有行，提前结束
        if (Object.keys(results).length === lineSet.size) {
          rl.close();
        }
      }
    });

    rl.on('close', () => resolve(results));
    rl.on('error', reject);
  });
}

// API: 保存标注
app.post('/api/annotations', async (req, res) => {
  try {
    const { filePath, annotations } = req.body;
    if (!filePath || !annotations) {
      return res.status(400).json({ error: 'File path and annotations are required' });
    }

    const annotationPath = getAnnotationFilePath(path.resolve(filePath));
    fs.writeFileSync(annotationPath, JSON.stringify(annotations, null, 2), 'utf8');

    res.json({
      success: true,
      path: annotationPath,
      count: Object.keys(annotations).length
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// API: 读取标注
app.get('/api/annotations', async (req, res) => {
  try {
    const filePath = req.query.path;
    if (!filePath) {
      return res.status(400).json({ error: 'File path is required' });
    }

    const annotationPath = getAnnotationFilePath(path.resolve(filePath));

    if (!fs.existsSync(annotationPath)) {
      return res.json({ annotations: {} });
    }

    const data = fs.readFileSync(annotationPath, 'utf8');
    const annotations = JSON.parse(data);

    res.json({ annotations });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// API: 导出标注为CSV
app.get('/api/export/csv', async (req, res) => {
  try {
    const filePath = req.query.path;
    if (!filePath) {
      return res.status(400).json({ error: 'File path is required' });
    }

    const absolutePath = path.resolve(filePath);
    const annotationPath = getAnnotationFilePath(absolutePath);

    if (!fs.existsSync(annotationPath)) {
      return res.status(404).json({ error: 'No annotations found' });
    }

    const data = fs.readFileSync(annotationPath, 'utf8');
    const annotations = JSON.parse(data);

    // 提取所有行号
    const lineNumbers = Object.keys(annotations).map(key => parseAnnotationKey(key).line);

    // 批量获取原始数据
    const originalData = await getMultipleLines(absolutePath, lineNumbers);

    // 收集所有出现的顶层字段（用于CSV列头）
    const allKeys = new Set(['文件路径', '行号', '标签', '备注', '标注时间']);
    Object.values(originalData).forEach(data => {
      if (data && typeof data === 'object' && !data.error) {
        Object.keys(data).forEach(key => allKeys.add(key));
      }
    });

    // 构建CSV表头
    const headers = Array.from(allKeys);
    const rows = [headers];

    // 构建数据行
    Object.entries(annotations).forEach(([key, value]) => {
      const { file, line: lineNum } = parseAnnotationKey(key);
      const original = originalData[lineNum] || {};

      const row = headers.map(header => {
        // 标注字段
        if (header === '文件路径') return file;
        if (header === '行号') return String(lineNum);
        if (header === '标签') return (value.tags || []).join('; ');
        if (header === '备注') return value.text || '';
        if (header === '标注时间') return value.timestamp || '';

        // 原始数据字段
        if (original[header] !== undefined) {
          const val = original[header];
          // 如果是复杂对象，序列化为JSON
          if (typeof val === 'object' && val !== null) {
            return JSON.stringify(val);
          }
          return String(val);
        }

        return '';
      });

      rows.push(row);
    });

    // 转换为CSV格式
    const csv = rows.map(row =>
      row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(',')
    ).join('\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename=annotations.csv');
    res.send('﻿' + csv); // BOM for Excel
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// API: 导出标注为JSON (JSONL格式)
app.get('/api/export/json', async (req, res) => {
  try {
    const filePath = req.query.path;
    if (!filePath) {
      return res.status(400).json({ error: 'File path is required' });
    }

    const absolutePath = path.resolve(filePath);
    const annotationPath = getAnnotationFilePath(absolutePath);

    if (!fs.existsSync(annotationPath)) {
      return res.status(404).json({ error: 'No annotations found' });
    }

    const data = fs.readFileSync(annotationPath, 'utf8');
    const annotations = JSON.parse(data);

    // 提取所有行号
    const lineNumbers = Object.keys(annotations).map(key => parseAnnotationKey(key).line);

    // 批量获取原始数据
    const originalData = await getMultipleLines(absolutePath, lineNumbers);

    // 构建JSONL格式（每行一个JSON对象）
    const jsonlLines = [];
    Object.entries(annotations).forEach(([key, value]) => {
      const { line: lineNum } = parseAnnotationKey(key);

      const record = {
        annotation_text: value.text || '',
        annotation_tags: value.tags || [],
        annotation_timestamp: value.timestamp || '',
        original_data: originalData[lineNum] || null
      };

      jsonlLines.push(JSON.stringify(record));
    });

    const jsonlContent = jsonlLines.join('\n');

    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename=annotations.jsonl');
    res.send(jsonlContent);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// API: 获取标注统计
app.get('/api/annotations/stats', async (req, res) => {
  try {
    const filePath = req.query.path;
    if (!filePath) {
      return res.status(400).json({ error: 'File path is required' });
    }

    const absolutePath = path.resolve(filePath);
    const annotationPath = getAnnotationFilePath(absolutePath);

    // 获取总行数
    const lineCount = await getLineCount(absolutePath);

    // 读取标注
    let annotations = {};
    if (fs.existsSync(annotationPath)) {
      const data = fs.readFileSync(annotationPath, 'utf8');
      annotations = JSON.parse(data);
    }

    // 统计
    const annotatedLines = new Set();
    const tagStats = {};

    Object.entries(annotations).forEach(([key, value]) => {
      annotatedLines.add(parseAnnotationKey(key).line);

      (value.tags || []).forEach(tag => {
        tagStats[tag] = (tagStats[tag] || 0) + 1;
      });
    });

    res.json({
      totalLines: lineCount,
      annotatedLines: annotatedLines.size,
      unannotatedLines: lineCount - annotatedLines.size,
      progress: ((annotatedLines.size / lineCount) * 100).toFixed(2),
      tagStats,
      annotatedLineNumbers: Array.from(annotatedLines).sort((a, b) => a - b)
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`数据查看服务器运行在 http://localhost:${PORT}`);
});
