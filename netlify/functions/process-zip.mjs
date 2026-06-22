import path from 'path';
import fs from 'fs';
import { spawn } from 'child_process';
import { Readable } from 'stream';
import { fileURLToPath } from 'url';
import Busboy from 'busboy';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.join(__dirname, '..', '..');

function parseMultipart(event) {
  return new Promise((resolve, reject) => {
    const body = event.isBase64Encoded
      ? Buffer.from(event.body, 'base64')
      : Buffer.from(event.body || '', 'utf8');
    const stream = Readable.from(body);
    const busboy = Busboy({ headers: event.headers || {} });
    const chunks = [];

    busboy.on('file', (fieldname, file) => {
      file.on('data', (d) => chunks.push(d));
      file.on('end', () => busboy.emit('done', Buffer.concat(chunks)));
    });
    busboy.on('error', reject);
    busboy.on('done', () => resolve(Buffer.concat(chunks)));
    stream.pipe(busboy);
  });
}

export const handler = async (event, context) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  let zipPath;
  try {
    const zipBuffer = await parseMultipart(event);
    if (!zipBuffer.length) {
      return {
        statusCode: 400,
        body: JSON.stringify({ success: false, error: 'No file uploaded' }),
      };
    }
    zipPath = path.join('/tmp', `email-upload-${Date.now()}.zip`);
    fs.writeFileSync(zipPath, zipBuffer);
  } catch (err) {
    return {
      statusCode: 400,
      body: JSON.stringify({ success: false, error: err.message || 'Invalid upload' }),
    };
  }

  const processScript = path.join(projectRoot, 'scripts', 'process-email.js');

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
      try { fs.unlinkSync(zipPath); } catch (_) {}
      resolve({
        statusCode: 200,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          success: code === 0,
          exitCode: code,
          output: stdout,
          error: stderr,
        }),
      });
    });

    child.on('error', (err) => {
      try { fs.unlinkSync(zipPath); } catch (_) {}
      resolve({
        statusCode: 500,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          success: false,
          error: err.message,
          output: stdout,
          stderr: stderr,
        }),
      });
    });
  });
};
