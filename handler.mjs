#!/usr/bin/env node

import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { randomUUID } from 'crypto';

const require = createRequire(import.meta.url);
const { simpleParser } = require('mailparser');

const MAX_MEMORY = parseInt(process.env.OA_MAX_EMAIL_SIZE, 10) || 100 * 1024 * 1024;
const STORAGE_DIR = process.env.OA_STORAGE_DIR || '/app/data/mail';
const ATTACHMENT_SIZE_LIMIT = parseInt(process.env.OA_ATTACHMENT_SIZE_LIMIT, 10) || 0;
const WEBHOOK_URL = process.env.OA_WEBHOOK_URL || '';
const WEBHOOK_SECRET = process.env.OA_WEBHOOK_SECRET || '';

let rawBuffer = Buffer.alloc(0);
let exceeded = false;

function ensureMaildir(baseDir) {
  for (const sub of ['tmp', 'new', 'cur']) {
    const dir = path.join(baseDir, sub);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o755 });
    }
  }
}

function writeMaildir(baseDir, rawContent, messageId) {
  ensureMaildir(baseDir);
  const timestamp = Date.now();
  const hostname = process.hostname || 'localhost';
  const uniqueId = randomUUID().slice(0, 8);
  const filename = `${timestamp}.${uniqueId}.${hostname}`;
  const tmpPath = path.join(baseDir, 'tmp', filename);
  const newPath = path.join(baseDir, 'new', filename);

  fs.writeFileSync(tmpPath, rawContent, { mode: 0o644 });
  fs.renameSync(tmpPath, newPath);
  return newPath;
}

function extractRspamdHeaders(parsed, rawContent) {
  let authResults = '';
  if (parsed.headers && parsed.headers.length) {
    for (const header of parsed.headers) {
      if (header.name.toLowerCase() === 'authentication-results') {
        authResults = header.value;
        break;
      }
    }
  }
  if (!authResults) {
    authResults = rawContent.match(/^Authentication-Results:\s*(.*)$/im)?.[1]?.trim() || '';
  }

  const spamStatus = rawContent.match(/^X-Spam-Status:\s*(.*)$/im)?.[1]?.trim() || '';
  const spamLevel = rawContent.match(/^X-Spam-Level:\s*(.*)$/im)?.[1]?.trim() || '';
  const spamdBar = rawContent.match(/^X-Spamd-Bar:\s*(.*)$/im)?.[1]?.trim() || '';
  const spamdResult = rawContent.match(/^X-Spamd-Result:\s*(.*)$/im)?.[1]?.trim() || '';

  let spamScore = 'N/A';
  if (spamdResult) {
    const scoreMatch = spamdResult.match(/\[([\d.]+)\s*\/\s*[\d.]+\]/);
    if (scoreMatch) {
      spamScore = scoreMatch[1];
    } else {
      const statusScore = spamStatus.match(/score=([\d.]+)/);
      if (statusScore) spamScore = statusScore[1];
    }
  }

  return { authResults, spamStatus, spamScore, spamLevel, spamdBar, spamdResult };
}

function findOversizedAttachments(parsed, maxSize) {
  if (!parsed.attachments || parsed.attachments.length === 0) return [];
  const oversized = [];
  for (const att of parsed.attachments) {
    if (att.content.length > maxSize) {
      oversized.push({
        filename: att.filename || 'unknown',
        contentType: att.contentType,
        size: att.content.length,
      });
    }
  }
  return oversized;
}

process.stdin.on('data', (chunk) => {
  if (exceeded) return;
  rawBuffer = Buffer.concat([rawBuffer, chunk]);
  if (rawBuffer.length > MAX_MEMORY) {
    console.error(JSON.stringify({ event: 'email_too_large', size: rawBuffer.length, limit: MAX_MEMORY }));
    exceeded = true;
    process.stdin.destroy();
    process.exit(1);
  }
});

process.stdin.on('end', async () => {
  if (exceeded) return;

  const sender = process.argv[2] || '';
  const recipient = process.argv[3] || '';

  if (!sender || !recipient) {
    console.error(JSON.stringify({ event: 'missing_args', sender, recipient }));
    process.exit(1);
  }

  const rawContent = rawBuffer.toString('utf-8');

  let parsed;
  try {
    parsed = await simpleParser(rawBuffer);
  } catch (err) {
    console.error(JSON.stringify({ event: 'parse_error', error: err.message }));
    process.exit(1);
  }

  const headers = extractRspamdHeaders(parsed, rawContent);

  const messageId = parsed.messageId || crypto.randomUUID();
  const domain = recipient.split('@')[1] || 'unknown';
  const user = recipient.split('@')[0] || 'catchall';

  const oversized = ATTACHMENT_SIZE_LIMIT > 0
    ? findOversizedAttachments(parsed, ATTACHMENT_SIZE_LIMIT)
    : [];

  const maildirBase = path.join(STORAGE_DIR, domain, user);
  let storedPath;
  try {
    storedPath = writeMaildir(maildirBase, rawContent, messageId);
    console.error(JSON.stringify({
      event: 'email_stored',
      path: storedPath,
      sender,
      recipient,
      domain,
      messageId,
      size: rawBuffer.length,
      spamScore: headers.spamScore,
      oversizedAttachmentCount: oversized.length,
    }));
  } catch (err) {
    console.error(JSON.stringify({ event: 'storage_error', error: err.message }));
    process.exit(1);
  }

  if (WEBHOOK_URL) {
    try {
      const { Queue } = await import('bullmq');
      const webhookQueue = new Queue('webhookQueue', { connection: { host: '127.0.0.1', port: 6379 } });

      await webhookQueue.add('deliver', {
        rawContent,
        senderAddress: sender,
        recipientAddress: recipient,
        receivedDomain: domain,
        storedPath,
        oversizedAttachments: oversized,
        spamAnalysis: {
          status: headers.spamStatus,
          score: headers.spamScore,
          level: headers.spamLevel,
          bar: headers.spamdBar,
          result: headers.spamdResult,
          authentication: headers.authResults,
        },
      }, {
        attempts: 5,
        backoff: { type: 'exponential', delay: 2000 },
      });

      await webhookQueue.close();
    } catch (err) {
      console.error(JSON.stringify({ event: 'webhook_queue_failed', error: err.message }));
    }
  }

  process.exit(0);
});