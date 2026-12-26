'use strict';

require('dotenv').config();
const express = require('express');
const path = require('node:path');
const fs = require('node:fs/promises');
const routes = require('./routes');

const app = express();
const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 4173);
const apiBase = String(process.env.PRANALA_API_BASE || '/api/admin/npanel/pranala').replace(/\/+$/, '');
const loopback = ['127.0.0.1', '::1', 'localhost'].includes(host);

if (!loopback && !process.env.PRANALA_API_TOKEN) {
  throw new Error('PRANALA_API_TOKEN wajib diatur sebelum server bind ke interface non-loopback.');
}
if (!/^\/[A-Za-z0-9/_-]*$/.test(apiBase) || apiBase.startsWith('//')) {
  throw new Error('PRANALA_API_BASE harus berupa path lokal absolut seperti /api/pranala.');
}

app.disable('x-powered-by');
app.use(express.json({ limit: '6mb' }));
app.get('/health', (_req, res) => res.json({ ok: true, name: 'Pranala', version: '1.10 · 25B' }));
app.use(apiBase, routes);
app.use(express.static(path.join(__dirname, '..', 'public')));
app.use(async (req, res, next) => {
  if (req.method !== 'GET') return next();
  try {
    const template = await fs.readFile(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
    res.type('html').send(template.replace('__PRANALA_API_BASE__', JSON.stringify(apiBase)));
  } catch (error) { next(error); }
});
app.use((error, _req, res, _next) => {
  console.error('[Pranala]', error.message);
  res.status(Number(error.statusCode) || 500).json({ success: false, message: 'Permintaan Pranala gagal diproses' });
});

app.listen(port, host, () => {
  console.log(`Pranala listening at http://${host}:${port} (API ${apiBase}, version 1.10 · 25B)`);
});
