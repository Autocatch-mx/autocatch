#!/usr/bin/env node
import { Worker } from 'bullmq';
import crypto from 'crypto';
import http from 'http';
import https from 'https';

const WEBHOOK_URL = process.env.OA_WEBHOOK_URL || '';
const WEBHOOK_SECRET = process.env.OA_WEBHOOK_SECRET || '';

if (!WEBHOOK_URL) {
  console.log(JSON.stringify({ event: 'worker_no_webhook_url' }));
  process.exit(0);
}

const worker = new Worker('webhookQueue', async (job) => {
  const payload = JSON.stringify(job.data);
  const parsedUrl = new URL(WEBHOOK_URL);
  const client = parsedUrl.protocol === 'https:' ? https : http;
  const signature = crypto.createHmac('sha256', WEBHOOK_SECRET).update(payload).digest('hex');

  return new Promise((resolve, reject) => {
    const req = client.request({
      hostname: parsedUrl.hostname,
      port: parsedUrl.port || (parsedUrl.protocol === 'https:' ? 443 : 80),
      path: parsedUrl.pathname + parsedUrl.search,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload),
        'X-Signature': signature,
        'User-Agent': 'OpenAutocatch-Worker/1.0',
      },
      timeout: 10000,
    }, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        const statusCode = res.statusCode || 500;
        if (statusCode >= 200 && statusCode < 300) resolve();
        else if (statusCode >= 500) reject(new Error(`Server error: ${statusCode}`));
        else reject(new Error(`Client error: ${statusCode}`));
      });
    });

    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('Timeout')); });
    req.write(payload);
    req.end();
  });
}, { connection: { host: '127.0.0.1', port: 6379 } });

worker.on('completed', (job) => {
  console.log(JSON.stringify({ event: 'webhook_delivered', jobId: job.id }));
});

worker.on('failed', (job, err) => {
  console.error(JSON.stringify({ event: 'webhook_worker_failed', jobId: job?.id, error: err.message }));
});

process.on('SIGINT', () => worker.close().then(() => process.exit(0)));
process.on('SIGTERM', () => worker.close().then(() => process.exit(0)));