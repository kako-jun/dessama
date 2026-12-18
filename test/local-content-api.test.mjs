import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';

const origin = 'http://127.0.0.1:7375';

async function portIsAvailable() {
  const server = createServer();
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(7375, '127.0.0.1', resolve);
    });
    return true;
  } catch (error) {
    if (error.code === 'EADDRINUSE') return false;
    throw error;
  } finally {
    if (server.listening) await new Promise(resolve => server.close(resolve));
  }
}

test('local content API uses the Japanese language directory for listing and reads', async t => {
  if (!(await portIsAvailable())) {
    t.skip('127.0.0.1:7375 is already occupied; local content API test skipped');
    return;
  }

  const child = spawn(process.execPath, ['scripts/local-content-api.mjs'], {
    cwd: new URL('..', import.meta.url),
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stderr = '';
  child.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk; });

  try {
    let ready = false;
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      if (child.exitCode !== null) throw new Error(`API exited before becoming ready: ${stderr}`);
      try {
        const response = await fetch(`${origin}/api/projects`);
        if (response.ok) {
          ready = true;
          break;
        }
      } catch {
        // The child has not begun listening yet.
      }
      await delay(50);
    }
    assert.equal(ready, true, `API did not become ready within 5s: ${stderr}`);

    const projectResponse = await fetch(`${origin}/api/projects`);
    assert.equal(projectResponse.status, 200);
    const { projects } = await projectResponse.json();
    assert.deepEqual(projects[0].scriptsDirs, { ja: 'content/scripts/ja' });
    assert.equal(projects[0].fallbackLang, 'ja');
    assert.equal(Object.hasOwn(projects[0], 'scriptsDir'), false);

    const listingResponse = await fetch(`${origin}/api/projects/dessama/scripts?lang=ja`);
    assert.equal(listingResponse.status, 200);
    const { scripts } = await listingResponse.json();
    assert.deepEqual(
      scripts.map(({ lang, relPath }) => ({ lang, relPath })).sort((a, b) => a.relPath.localeCompare(b.relPath)),
      [
        { lang: 'ja', relPath: 'main/corridor.md' },
        { lang: 'ja', relPath: 'main/prologue.md' },
        { lang: 'ja', relPath: 'script.md' },
      ],
    );

    const fallbackResponse = await fetch(`${origin}/api/projects/dessama/scripts?lang=en`);
    assert.equal(fallbackResponse.status, 200);
    const fallback = await fallbackResponse.json();
    assert.ok(fallback.scripts.length > 0);
    assert.ok(fallback.scripts.every(script => script.lang === 'ja'));

    const contentPath = '/api/projects/dessama/contents/content/scripts/ja/script.md';
    const contentResponse = await fetch(`${origin}${contentPath}`);
    assert.equal(contentResponse.status, 200);
    const content = await contentResponse.json();
    assert.match(content.content, /## hub: 本編/);
    assert.equal(content.path, 'content/scripts/ja/script.md');

    assert.equal((await fetch(`${origin}/api/projects/dessama/contents/content/scripts/script.md`)).status, 404);
    assert.equal((await fetch(`${origin}/api/projects/dessama/contents/content/scripts/ja/%2e%2e%2fscript.md`)).status, 404);
  } finally {
    if (child.exitCode === null) {
      child.kill('SIGTERM');
      const stopDeadline = Date.now() + 2000;
      while (child.exitCode === null && child.signalCode === null && Date.now() < stopDeadline) {
        await delay(25);
      }
      if (child.exitCode === null && child.signalCode === null) {
        child.kill('SIGKILL');
        const killDeadline = Date.now() + 2000;
        while (child.exitCode === null && child.signalCode === null && Date.now() < killDeadline) {
          await delay(25);
        }
      }
    }
  }
});
