'use strict';

const express = require('express');
const fs = require('node:fs/promises');
const path = require('node:path');
const { timingSafeEqual } = require('node:crypto');
const { workspaceRoot, resolveWorkspacePath, isWithinWorkspace } = require('./workspaceAdapter');
const { injectPranalaIdentity, PRANALA_VERSION } = require('./identity');

const router = express.Router();
const MAX_STATE_BYTES = 5 * 1024 * 1024;

function stateFile() {
  return path.resolve(process.env.PRANALA_STATE_FILE || path.join(__dirname, '..', 'data', 'state.json'));
}

function readToken(value) {
  const supplied = String(value || '').replace(/^Bearer\s+/i, '');
  const expected = String(process.env.PRANALA_API_TOKEN || '');
  if (!expected) return true;
  const left = Buffer.from(supplied);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

router.use((req, res, next) => {
  if (!readToken(req.get('authorization') || req.get('x-pranala-token'))) {
    return res.status(401).json({ success: false, message: 'Unauthorized' });
  }
  next();
});

router.get('/config', (req, res) => {
  const model = String(process.env.PRANALA_MODEL || 'gpt-4o-mini').trim();
  res.json({ success: true, model, modelLabel: `Pranala ${model} ${PRANALA_VERSION}`, version: PRANALA_VERSION });
});

router.get('/state', async (req, res, next) => {
  try {
    const value = JSON.parse(await fs.readFile(stateFile(), 'utf8'));
    return res.json({ success: true, state: value });
  } catch (error) {
    if (error.code === 'ENOENT') return res.json({ success: true, state: {} });
    next(error);
  }
});

router.put('/state', async (req, res, next) => {
  try {
    const serialized = JSON.stringify(req.body || {});
    if (Buffer.byteLength(serialized) > MAX_STATE_BYTES) return res.status(413).json({ success: false, message: 'State terlalu besar' });
    const file = stateFile();
    await fs.mkdir(path.dirname(file), { recursive: true });
    const temp = `${file}.${process.pid}.tmp`;
    await fs.writeFile(temp, serialized, { mode: 0o600 });
    await fs.rename(temp, file);
    return res.json({ success: true });
  } catch (error) { next(error); }
});

router.delete('/state', async (req, res, next) => {
  try {
    if (req.query.scope === 'all') {
      await fs.rm(stateFile(), { force: true });
    } else {
      let state = {};
      try { state = JSON.parse(await fs.readFile(stateFile(), 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
      if (req.query.scope === 'chats') delete state.chats;
      const file = stateFile();
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, JSON.stringify(state), { mode: 0o600 });
    }
    return res.json({ success: true });
  } catch (error) { next(error); }
});

router.get('/prd-file', async (req, res, next) => {
  try {
    const { root, resolved } = resolveWorkspacePath(req.query.path, { workspaceRoot: process.env.PRANALA_WORKSPACE_ROOT || process.cwd() });
    if (path.extname(resolved).toLowerCase() !== '.md') return res.status(403).json({ ok: false, error: 'Hanya file .md yang diizinkan' });
    const real = await fs.realpath(resolved);
    if (real !== root && !real.startsWith(root + path.sep)) return res.status(403).json({ ok: false, error: 'Path di luar folder kerja ditolak' });
    const stat = await fs.stat(real);
    if (!stat.isFile()) return res.status(404).json({ ok: false, error: 'File tidak ditemukan' });
    return res.json({ ok: true, path: real, content: await fs.readFile(real, 'utf8') });
  } catch (error) {
    if (error.code === 'ENOENT') return res.status(404).json({ ok: false, error: 'File tidak ditemukan' });
    if (error.statusCode) return res.status(error.statusCode).json({ ok: false, error: error.message });
    next(error);
  }
});

router.post('/agent-path', async (req, res) => {
  const root = workspaceRoot({ workspaceRoot: process.env.PRANALA_WORKSPACE_ROOT || process.cwd() });
  const configured = String(process.env.PRANALA_ALLOWED_WORKSPACES || '').split(path.delimiter).filter(Boolean).map((entry) => path.resolve(entry));
  const allowed = configured.length ? configured : [root];
  const folder = path.resolve(String(req.body && req.body.folder || root));
  if (!allowed.some((entry) => isWithinWorkspace(folder, { workspaceRoot: entry }))) {
    return res.status(403).json({ ok: false, error: 'Folder kerja di luar daftar yang diizinkan' });
  }
  try {
    const real = await fs.realpath(folder);
    const stat = await fs.stat(real);
    if (!stat.isDirectory() || !allowed.some((entry) => isWithinWorkspace(real, { workspaceRoot: entry }))) {
      return res.status(403).json({ ok: false, error: 'Folder kerja tidak valid' });
    }
    return res.json({ ok: true, folder: real, allowedFolders: allowed });
  } catch (_) { return res.status(404).json({ ok: false, error: 'Folder kerja tidak ditemukan' }); }
});

router.post('/chat', async (req, res, next) => {
  try {
    const base = String(process.env.PRANALA_PROVIDER_BASE || '').trim().replace(/\/+$/, '');
    const key = String(process.env.PRANALA_API_KEY || '').trim();
    const model = String(req.body && req.body.model || process.env.PRANALA_MODEL || '').trim();
    if (!base || !key || !model) return res.status(503).json({ success: false, message: 'Provider belum dikonfigurasi' });
    const messages = Array.isArray(req.body && req.body.messages) ? req.body.messages : [];
    const safeMessages = messages.filter((item) => item && ['user', 'assistant'].includes(item.role)).map((item) => ({ role: item.role, content: String(item.content || '').slice(0, 100000) }));
    if (!safeMessages.some((item) => item.role === 'user')) return res.status(400).json({ success: false, message: 'Pesan pengguna wajib diisi' });
    const response = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages: injectPranalaIdentity(safeMessages), temperature: Number(req.body.temperature) || 0.7 }),
      signal: AbortSignal.timeout(120000),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) return res.status(response.status).json({ success: false, message: payload.error && payload.error.message || 'Provider request gagal' });
    return res.json({ success: true, choices: payload.choices || [], usage: payload.usage || null });
  } catch (error) { next(error); }
});

module.exports = router;
