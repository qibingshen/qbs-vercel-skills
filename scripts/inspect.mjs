import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { root, selectSkills, validName } from './skills.mjs';
import { checkLinks, skillName, stat } from './integrity.mjs';
import { inspectSkills, labels, site } from './state.mjs';
import { transactionName } from './transaction.mjs';

const [mode, ...args] = process.argv.slice(2);
const json = args.includes('--json');
const scopeLabel = { local: '项目', global: '全局' };
const warnings = [];
const errors = [];

function environment() {
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 22 || (major === 22 && minor < 20)) errors.push('需要 Node.js 22.20 或更新版本');
  if (spawnSync('git', ['--version'], { stdio: 'ignore' }).status !== 0) errors.push('找不到 Git');
  if (process.env.npm_execpath && !existsSync(process.env.npm_execpath)) errors.push('找不到 npm 入口');
  const rules = join(root, 'AGENTS.md');
  const globalRules = join(process.env.CODEX_HOME || join(homedir(), '.codex'), 'AGENTS.md');
  if (!stat(rules)?.isFile()) errors.push('项目缺少 AGENTS.md');
  else if (!stat(globalRules)?.isFile() || !readFileSync(rules).equals(readFileSync(globalRules))) {
    warnings.push('用户级 AGENTS.md 与本仓库不同，请核实授权规则是否已合并');
  }
  if (stat(join(root, 'skills-lock.json'))) warnings.push('根目录存在独立锁文件，安装时会保留且忽略它');
  const personal = join(root, 'skills', 'personal');
  const used = new Set(selectSkills([], { all: true }).map(s => s.name));
  if (existsSync(personal)) {
    for (const file of readdirSync(personal, { recursive: true, withFileTypes: true })) {
      if (file.name !== 'SKILL.md' || !file.isFile()) continue;
      const path = join(file.parentPath, file.name);
      const name = skillName(path);
      if (!name || !validName(name) || used.has(name)) errors.push('个人 Skill 名称无效或冲突：' + path);
      used.add(name);
    }
  }
}

function report(scope, selected) {
  const target = site(scope);
  if (stat(join(target.directory, transactionName))) {
    errors.push(scopeLabel[scope] + '存在运行中或未完成的事务。请确认没有并发安装，再重跑安装命令恢复。');
  }
  const rows = inspectSkills(target, selected);
  const summary = { ready: 0, missing: 0, update: 0, conflict: 0, register: 0 };
  const items = rows.map(row => {
    const { name, type, action, entry, reason, from } = row;
    summary[action]++;
    const register = action === 'ready' && !target.state.skills[name];
    if (register) summary.register++;
    if (action === 'conflict') errors.push(scopeLabel[scope] + ' ' + name + '：' + reason);
    if (mode === 'doctor' && action === 'ready') {
      try {
        checkLinks(row, row.path, dep => join(target.skills, dep));
      } catch (error) { errors.push(scopeLabel[scope] + ' ' + error.message); }
    }
    return { name, type, action, register, source: entry.source, commit: entry.commit, from, reason };
  });
  return { scope, summary, items };
}

function print(result) {
  if (json) return console.log(JSON.stringify(result, null, 2));
  for (const { scope, summary: s, items } of result.reports) {
    const place = scopeLabel[scope];
    if (mode === 'plan') {
      console.log(place + '预览 · 新增 ' + s.missing + '，更新 ' + s.update + '，冲突 ' + s.conflict +
        '，原样保留 ' + s.ready + '（其中首次登记 ' + s.register + '）');
    } else {
      console.log(place + ' · 已匹配 ' + s.ready + '，未安装 ' + s.missing + '，待更新 ' + s.update + '，冲突 ' + s.conflict);
    }
    if (mode !== 'doctor') {
      for (const item of items) {
        const action = mode === 'plan' && item.action === 'missing' ? '将新增' :
          mode === 'plan' && item.register ? '仅登记' : labels[item.action];
        const type = { official: '官方', community: '社区', optional: '可选' }[item.type];
        const version = (item.from && item.from !== item.commit ? item.from.slice(0, 10) + ' → ' : '') +
          item.commit.slice(0, 10);
        console.log('  ' + action + '  ' + type + '  ' + item.name + '  ' + version +
          '  ' + item.source + (item.reason ? ' · ' + item.reason : ''));
      }
    } else {
      const counts = ['official', 'community', 'optional'].map(type => {
        const group = items.filter(item => item.type === type);
        return group.filter(item => item.action === 'ready').length + '/' + group.length;
      });
      console.log('  已匹配/清单 · 官方 ' + counts[0] + '，社区 ' + counts[1] + '，可选 ' + counts[2]);
      for (const item of items.filter(row => row.action === 'update')) {
        console.log('  待更新 ' + item.name + ' · ' + item.reason);
      }
    }
  }
  for (const note of warnings) console.warn('提示：' + note);
  for (const message of errors) console.error('问题：' + message);
  if (mode === 'doctor') console.log(result.ok ? '检查通过。未安装的清单项不算故障。' : '检查未通过，请先处理上述问题。');
  if (mode === 'plan') console.log(result.ok ? '仅预览，未修改文件。' : '存在阻塞项，未修改文件。');
}

const reports = [];
try {
  if (!['plan', 'status', 'doctor'].includes(mode)) throw new Error('请选择 doctor、status 或 plan');
  const keys = args.filter(key => !['--global', '--local', '--json'].includes(key));
  if (args.includes('--global') && args.includes('--local')) throw new Error('只能选择一个安装范围');
  if (mode === 'doctor') environment();
  const selected = selectSkills(keys, { all: !keys.length && mode !== 'plan' });
  const scopes = args.includes('--local') ? ['local'] :
    args.includes('--global') || mode === 'plan' ? ['global'] : ['global', 'local'];
  for (const scope of scopes) reports.push(report(scope, selected));
} catch (error) {
  errors.push(error.message);
}
print({ mode, ok: !errors.length, reports, warnings, errors });
if (errors.length) process.exitCode = 1;
