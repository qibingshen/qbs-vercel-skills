import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { figmaGuidePath } from './integrity.mjs';

export { installedHash } from './integrity.mjs';
export const root = join(import.meta.dirname, '..');
export const validName = name => typeof name === 'string' && /^[a-z0-9][a-z0-9._-]*$/.test(name) && !name.endsWith('.');
const sha = /^[0-9a-f]{64}$/;

function read(type, file) {
  return JSON.parse(readFileSync(join(root, 'skills', type, file + '.json'), 'utf8'));
}

function validateEntry(name, entry) {
  if (!validName(name) || entry?.sourceType !== 'github' ||
      !/^[a-z0-9][\w.-]*\/[a-z0-9][\w.-]*$/i.test(entry.source) ||
      !/^[0-9a-f]{40}$/.test(entry.commit) || !sha.test(entry.computedHash) ||
      !/^(?:(?!\.{1,2}\/)[\w.-]+\/)*SKILL\.md$/.test(entry.skillPath) ||
      entry.via !== '.' || Object.keys(entry).some(key =>
        !['commit', 'computedHash', 'skillPath', 'source', 'sourceType', 'via'].includes(key))) {
    throw new Error(name + ' 的来源、路径或版本锁无效');
  }
}

// Match either an entire publisher repository or one qualified skill.
function matches(selectors, entry, name) {
  return selectors.includes(entry.source) || selectors.includes(entry.source + '@' + name);
}

function catalog(type, reserved) {
  const manifest = read(type, 'package');
  const groups = read(type, 'groups');
  const lock = read(type, 'skills-lock');
  const optionalLock = read(type, 'optional');
  const entries = new Map();
  const optional = new Map();
  if (lock.version !== 2 || !Array.isArray(manifest.skills)) throw new Error(type + ' 声明或版本锁无效');
  const selectors = Object.values(groups).flat();
  if (!optionalLock || Array.isArray(optionalLock) || typeof optionalLock !== 'object') {
    throw new Error(type + ' 可选版本锁无效');
  }
  // Community optionals can come from a separate publisher. Keep them out of CLI sync.
  if (type === 'community') {
    const specs = Object.entries(optionalLock).map(([name, entry]) => entry?.source + '@' + name);
    if (!Array.isArray(manifest.optionalSkills) || specs.length !== manifest.optionalSkills.length ||
        specs.some(spec => !manifest.optionalSkills.includes(spec))) {
      throw new Error('社区可选项声明与版本锁不一致');
    }
  }
  for (const [name, entry] of Object.entries(optionalLock)) {
    validateEntry(name, entry);
    if (reserved.has(name) || Object.hasOwn(groups, name)) throw new Error('可选项名称冲突：' + name);
    if (type === 'official' && !matches(selectors, entry, name)) throw new Error('可选项来源未经核对：' + name);
    optional.set(name, { name, entry, type: 'optional', dependencies: [] });
  }
  for (const spec of manifest.skills) {
    const [source, name] = spec.split('@');
    const entry = lock.skills[name];
    validateEntry(name, entry);
    if (reserved.has(name) || entries.has(name) || optional.has(name)) throw new Error('Skill 名称冲突：' + name);
    if (entry.source !== source || spec !== source + '@' + name || !matches(selectors, entry, name)) {
      throw new Error(type + ' 来源、分组或锁文件不一致：' + spec);
    }
    entries.set(name, { name, entry, type, dependencies: [] });
  }
  for (const name of Object.keys(lock.skills)) {
    if (!entries.has(name)) throw new Error(type + ' 存在未声明锁定项：' + name);
  }
  for (const [group, rules] of Object.entries(groups)) {
    const reservedGroup = type === 'official' && group === 'java';
    if (!Array.isArray(rules) || (!rules.length && !reservedGroup) || rules.some(rule =>
      ![...entries.values()].some(({ name, entry }) => matches([rule], entry, name)))) {
      throw new Error(type + ' 分组无效或存在未匹配的选择项：' + group);
    }
  }
  return { entries, groups, optional };
}

function attachDependencies(entries) {
  const resources = read('official', 'resources');
  if (resources.version !== 1) throw new Error('资源清单版本无效');
  for (const item of resources.resources) {
    for (const name of item.skills) {
      const skill = entries.get(name);
      const supported = item.path === figmaGuidePath
        ? item.source === 'figma/mcp-server-guide' && name === 'figma-generate-diagram'
        : item.source === 'anthropics/knowledge-work-plugins' && /^[\w-]+\/CONNECTORS\.md$/.test(item.path) &&
          skill?.entry.skillPath.startsWith(item.path.split('/')[0] + '/skills/');
      if (!skill || skill.resource || skill.entry.source !== item.source ||
          skill.entry.commit !== item.commit || !sha.test(item.sha256) || !supported) {
        throw new Error(name + ' 的配套资料与锁定来源不一致');
      }
      skill.resource = item;
    }
  }
  for (const [name, deps] of Object.entries(read('official', 'dependencies'))) {
    const skill = entries.get(name);
    if (!skill || !Array.isArray(deps) || deps.some(dep =>
      dep === name || entries.get(dep)?.entry.source !== skill.entry.source ||
      entries.get(dep).entry.commit !== skill.entry.commit)) {
      throw new Error('关联 Skill 缺失或版本不一致：' + name);
    }
    skill.dependencies = deps;
  }
}

export function selectSkills(keys = [], { all = false } = {}) {
  const official = catalog('official', new Set());
  attachDependencies(official.entries);
  const prefix = 'community:';
  const community = all || keys.some(key => key.startsWith(prefix))
    ? catalog('community', new Set([...official.entries.keys(), ...official.optional.keys()])) : null;
  const selected = new Map();
  function add(skill) {
    if (selected.has(skill.name)) return;
    selected.set(skill.name, skill);
    for (const dep of skill.dependencies) add(official.entries.get(dep));
  }
  function choose(key) {
    const extra = key.startsWith(prefix);
    const { entries, groups, optional } = extra ? community : official;
    const id = extra ? key.slice(prefix.length) : key;
    if (Object.hasOwn(groups, id)) {
      for (const skill of entries.values()) if (matches(groups[id], skill.entry, skill.name)) add(skill);
    } else if (entries.has(id)) {
      add(entries.get(id));
    } else if (optional.has(id)) {
      add(optional.get(id));
    } else {
      throw new Error('未知的分组或 Skill：' + key);
    }
  }
  if (!keys.length) for (const skill of official.entries.values()) add(skill);
  for (const key of keys) choose(key);
  if (all) {
    for (const skill of community.entries.values()) add(skill);
    for (const skill of official.optional.values()) add(skill);
    for (const skill of community.optional.values()) add(skill);
  }
  return [...selected.values()];
}
