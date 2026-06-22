#!/usr/bin/env node

import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.join(__dirname, '..');
const publicDir = path.join(projectRoot, 'public');

const app = express();
app.use(express.json());

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, os.tmpdir()),
  filename: (req, file, cb) => cb(null, `email-upload-${Date.now()}.zip`),
});
const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!file.originalname.toLowerCase().endsWith('.zip')) {
      return cb(new Error('Only .zip files are allowed'));
    }
    cb(null, true);
  },
});

app.use(express.static(publicDir));

app.post('/api/process-zip', upload.single('zip'), async (req, res) => {
  const file = req.file;
  if (!file) {
    return res.status(400).json({ success: false, error: 'No file uploaded' });
  }

  const processScript = path.join(projectRoot, 'scripts', 'process-email.js');
  const zipPath = file.path;

  return new Promise((resolve) => {
    const child = spawn('node', [processScript, zipPath], {
      cwd: projectRoot,
      env: { ...process.env, FORCE_COLOR: '0' },
    });

    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d.toString(); });
    child.stderr.on('data', (d) => { stderr += d.toString(); });

    child.on('close', (code) => {
      try {
        fs.unlinkSync(zipPath);
      } catch (_) {}

      if (!res.headersSent) {
        res.json({
          success: code === 0,
          exitCode: code,
          output: stdout,
          error: stderr,
        });
      }
      resolve();
    });

    child.on('error', (err) => {
      try {
        fs.unlinkSync(zipPath);
      } catch (_) {}
      if (!res.headersSent) {
        res.status(500).json({
          success: false,
          error: err.message,
          output: stdout,
          stderr: stderr,
        });
      }
      resolve();
    });
  });
});

const PORT = process.env.PORT || 3333;
app.listen(PORT, () => {
  console.log(`Email processor UI: http://localhost:${PORT}`);
});
