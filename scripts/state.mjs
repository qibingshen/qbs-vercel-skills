import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { root } from './skills.mjs';
import { checkContents, fingerprint, installedHash, resourceFile, stat } from './integrity.mjs';

export const receiptName = '.qbs-skills.json';
export const lockName = '.skill-lock.json';
export const labels = { ready: '已匹配', missing: '未安装', update: '待更新', conflict: '冲突' };

export function readState(file) {
  const info = stat(file);
  if (!info) return;
  if (!info.isFile()) throw new Error('拒绝使用链接或特殊文件：' + file);
  return readFileSync(file, 'utf8');
}

function ledger(text, version, name) {
  const data = text === undefined ? { version, skills: {} } : JSON.parse(text);
  if (data.version !== version || !data.skills || Array.isArray(data.skills) || typeof data.skills !== 'object') {
    throw new Error(name + ' 格式异常，未进行写入');
  }
  return data;
}

export function site(scope, directory = join(scope === 'global' ? homedir() : root, '.agents')) {
  const skills = join(directory, 'skills');
  for (const path of [directory, skills]) {
    if (stat(path) && !stat(path).isDirectory()) throw new Error('拒绝使用链接或非目录：' + path);
  }
  const stateText = readState(join(directory, receiptName));
  const lockText = scope === 'global' ? readState(join(directory, lockName)) : undefined;
  return {
    scope, directory, skills, stateText, lockText,
    state: ledger(stateText, 1, receiptName),
    lock: ledger(lockText, 3, lockName),
  };
}

export function assertRecord(record, entry) {
  if (record?.sourceType !== 'github' || record.source?.toLowerCase() !== entry.source.toLowerCase() ||
      record.skillPath !== entry.skillPath || record.ref !== entry.commit || record.commit !== entry.commit) {
    throw new Error('全局来源、路径或提交与版本记录不符');
  }
}

export function receipt(skill, raw) {
  const { source, commit, skillPath, computedHash } = skill.entry;
  return { source, commit, skillPath, computedHash, raw, resource: skill.resource?.sha256 };
}

function inspect(target, skill, path) {
  const { name, entry, resource } = skill;
  const previous = target.state.skills[name];
  const record = target.lock.skills[name];
  if (previous && previous.source !== entry.source) throw new Error('受管副本来自其他来源');
  if (record && (record.sourceType !== 'github' || record.source?.toLowerCase() !== entry.source.toLowerCase())) {
    throw new Error('全局同名记录来自其他来源');
  }
  if (!stat(path)) return { action: 'missing' };
  if (target.scope === 'global') assertRecord(record, previous ?? entry);
  const raw = fingerprint(path, { raw: true, registering: !previous });
  if (previous) {
    if (previous.raw !== raw) throw new Error('本地文件已修改');
    if (previous.commit !== entry.commit || previous.skillPath !== entry.skillPath ||
        previous.computedHash !== entry.computedHash || previous.resource !== resource?.sha256) {
      const reason = previous.commit === entry.commit ? '同一提交的路径、内容哈希或配套资料已变更' : '锁定版本已变更';
      return { action: 'update', raw, from: previous.commit, reason };
    }
  }
  // Never overwrite a pre-existing unknown directory. Exact matches can be registered in place.
  if (resource && !previous && !stat(join(path, resourceFile(resource))) &&
      installedHash(path) === entry.computedHash) {
    return { action: 'update', raw, from: entry.commit, reason: '补齐配套资料' };
  }
  checkContents(skill, path);
  return { action: 'ready', raw };
}

export function inspectSkills(target, skills) {
  return skills.map(skill => {
    const path = join(target.skills, skill.name);
    try {
      return { ...skill, path, ...inspect(target, skill, path) };
    } catch (error) {
      return { ...skill, path, action: 'conflict', reason: error.message };
    }
  });
}
