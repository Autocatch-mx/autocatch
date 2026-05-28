import { readdirSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let passed = 0;
let failed = 0;

async function main() {
  const testDir = path.resolve(__dirname);
  const files = readdirSync(testDir)
    .filter(f => f.endsWith('.test.mjs'))
    .sort();

  for (const file of files) {
    try {
      const mod = await import(path.resolve(testDir, file));
      if (typeof mod.default === 'function') {
        await mod.default();
        passed++;
        process.stdout.write('.');
      }
    } catch (err) {
      failed++;
      process.stdout.write('F');
      console.error(`\nFAIL: ${file}\n${err.stack || err.message}`);
    }
  }

  console.log(`\n\n${passed + failed} suites: ${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

main();