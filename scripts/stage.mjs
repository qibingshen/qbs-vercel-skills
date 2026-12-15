import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join, posix, resolve } from 'node:path';
import { addResource, checkContents } from './integrity.mjs';
import { assertRecord, lockName } from './state.mjs';

// Limit Git's checkout to locked directories when the CLI fetches a large monorepo.
// Only the child process sees the template and filter. A root skill needs a full checkout.
function configureCheckout(env, scratch, items) {
  const large = items.some(({ entry }) => [
    'vercel/next.js', 'reactjs/react.dev', 'github/awesome-copilot', 'affaan-m/ecc', 'jeffallan/claude-skills',
  ].includes(entry.source.toLowerCase()));
  if (large || items.some(item => item.name === 'huashu-design')) {
    env.SKILLS_CLONE_TIMEOUT_MS ??= String(30 * 60 * 1000);
  }
  if (!large || items.some(item => item.entry.skillPath === 'SKILL.md')) return;
  const paths = items.map(({ entry }) => '/' + posix.dirname(entry.skillPath) + '/');
  const template = mkdtempSync(join(scratch, 'git-template-'));
  mkdirSync(join(template, 'info'));
  writeFileSync(join(template, 'info', 'sparse-checkout'), paths.join('\n') + '\n');
  env.GIT_TEMPLATE_DIR = template;
  let i = Number(env.GIT_CONFIG_COUNT ?? 0);
  for (const [key, value] of [
    ['core.sparseCheckout', 'true'], ['core.sparseCheckoutCone', 'false'],
    ['remote.origin.promisor', 'true'], ['remote.origin.partialclonefilter', 'blob:none'],
  ]) {
    env['GIT_CONFIG_KEY_' + i] = key;
    env['GIT_CONFIG_VALUE_' + i++] = value;
  }
  env.GIT_CONFIG_COUNT = String(i);
}

function cli(scratch, args, items) {
  if (!process.env.npm_execpath) throw new Error('请用 npm run 执行安装命令');
  const env = {
    ...process.env, HOME: scratch, USERPROFILE: scratch, AGENTS_HOME: join(scratch, '.agents'),
    CODEX_HOME: join(scratch, '.codex'), XDG_CONFIG_HOME: join(scratch, '.config'),
    XDG_DATA_HOME: join(scratch, '.local'), DISABLE_TELEMETRY: '1', GIT_TERMINAL_PROMPT: '0',
    npm_config_ignore_scripts: 'true',
  };
  configureCheckout(env, scratch, items);
  const home = execFileSync(process.execPath, ['-p', "require('node:os').homedir()"], { env, encoding: 'utf8' });
  if (resolve(home.trim()) !== resolve(scratch)) throw new Error('无法隔离安装目录，已停止');
  execFileSync(process.execPath, [
    process.env.npm_execpath, 'exec', '--yes', '--package=skills@1.11.0', '--',
    'skills', ...args, '--no-config', '--no-telemetry',
  ], { cwd: scratch, stdio: 'inherit', env });
}

async function download(resource) {
  const url = 'https://raw.githubusercontent.com/' + resource.source + '/' + resource.commit + '/' + resource.path;
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error('配套资料下载失败 HTTP ' + response.status + '：' + resource.path);
  return Buffer.from(await response.arrayBuffer());
}

// The CLI only sees a disposable project/profile. It never writes the live global registry.
export async function stage(scratch, scope, pending) {
  const batches = Map.groupBy(pending, ({ entry }) => entry.source + '@' + entry.commit);
  mkdirSync(join(scratch, '.agents'), { recursive: true });
  let records;
  if (scope === 'global') {
    for (const [source, items] of batches) {
      const names = items.map(item => item.name);
      console.log('暂存 ' + source + ' · ' + names.join(', '));
      const discovery = items.some(item => /^(workflow-skills|plugin\/skills)\//.test(item.entry.skillPath))
        ? ['--full-depth'] : [];
      cli(scratch, ['add', source, '-s', ...names, ...discovery, '-a', 'codex', '-g', '-y', '--quiet'], items);
    }
    const lock = JSON.parse(readFileSync(join(scratch, '.agents', lockName), 'utf8'));
    if (lock.version !== 3) throw new Error('CLI 全局记录版本不兼容');
    records = lock.skills;
  } else {
    const skills = Object.fromEntries(pending.map(({ name, entry }) => [name, entry]));
    writeFileSync(join(scratch, 'skills-lock.json'), JSON.stringify({ skills, version: 2 }), { flag: 'wx' });
    cli(scratch, ['install', '--frozen-lockfile', '-a', 'codex'], pending);
  }
  const resources = new Map();
  for (const skill of pending) {
    const { name, resource } = skill;
    const directory = join(scratch, '.agents', 'skills', name);
    if (scope === 'global') assertRecord(records[name], skill.entry);
    checkContents({ ...skill, resource: undefined }, directory);
    if (resource) {
      if (!resources.has(resource.sha256)) resources.set(resource.sha256, await download(resource));
      addResource(directory, resource, resources.get(resource.sha256));
    }
  }
  return records;
}
