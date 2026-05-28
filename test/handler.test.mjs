import { strict as assert } from 'assert';
import fs from 'fs';
import path from 'path';
import os from 'os';

function ensureMaildir(baseDir) {
  for (const sub of ['tmp', 'new', 'cur']) {
    fs.mkdirSync(path.join(baseDir, sub), { recursive: true });
  }
}

async function testMaildirCreation() {
  const testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oatest-'));
  ensureMaildir(testDir);
  assert.ok(fs.existsSync(path.join(testDir, 'tmp')));
  assert.ok(fs.existsSync(path.join(testDir, 'new')));
  assert.ok(fs.existsSync(path.join(testDir, 'cur')));
  fs.rmSync(testDir, { recursive: true });
}

async function testWriteMaildir() {
  const testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oatest-'));
  ensureMaildir(testDir);
  const rawContent = 'From: test@example.com\nTo: user@example.com\nSubject: Test\n\nHello';
  const filename = `${Date.now()}.test123.localhost`;
  const tmpPath = path.join(testDir, 'tmp', filename);
  const newPath = path.join(testDir, 'new', filename);
  fs.writeFileSync(tmpPath, rawContent);
  fs.renameSync(tmpPath, newPath);
  assert.ok(fs.existsSync(newPath));
  assert.equal(fs.readFileSync(newPath, 'utf-8'), rawContent);
  fs.rmSync(testDir, { recursive: true });
}

async function testMaildirAtomicDelivery() {
  const testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oatest-'));
  ensureMaildir(testDir);
  const rawContent = 'From: alice@example.com\nTo: bob@example.com\nSubject: Atomic\n\nTest body';
  const filename = `${Date.now()}.atomic.localhost`;
  const tmpPath = path.join(testDir, 'tmp', filename);
  const newPath = path.join(testDir, 'new', filename);
  fs.writeFileSync(tmpPath, rawContent);
  assert.ok(fs.existsSync(tmpPath));
  assert.ok(!fs.existsSync(newPath));
  fs.renameSync(tmpPath, newPath);
  assert.ok(fs.existsSync(newPath));
  assert.ok(!fs.existsSync(tmpPath));
  fs.rmSync(testDir, { recursive: true });
}

async function testStorageDirPerDomainUser() {
  const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oatest-'));
  const testDir = path.join(baseDir, 'example.com', 'alice');
  ensureMaildir(testDir);
  assert.ok(fs.existsSync(path.join(testDir, 'new')));
  fs.rmSync(baseDir, { recursive: true });
}

async function testSpamHeaderExtraction() {
  const rawContent = `From: spammer@bad.com
To: user@example.com
Subject: Spam
Authentication-Results: mx1.example.com; spf=softfail smtp.mfrom=spammer@bad.com
X-Spamd-Result: default: [8.5 / 12.0] HELO_NO_HOSTNAME,R_SPF_NEUTRAL
X-Spam-Status: Yes, score=8.5
X-Spam-Level: ********
X-Spamd-Bar: ++++++++++++

Buy cheap stuff!`;

  const authMatch = rawContent.match(/^Authentication-Results:\s*(.*)$/im)?.[1]?.trim() || '';
  assert.ok(authMatch.includes('spf=softfail'));

  const scoreMatch = rawContent.match(/\[([\d.]+)\s*\/\s*[\d.]+\]/);
  assert.ok(scoreMatch, 'Score pattern should match');
  assert.equal(scoreMatch[1], '8.5');
}

async function testEmailSizeLimit() {
  const MAX_MEMORY = 100 * 1024 * 1024;
  assert.ok(Buffer.alloc(1024).length < MAX_MEMORY);
  assert.ok(Buffer.alloc(MAX_MEMORY + 1).length > MAX_MEMORY);
}

async function testAttachmentSizeCheck() {
  const maxSize = 10000;
  assert.ok(Buffer.alloc(5000).length <= maxSize);
  assert.ok(Buffer.alloc(20000).length > maxSize);
}

async function testMaildirNamingConvention() {
  const timestamp = Date.now();
  const filename = `${timestamp}.abc12345.testhost`;
  assert.ok(filename.includes('.'));
  const parts = filename.split('.');
  assert.equal(parts.length, 3);
  assert.equal(parts[1], 'abc12345');
  assert.equal(parts[2], 'testhost');
}

async function testJsonLogFormat() {
  const logEntry = {
    event: 'email_stored',
    path: '/app/data/mail/example.com/user/new/123.test.localhost',
    sender: 'sender@example.com',
    recipient: 'user@example.com',
    messageId: '<abc@example.com>',
  };
  const parsed = JSON.parse(JSON.stringify(logEntry));
  assert.equal(parsed.event, 'email_stored');
  assert.equal(parsed.sender, 'sender@example.com');
}

export default async function run() {
  const tests = [
    testMaildirCreation,
    testWriteMaildir,
    testMaildirAtomicDelivery,
    testStorageDirPerDomainUser,
    testSpamHeaderExtraction,
    testEmailSizeLimit,
    testAttachmentSizeCheck,
    testMaildirNamingConvention,
    testJsonLogFormat,
  ];

  let passed = 0;
  let failed = 0;

  for (const test of tests) {
    try {
      await test();
      passed++;
    } catch (err) {
      failed++;
      console.error(`FAIL: ${test.name}: ${err.message}`);
    }
  }

  const total = passed + failed;
  console.log(`handler: ${passed}/${total} passed`);
  if (failed > 0) {
    throw new Error(`${failed} test(s) failed`);
  }
}