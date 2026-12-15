import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, posix } from 'node:path';

export const sha256 = data => createHash('sha256').update(data).digest('hex');
export const stat = file => lstatSync(file, { throwIfNoEntry: false });
export const figmaGuidePath = 'skills/figma-create-new-file/SKILL.md';

// Keep companion files inside the consuming skill, without registering another SKILL.md.
export function resourceFile(resource) {
  return resource.path === figmaGuidePath ? 'figma-create-new-file.md' : 'CONNECTORS.md';
}

function rewrite(bytes, resource, restore = false) {
  const original = resource.path === figmaGuidePath
    ? '(../figma-create-new-file/SKILL.md)' : '(../../CONNECTORS.md)';
  const local = '(./' + resourceFile(resource) + ')';
  const [from, to] = restore ? [local, original] : [original, local];
  const text = bytes.toString('utf8');
  if (text.split(from).length !== 2 || text.includes(to)) throw new Error(resourceFile(resource) + ' 引用异常');
  return Buffer.from(text.replace(from, to));
}

export function addResource(directory, resource, bytes) {
  if (sha256(bytes) !== resource.sha256) throw new Error(resource.path + ' 的内容哈希不一致');
  const file = join(directory, 'SKILL.md');
  const text = rewrite(readFileSync(file), resource);
  writeFileSync(join(directory, resourceFile(resource)), bytes, { flag: 'wx' });
  writeFileSync(file, text);
}

// The raw fingerprint also covers metadata and files ignored by the Vercel v2 hash.
function files(directory, prefix = '', result = [], registering = false) {
  for (const item of readdirSync(directory, { withFileTypes: true })) {
    const path = prefix + item.name;
    if (registering && ['.git', '__pycache__', '__pypackages__', 'metadata.json'].includes(item.name)) {
      throw new Error('已有目录包含锁文件未覆盖的内容：' + path);
    }
    if (item.isDirectory()) files(join(directory, item.name), path + '/', result, registering);
    else if (item.isFile()) result.push(Buffer.from(path));
    else throw new Error('拒绝链接或特殊文件：' + path);
  }
  return result;
}

export function fingerprint(directory, { raw = false, resource, registering = false } = {}) {
  if (!stat(directory)?.isDirectory()) throw new Error('不是普通目录：' + directory);
  const hash = createHash('sha256');
  let checked = false;
  for (const file of files(directory, '', [], registering).sort(Buffer.compare)) {
    const path = file.toString();
    if (!raw && /(^|\/)(?:(?:\.git|__pycache__|__pypackages__)\/|metadata\.json$)/.test(path)) continue;
    let bytes = readFileSync(join(directory, path));
    if (resource && path === resourceFile(resource)) {
      if (sha256(bytes) !== resource.sha256) throw new Error(path + ' 哈希不一致');
      checked = true;
      continue;
    }
    if (resource && path === 'SKILL.md') bytes = rewrite(bytes, resource, true);
    if (!raw && !bytes.includes(0)) {
      bytes = Buffer.from(bytes.toString('latin1').replaceAll('\r\n', '\n'), 'latin1');
    }
    hash.update(file).update('\0' + bytes.length + '\0').update(bytes);
  }
  if (resource && !checked) throw new Error('缺少已锁定的 ' + resourceFile(resource));
  return hash.digest('hex');
}

export const installedHash = (directory, resource) => fingerprint(directory, { resource });

export function skillName(file) {
  const text = readFileSync(file, 'utf8').replace(/^\uFEFF/, '').replaceAll('\r\n', '\n');
  const header = /^---[ \t]*\n([^]*?)\n---[ \t]*(?:\n|$)/.exec(text)?.[1] ?? '';
  const names = [...header.matchAll(/^name:[ \t]*(?:(["'])([^'"\n]+)\1|([^\s#'"]+))[ \t]*(?:#.*)?$/gm)];
  if (names.length === 1) return names[0][2] ?? names[0][3];
}

export function checkContents(skill, directory) {
  if (installedHash(directory, skill.resource) !== skill.entry.computedHash) {
    throw new Error(skill.name + ' 内容与锁文件不一致');
  }
  const name = skillName(join(directory, 'SKILL.md'));
  if (name !== skill.name) throw new Error(skill.name + ' 的 SKILL.md 名称不符');
}

// Validate local Markdown references in the Figma bundle, including nested references.
export function checkLinks(skill, directory, locate) {
  if (skill.entry.source !== 'figma/mcp-server-guide') return;
  for (const file of files(directory)) {
    const path = file.toString();
    if (!path.endsWith('.md')) continue;
    const body = readFileSync(join(directory, path), 'utf8')
      .replace(/^\x60\x60\x60[^]*?^\x60\x60\x60.*$/gm, '').replace(/\x60[^\x60\n]+\x60/g, '');
    for (const [, href] of body.matchAll(/\]\(([^)\s#]+)(?:#[^\s)]*)?\)/g)) {
      if (/^(?:\w+:|\/)/.test(href)) continue;
      const target = posix.normalize(posix.join(skill.name, posix.dirname(path), decodeURIComponent(href)));
      const [name, ...parts] = target.split('/');
      const base = name === skill.name ? directory : skill.dependencies.includes(name) && locate(name);
      if (!base || target.includes('\\') || !stat(join(base, ...parts))) {
        throw new Error(skill.name + '/' + path + ' 引用缺失或未声明：' + href);
      }
    }
  }
}
