// Local, read-only adapter for the name-name worker's content URLs. No player or game state lives here.
import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { extname, relative, resolve, sep } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const project = {
  name: 'dessama',
  title: 'でっさまの夜',
  repo: 'kako-jun/dessama',
  scriptsDirs: { ja: 'content/scripts/ja' },
  fallbackLang: 'ja',
};
const base = '/api/projects/dessama/';
const types = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.ogg': 'audio/ogg' };
const allowedOrigins = new Set(['http://127.0.0.1:7374', 'http://localhost:7374']);
async function scripts(lang) {
  const dir = project.scriptsDirs[lang];
  const members = await readdir(resolve(root, dir), { withFileTypes: true });
  const list = await Promise.all(members.map(async member => {
    const path = dir + '/' + member.name;
    if (member.isDirectory() && dir === project.scriptsDirs[lang]) return scriptsInDirectory(lang, path);
    if (!member.isFile() || extname(path) !== '.md') return [];
    const data = await readFile(resolve(root, path));
    const title = data.toString('utf8').match(/^title: *"([^"]+)"$/m)?.[1] ?? null;
    return [{
      path,
      relPath: relative(project.scriptsDirs[lang], path),
      lang,
      title,
      sha: sha(data),
      size: data.length,
      hidden: member.name.toLowerCase() === 'data.md',
    }];
  }));
  return list.flat();
}
async function scriptsInDirectory(lang, dir) {
  const members = await readdir(resolve(root, dir), { withFileTypes: true });
  const list = await Promise.all(members.map(async member => {
    const path = dir + '/' + member.name;
    if (!member.isFile() || extname(path) !== '.md') return [];
    const data = await readFile(resolve(root, path));
    const title = data.toString('utf8').match(/^title: *"([^"]+)"$/m)?.[1] ?? null;
    return [{
      path,
      relPath: relative(project.scriptsDirs[lang], path),
      lang,
      title,
      sha: sha(data),
      size: data.length,
      hidden: member.name.toLowerCase() === 'data.md',
    }];
  }));
  return list.flat();
}
const sha = data => createHash('sha256').update(data).digest('hex');
const server = createServer(async (req, res) => {
  const json = (body, code = 200) => res.writeHead(code, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
  const origin = req.headers.origin;
  res.setHeader('Vary', 'Origin');
  if (origin) {
    if (!allowedOrigins.has(origin)) return json({ error: 'Origin not allowed' }, 403);
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Headers', 'Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET');
  }
  if (req.method === 'OPTIONS') return res.writeHead(204).end();
  if (req.method !== 'GET') return json({error: 'Read-only local adapter'}, 405);
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    if (path === '/api/projects') return json({ projects: [project] });
    if (path === base + 'scripts') {
      const requestedLang = new URL(req.url, 'http://127.0.0.1').searchParams.get('lang');
      const lang = Object.hasOwn(project.scriptsDirs, requestedLang ?? '')
        ? requestedLang
        : project.fallbackLang;
      return json({ scripts: await scripts(lang) });
    }
    if (!path.startsWith(base)) return json({ error: 'Not found' }, 404);
    const suffix = path.slice(base.length);
    if (suffix.startsWith('contents/content/scripts/')) {
      const name = suffix.slice('contents/'.length);
      const full = resolve(root, name);
      if (!full.startsWith(resolve(root, project.scriptsDirs[project.fallbackLang]) + sep) || extname(full) !== '.md') return json({ error:'Not found' },404);
      const data = await readFile(full);
      return json({ path: name, sha: sha(data), content: data.toString('utf8'), encoding: 'utf-8' });
    }
    if (suffix.startsWith('assets/raw/images/')) {
      const name = 'assets/' + suffix.slice('assets/raw/'.length);
      const full = resolve(root, name);
      const type = types[extname(full)];
      if (!full.startsWith(resolve(root, 'assets/images') + sep) || !type) return json({ error:'Not found' },404);
      const data = await readFile(full);
      return res.writeHead(200, { 'Content-Type': type }).end(data);
    }
    return json({ error: 'Not found' }, 404);
  } catch (e) {
    return json({ error: e.code === 'ENOENT' ? 'Not found' : 'Invalid request' }, e.code === 'ENOENT' ? 404 : 400);
  }
});
server.listen(7375, '127.0.0.1', () => console.log('Local Dessama content: http://127.0.0.1:7375'));
