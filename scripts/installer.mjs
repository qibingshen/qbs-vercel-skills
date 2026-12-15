import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkContents, checkLinks, fingerprint, sha256 } from './integrity.mjs';
import { selectSkills } from './skills.mjs';
import { assertRecord, inspectSkills, lockName, receipt, receiptName, site } from './state.mjs';
import { commitChanges, recover } from './transaction.mjs';
import { stage } from './stage.mjs';

function metadata(key, before, data) {
  const text = JSON.stringify(data, null, 2) + '\n';
  return { key, text, before: before === undefined ? null : sha256(before), after: sha256(text) };
}

function rejectConflicts(rows) {
  const issues = rows.filter(row => row.action === 'conflict');
  if (issues.length) throw new Error('检测到冲突，整批停止。请先备份并移开冲突目录或恢复受管版本。\n' +
    issues.map(row => row.path + ' · ' + row.reason).join('\n'));
}

export async function install(scope, selection, { directory, prepare = stage } = {}) {
  if (!selection.length) {
    console.log('当前分组暂无已收录的原厂 Skill，未修改安装。Spring Boot 社区组选 community:springboot，通用审查和测试规划选 common。');
    return;
  }
  const initial = site(scope, directory);
  recover(initial.directory);
  const target = site(scope, directory);
  const rows = inspectSkills(target, selection);
  rejectConflicts(rows);
  const pending = rows.filter(row => row.action !== 'ready');
  const scratch = pending.length ? mkdtempSync(join(tmpdir(), 'qbs-stage-')) : null;
  try {
    const records = scratch ? await prepare(scratch, scope, pending) : null;
    const changes = [];
    const staged = new Map();
    for (const row of pending) {
      const { name, entry } = row;
      const source = join(scratch, '.agents', 'skills', name);
      checkContents(row, source);
      staged.set(name, source);
      const after = fingerprint(source, { raw: true });
      changes.push({ key: name, source, before: row.raw ?? null, after });
      target.state.skills[name] = receipt(row, after);
      if (scope === 'global') {
        assertRecord(records[name], entry);
        const installedAt = target.lock.skills[name]?.installedAt ?? records[name].installedAt;
        target.lock.skills[name] = { ...records[name], installedAt };
      }
    }

    const locate = name => staged.get(name) ?? join(target.skills, name);
    for (const row of rows) {
      checkLinks(row, locate(row.name), locate);
      if (!target.state.skills[row.name]) target.state.skills[row.name] = receipt(row, row.raw);
    }
    // Re-check user files and registry after downloads, before making the first change.
    const latest = site(scope, directory);
    if (latest.lockText !== target.lockText || latest.stateText !== target.stateText) {
      throw new Error('安装记录已被其他进程修改，请重新预览');
    }
    if (JSON.stringify(latest.state) !== JSON.stringify(target.state)) {
      changes.push(metadata(receiptName, target.stateText, target.state));
    }
    if (pending.length && scope === 'global') changes.push(metadata(lockName, target.lockText, target.lock));
    commitChanges(target.directory, changes, () => {
      const verified = inspectSkills(site(scope, directory), selection);
      rejectConflicts(verified);
      if (verified.some(row => row.action !== 'ready')) throw new Error('安装后校验失败');
    });
    console.log((scope === 'global' ? '全局' : '项目') + '校验通过 ' + rows.length +
      ' 项，安装或更新 ' + pending.length + ' 项。');
  } finally {
    if (scratch) rmSync(scratch, { recursive: true, force: true, maxRetries: 3 });
  }
}

export async function main(scope) {
  try {
    await install(scope, selectSkills(process.argv.slice(2)));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
