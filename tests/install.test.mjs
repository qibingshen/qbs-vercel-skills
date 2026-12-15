import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { install } from '../scripts/installer.mjs';
import { addResource, checkContents, fingerprint, installedHash, sha256, skillName } from '../scripts/integrity.mjs';
import { root, selectSkills } from '../scripts/skills.mjs';
import { inspectSkills, lockName, receiptName, site } from '../scripts/state.mjs';
import { commitChanges, recover, transactionName } from '../scripts/transaction.mjs';

function fixture(t) {
  const base = mkdtempSync(join(tmpdir(), 'qbs-test-'));
  t.after(() => rmSync(base, { recursive: true, force: true, maxRetries: 3 }));
  const directory = join(base, '.agents');
  mkdirSync(join(directory, 'skills'), { recursive: true });
  return { base, directory, prepare: simulate };
}

function skill(base, name, version = 'a', body = version) {
  const source = join(base, name + '-' + version);
  const bytes = '---\nname: ' + name + '\ndescription: Example\n---\n' + body;
  mkdirSync(source);
  writeFileSync(join(source, 'SKILL.md'), bytes);
  const entry = {
    source: 'example/skills', sourceType: 'github', commit: version.repeat(40),
    skillPath: 'skills/' + name + '/SKILL.md', computedHash: installedHash(source),
  };
  return { name, entry, bytes, source, dependencies: [] };
}

function simulate(scratch, scope, pending) {
  const records = {};
  for (const { name, bytes, entry } of pending) {
    const folder = join(scratch, '.agents', 'skills', name);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, 'SKILL.md'), bytes);
    records[name] = { ...entry, ref: entry.commit };
  }
  return records;
}

test('未知项目副本阻止整批下载，用户根锁不受影响', async t => {
  const ctx = fixture(t);
  const own = join(ctx.directory, 'skills', 'code-review');
  mkdirSync(own);
  writeFileSync(join(own, 'personal.txt'), 'mine');
  const file = join(ctx.base, 'skills-lock.json');
  writeFileSync(file, 'user lock');
  const items = [skill(ctx.base, 'new'), skill(ctx.base, 'code-review')];
  let calls = 0;
  await assert.rejects(install('local', items, { ...ctx, prepare: () => calls++ }), /冲突/);
  assert.equal(calls, 0);
  assert.equal(readFileSync(join(own, 'personal.txt'), 'utf8'), 'mine');
  await install('local', items.slice(0, 1), ctx);
  assert.equal(readFileSync(file, 'utf8'), 'user lock');
});

for (const scope of ['local', 'global']) {
  test(scope + ' 首次安装、复跑、更新、保护本地改动', async t => {
    const ctx = fixture(t);
    const first = skill(ctx.base, 'example');
    const second = skill(ctx.base, 'example', 'b');
    const file = join(ctx.directory, 'skills', first.name, 'SKILL.md');
    await install(scope, [first], ctx);
    await install(scope, [first], { ...ctx, prepare: assert.fail });
    const [preview] = inspectSkills(site(scope, ctx.directory), [second]);
    assert.equal(preview.action, 'update');
    await install(scope, [second], ctx);
    assert.equal(readFileSync(file, 'utf8'), second.bytes);
    writeFileSync(file, 'user edits');
    await assert.rejects(install(scope, [first], ctx), /本地文件已修改/);
    assert.equal(readFileSync(file, 'utf8'), 'user edits');
  });
}

test('全局哈希或来源路径错误时保留旧副本、登记和其他 CLI 记录', async t => {
  const ctx = fixture(t);
  const lock = join(ctx.directory, lockName);
  writeFileSync(lock, JSON.stringify({ version: 3, skills: { untouched: { id: 1 } }, dismissed: ['note'] }));
  const first = skill(ctx.base, 'example');
  const second = skill(ctx.base, 'example', 'b');
  await install('global', [first], ctx);
  const files = [lock, join(ctx.directory, receiptName), join(ctx.directory, 'skills', 'example', 'SKILL.md')];
  const snapshot = () => files.map(f => readFileSync(f, 'utf8'));
  const before = snapshot();
  assert.deepEqual(JSON.parse(before[0]).skills.untouched, { id: 1 });
  assert.deepEqual(JSON.parse(before[0]).dismissed, ['note']);
  await assert.rejects(install('global', [{ ...second, bytes: 'wrong' }], ctx), /内容/);
  await assert.rejects(install('global', [second], { ...ctx, prepare: (...args) => {
    const records = simulate(...args);
    records.example.skillPath = 'wrong/SKILL.md';
    return records;
  } }), /路径/);
  assert.deepEqual(snapshot(), before);
});

test('下载期间手工修改目标时不覆盖', async t => {
  const ctx = fixture(t);
  await install('local', [skill(ctx.base, 'item')], ctx);
  const file = join(ctx.directory, 'skills', 'item', 'SKILL.md');
  await assert.rejects(install('local', [skill(ctx.base, 'item', 'b')], {
    ...ctx, prepare: (...args) => {
      writeFileSync(file, 'changed while downloading');
      return simulate(...args);
    },
  }), /发生变化|修改/);
  assert.equal(readFileSync(file, 'utf8'), 'changed while downloading');
});

test('配套文件分开校验，原始目录哈希可以复原', t => {
  const ctx = fixture(t);
  const example = skill(ctx.base, 'sample', 'a', '[CONNECTORS.md](../../CONNECTORS.md)');
  const bytes = Buffer.from('test doc');
  example.resource = { sha256: sha256(bytes) };
  assert.throws(() => addResource(example.source, example.resource, Buffer.from('wrong')), /哈希/);
  addResource(example.source, example.resource, bytes);
  checkContents(example, example.source);
  writeFileSync(join(example.source, 'CONNECTORS.md'), 'corrupted');
  assert.throws(() => checkContents(example, example.source), /哈希/);
});

test('Figma 流程图说明保留可验证的上游哈希，改动配套文件会触发冲突', t => {
  const ctx = fixture(t);
  const example = skill(ctx.base, 'figma-generate-diagram', 'a',
    '[figma-create-new-file](../figma-create-new-file/SKILL.md)');
  const bytes = Buffer.from('file creation guide');
  const { resource } = selectSkills([example.name]).find(entry => entry.name === example.name);
  example.resource = { ...resource, sha256: sha256(bytes) };
  const folder = join(ctx.directory, 'skills', example.name);
  cpSync(example.source, folder, { recursive: true });
  const inspect = () => inspectSkills(site('local', ctx.directory), [example])[0].action;
  assert.equal(inspect(), 'update');
  addResource(folder, example.resource, bytes);
  assert.equal(inspect(), 'ready');
  assert.ok(readFileSync(join(folder, 'SKILL.md'), 'utf8').includes('(./figma-create-new-file.md)'));
  assert.equal(installedHash(folder, example.resource), example.entry.computedHash);
  writeFileSync(join(folder, 'figma-create-new-file.md'), 'changed');
  assert.equal(inspect(), 'conflict');
});

test('Java 空组不触发下载或登记', async t => {
  const ctx = fixture(t);
  const before = fingerprint(ctx.base, { raw: true });
  await install('local', selectSkills(['java']), { ...ctx, prepare: assert.fail });
  assert.equal(fingerprint(ctx.base, { raw: true }), before);
});

test('已有副本只允许换行差异，不能接管未纳入上游哈希的个人文件', async t => {
  const ctx = fixture(t);
  const old = skill(ctx.base, 'example');
  const folder = join(ctx.directory, 'skills', old.name);
  mkdirSync(folder);
  writeFileSync(join(folder, 'SKILL.md'), old.bytes.replaceAll('\n', '\r\n'));
  const inspect = () => inspectSkills(site('local', ctx.directory), [old])[0].action;
  assert.equal(inspect(), 'ready');
  writeFileSync(join(folder, 'metadata.json'), 'my notes');
  assert.equal(inspect(), 'conflict');
  await assert.rejects(install('local', [old], ctx), /metadata\.json/);
  assert.equal(existsSync(join(ctx.directory, receiptName)), false);
});

test('只从文件开头的元数据读取名称，忽略正文里的示例', t => {
  const ctx = fixture(t);
  const file = join(ctx.base, 'SKILL.md');
  writeFileSync(file, '# Example\n---\nname: example\n---\n');
  assert.equal(skillName(file), undefined);
  writeFileSync(file, '---\nname: "demo-test" # safe comment\n---\nname: other');
  assert.equal(skillName(file), 'demo-test');
});

test('社区可选项声明和锁定来源不一致时拒绝安装，官方分组仍可独立使用', t => {
  const { base } = fixture(t);
  for (const file of ['scripts', 'skills/official', 'skills/community']) {
    cpSync(join(root, file), join(base, file), { recursive: true, filter: path => !path.endsWith('.agents') });
  }
  const file = join(base, 'skills/community/optional.json');
  const optional = JSON.parse(readFileSync(file, 'utf8'));
  optional['spring-boot-engineer'].source = 'example/other-source';
  writeFileSync(file, JSON.stringify(optional));
  for (const key of ['community:spring-boot-engineer', 'community:springboot', 'java']) {
    const result = spawnSync(process.execPath, ['scripts/inspect.mjs', 'plan', '--local', key, '--json'],
      { cwd: base, encoding: 'utf8' });
    assert.equal(result.status, key === 'java' ? 0 : 1);
    const report = JSON.parse(result.stdout);
    if (key !== 'java') assert.match(report.errors.join(), /社区可选项声明与版本锁不一致/);
    else assert.deepEqual(report.reports[0].items, []);
  }
});

test('三个检查命令不写入，区分默认、可选和冲突，并能报告关联资料缺失', t => {
  const { base, directory } = fixture(t);
  for (const file of ['scripts', 'skills/official', 'skills/community', 'AGENTS.md']) {
    cpSync(join(root, file), join(base, file), {
      recursive: true, filter: path => !path.endsWith('.agents'),
    });
  }
  const inspect = (args, code = 0) => {
    const before = fingerprint(base, { raw: true });
    const result = spawnSync(process.execPath, ['scripts/inspect.mjs', ...args, '--json'], {
      cwd: base, env: { ...process.env, USERPROFILE: base, HOME: base }, encoding: 'utf8',
    });
    assert.equal(result.status, code, result.stdout + result.stderr);
    assert.equal(fingerprint(base, { raw: true }), before);
    return JSON.parse(result.stdout);
  };
  const plan = inspect(['plan']).reports[0];
  assert.equal(plan.scope, 'global');
  assert.ok(plan.items.every(row => row.type === 'official' && row.action === 'missing'));
  const deployment = inspect(['status', '--local']).reports[0];
  assert.equal(deployment.scope, 'local');
  assert.ok(deployment.items.some(row => row.type === 'optional'));
  assert.ok(deployment.items.some(row => row.type === 'community'));
  const deps = inspect(['plan', 'figma-add-prototyping']).reports[0].items.map(i => i.name);
  assert.ok(deps.includes('figma-use') && deps.includes('figma-generate-library'));
  assert.equal(new Set(deps).size, deps.length);
  const own = join(directory, 'skills', 'code-review');
  mkdirSync(own);
  writeFileSync(join(own, 'private.txt'), 'personal');
  assert.deepEqual(inspect(['plan', '--local', 'java']).reports[0].items, []);
  assert.equal(inspect(['plan', '--local', 'common'], 1).reports[0].summary.conflict, 1);
  const resource = join(base, 'skills/official/dependencies.json');
  writeFileSync(resource, JSON.stringify({ 'figma-use': ['missing'] }));
  assert.match(inspect(['doctor'], 1).errors.join(), /关联 Skill/);
});

function transaction(ctx) {
  const old = join(ctx.directory, 'skills', 'old');
  mkdirSync(old);
  writeFileSync(join(old, 'file'), 'before');
  const source = skill(ctx.base, 'temp').source;
  const after = fingerprint(source, { raw: true });
  const registry = join(ctx.directory, lockName);
  writeFileSync(registry, 'old registry');
  return [
    { key: 'old', source, before: fingerprint(old, { raw: true }), after },
    { key: 'new', source, before: null, after },
    { key: lockName, before: sha256('old registry'), after: sha256('new registry'), text: 'new registry' },
  ];
}

function checkRestored(dir) {
  assert.equal(readFileSync(join(dir, 'skills', 'old', 'file'), 'utf8'), 'before');
  assert.equal(readFileSync(join(dir, lockName), 'utf8'), 'old registry');
  assert.equal(existsSync(join(dir, 'skills', 'new')), false);
  assert.equal(existsSync(join(dir, transactionName)), false);
}

test('替换后的最终校验失败，撤销整批目录和注册表写入', t => {
  const ctx = fixture(t);
  assert.throws(() => commitChanges(ctx.directory, transaction(ctx), () => {
    throw new Error('test failure');
  }), /test failure/);
  checkRestored(ctx.directory);
});

test('写入后子进程意外退出，下次运行可恢复原目录和记录', t => {
  const ctx = fixture(t);
  const url = new URL('../scripts/transaction.mjs', import.meta.url).href;
  const driver = 'import {commitChanges} from ' + JSON.stringify(url) + ';\n' +
    'commitChanges(process.argv[1], JSON.parse(process.argv[2]), () => process.exit(42));';
  const child = spawnSync(process.execPath, [
    '--input-type=module', '-e', driver, ctx.directory, JSON.stringify(transaction(ctx)),
  ], { encoding: 'utf8' });
  assert.equal(child.status, 42, child.stderr);
  assert.equal(readFileSync(join(ctx.directory, lockName), 'utf8'), 'new registry');
  recover(ctx.directory);
  checkRestored(ctx.directory);
});
