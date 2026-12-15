import {
  cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { fingerprint, sha256, stat } from './integrity.mjs';
import { lockName, receiptName } from './state.mjs';
import { validName } from './skills.mjs';

export const transactionName = '.qbs-transaction';

function digest(path) {
  const info = stat(path);
  if (!info) return null;
  if (info.isDirectory()) return fingerprint(path, { raw: true });
  if (info.isFile()) return sha256(readFileSync(path));
  throw new Error('拒绝操作链接或特殊文件：' + path);
}

function destination(base, key) {
  if (key === receiptName || key === lockName) return join(base, key);
  if (!validName(key)) throw new Error('无效事务目标：' + key);
  const dir = join(base, 'skills');
  if (stat(dir) && !stat(dir).isDirectory()) throw new Error('安装目录已变更：' + dir);
  return join(dir, key);
}

function dispose(base, dir) {
  if (dirname(resolve(dir)) !== resolve(base) || !stat(dir)?.isDirectory()) throw new Error('无效事务目录');
  // A crash during cleanup must not turn an already committed journal into a rollback.
  const retired = join(base, '.qbs-cleanup-' + randomUUID());
  renameSync(dir, retired);
  try { rmSync(retired, { recursive: true, force: true, maxRetries: 3 }); }
  catch { console.warn('已结束的事务有临时文件待清理：' + retired); }
}

// Keep backups beside the destination so all promotions use same-volume renames.
function undo(base, dir, changes) {
  for (const [i, change] of [...changes.entries()].reverse()) {
    const path = destination(base, change.key);
    const backup = join(dir, 'old-' + i);
    const moved = stat(backup);
    if (moved && digest(backup) !== change.before) throw new Error('备份校验失败：' + backup);
    if (!moved && (change.before !== null || stat(join(dir, 'new-' + i)))) continue;
    const current = digest(path);
    if (current !== null) {
      if (current !== change.after) throw new Error('文件被其他进程修改，保留备份：' + dir);
      renameSync(path, join(dir, 'discard-' + i));
    }
    if (moved) renameSync(backup, path);
  }
}

function live(pid) {
  try { process.kill(pid, 0); return true; }
  catch (error) { return error.code !== 'ESRCH'; }
}

export function recover(base) {
  const dir = join(base, transactionName);
  if (!stat(dir)) return;
  const file = join(dir, 'journal.json');
  if (!stat(dir).isDirectory() || !stat(file)?.isFile()) throw new Error('请检查未识别的事务目录：' + dir);
  const journal = JSON.parse(readFileSync(file, 'utf8'));
  if (journal.version !== 1 || !Number.isSafeInteger(journal.pid) || journal.pid <= 0 ||
      !Array.isArray(journal.changes) || journal.changes.some(c =>
        typeof c.key !== 'string' || (!validName(c.key) && ![lockName, receiptName].includes(c.key)) ||
        (c.before !== null && !/^[a-f0-9]{64}$/.test(c.before)) || !/^[a-f0-9]{64}$/.test(c.after))) {
    throw new Error('事务记录异常，保留现场：' + dir);
  }
  if (live(journal.pid)) throw new Error('另一个安装进程正在运行：' + journal.pid);
  if (stat(join(dir, 'applying')) && !stat(join(dir, 'committed'))) undo(base, dir, journal.changes);
  dispose(base, dir);
  console.log('已处理上次中断的事务，重新检查安装状态。');
}

// No destination changes until every staged copy and every previous fingerprint matches.
export function commitChanges(base, changes, verify) {
  if (!changes.length) return;
  mkdirSync(join(base, 'skills'), { recursive: true });
  const temp = mkdtempSync(join(base, '.qbs-preparing-'));
  const dir = join(base, transactionName);
  const journal = changes.map(({ key, before, after }) => ({ key, before, after }));
  try {
    writeFileSync(join(temp, 'journal.json'), JSON.stringify({ version: 1, pid: process.pid, changes: journal }));
    if (stat(dir)) throw new Error('事务目录已存在，请稍后重试：' + dir);
    renameSync(temp, dir);
  } catch (error) {
    dispose(base, temp);
    throw error;
  }
  let applying = false;
  try {
    for (const [i, c] of changes.entries()) {
      const staged = join(dir, 'new-' + i);
      if (c.source) cpSync(c.source, staged, { recursive: true, force: false, errorOnExist: true });
      else writeFileSync(staged, c.text, { flag: 'wx', mode: 0o600 });
      if (digest(staged) !== c.after) throw new Error('暂存副本已变更：' + c.key);
    }
    writeFileSync(join(dir, 'applying'), '');
    applying = true;
    for (const [i, c] of changes.entries()) {
      const path = destination(base, c.key);
      if (digest(path) !== c.before) throw new Error('目标在安装期间发生变化：' + path);
      if (c.before !== null) renameSync(path, join(dir, 'old-' + i));
      renameSync(join(dir, 'new-' + i), path);
    }
    verify();
    writeFileSync(join(dir, 'committed'), '');
  } catch (error) {
    if (applying) {
      try { undo(base, dir, journal); }
      catch (rollback) { throw new Error(error.message + '。回滚未完成，保留 ' + dir + '：' + rollback.message); }
    }
    dispose(base, dir);
    throw error;
  }
  dispose(base, dir);
}
