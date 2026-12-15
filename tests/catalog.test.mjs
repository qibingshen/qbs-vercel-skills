import assert from 'node:assert/strict';
import test from 'node:test';
import { selectSkills } from '../scripts/skills.mjs';
import root from '../package.json' with { type: 'json' };
import official from '../skills/official/package.json' with { type: 'json' };
import community from '../skills/community/package.json' with { type: 'json' };
import groups from '../skills/official/groups.json' with { type: 'json' };
import optional from '../skills/official/optional.json' with { type: 'json' };
import officialLock from '../skills/official/skills-lock.json' with { type: 'json' };
import communityLock from '../skills/community/skills-lock.json' with { type: 'json' };
import communityOptional from '../skills/community/optional.json' with { type: 'json' };

const names = (...keys) => selectSkills(keys).map(skill => skill.name).sort();
const figma = [
  'figma-use', 'figma-3d-transforms', 'figma-generate-design', 'figma-code-connect',
  'figma-generate-library', 'figma-use-motion', 'figma-use-slides', 'figma-add-prototyping',
  'figma-design-to-code', 'figma-use-figjam', 'figma-generate-diagram', 'figma-spec',
  'video-interaction-mapper',
];
const expected = {
  common: ['code-review', 'testing-strategy', 'gh'],
  database: ['redis-core', 'redis-connections', 'redis-clustering', 'redis-search'],
  devops: ['docker-build-strategies', 'docker-compose-patterns', 'docker-project-foundations'],
  frontend: ['react-expert'],
  nextjs: ['next-dev-loop', 'next-performance', 'next-bundle-optimizer'],
  java: [],
  nodejs: ['nestjs', 'nestjs-auth', 'nestjs-data', 'nestjs-feature', 'nestjs-testing'],
  python: ['fastapi'],
  ui: ['frontend-design', 'design-system', 'design-critique', 'user-research', ...figma],
};

test('官方分组只返回各自的 Skill，同仓库的设计和工程条目互不串组', () => {
  assert.deepEqual(Object.keys(groups).sort(), Object.keys(expected).sort());
  for (const [group, members] of Object.entries(expected)) {
    assert.deepEqual(names(group), members.toSorted(), group);
  }
  assert.deepEqual(names(...Object.keys(groups)), names());
  assert.deepEqual(names('common', 'java', 'code-review', 'java'), names('common'));
});

test('原厂专项从对应的上游仓库和目录锁定', () => {
  const sources = [
    ['reactjs/react.dev', expected.frontend, '.claude/skills'],
    ['vercel/next.js', expected.nextjs, 'skills'],
    ['redis/agent-skills', expected.database, 'skills'],
    ['docker/skills', expected.devops, 'skills'],
    ['figma/mcp-server-guide', figma, 'skills'],
  ];
  for (const [source, members, base] of sources) {
    for (const name of members) {
      const entry = officialLock.skills[name];
      const directory = name === 'video-interaction-mapper' ? 'workflow-skills' : base;
      assert.equal(entry?.source, source, name);
      assert.equal(entry.skillPath, `${directory}/${name}/SKILL.md`, name);
    }
  }
});

test('社区 Spring Boot 分组只选三项，重复选择和叠加空 Java 组不扩大范围', () => {
  const sources = {
    'java-springboot': 'github/awesome-copilot',
    'spring-boot-testing': 'github/awesome-copilot',
    'springboot-patterns': 'affaan-m/ECC',
  };
  const members = Object.keys(sources).sort();
  assert.deepEqual(names('community:springboot'), members);
  assert.deepEqual(names('java', 'community:springboot', 'community:java-springboot'), members);
  for (const name of members) {
    const [skill] = selectSkills(['community:' + name]);
    assert.equal(skill.type, 'community');
    assert.equal(skill.entry.source, sources[name]);
    assert.equal(skill.entry.skillPath, `skills/${name}/SKILL.md`);
  }
});

test('Spring Boot Engineer 单独锁定，完整清单可见，只有显式选用才参与安装', () => {
  const name = 'spring-boot-engineer';
  const key = 'community:' + name;
  const entry = communityOptional[name];
  assert.equal(entry.source, 'Jeffallan/claude-skills');
  assert.equal(entry.skillPath, 'plugin/skills/spring-boot-engineer/SKILL.md');
  assert.equal(communityLock.skills[name], undefined);
  assert.deepEqual(names(key, key), [name]);
  const all = selectSkills([], { all: true });
  const selected = all.filter(item => item.name === name);
  assert.deepEqual(selected, selectSkills([key]));
  assert.equal(selected[0].type, 'optional');
  assert.deepEqual(selected[0].entry, entry);
  assert.deepEqual(all.map(item => item.name).sort(),
    [...names(), ...Object.keys(communityLock.skills), ...Object.keys(optional), ...Object.keys(communityOptional)].sort());
});

test('社区及生产配置必须显式选用，非法选择会终止整个请求', () => {
  const extra = ['huashu-design', 'ui-ux-pro-max'];
  assert.deepEqual(names('community:ui'), extra);
  assert.deepEqual(names('ui', 'community:ui', 'community:ui'), [...names('ui'), ...extra].sort());
  const excluded = new Set([...Object.keys(communityLock.skills), ...Object.keys(optional), ...Object.keys(communityOptional)]);
  assert.ok(!names().some(name => excluded.has(name)));
  assert.deepEqual(names('nestjs-production'), ['nestjs-production']);
  for (const invalid of ['unknown', 'huashu-design', 'community:java', 'community:nestjs-production',
    'springboot', 'java-springboot', 'spring-boot-engineer', 'community:react-expert']) {
    assert.throws(() => selectSkills(['ui', invalid]), invalid);
  }
});

test('单项选择复用同版本依赖，配套说明不成为独立 Skill', () => {
  assert.deepEqual(names('next-performance'), ['next-bundle-optimizer', 'next-performance']);
  assert.deepEqual(names('next-dev-loop'), ['next-dev-loop']);
  const diagram = selectSkills(['figma-generate-diagram']);
  const main = diagram.find(item => item.name === 'figma-generate-diagram');
  assert.equal(main.resource.path, 'skills/figma-create-new-file/SKILL.md');
  assert.equal(main.resource.commit, main.entry.commit);
  assert.ok(diagram.some(item => item.name === 'figma-use-figjam'));
  assert.ok(diagram.some(item => item.name === 'figma-use'));
  assert.ok(diagram.every(item => item.entry.commit === main.entry.commit));
  assert.ok(!names().includes('figma-create-new-file'));
  assert.equal(names().length, 37);
});

test('两个来源的声明、锁文件和实际选择结果逐一匹配', () => {
  for (const [pkg, lock, keys] of [
    [official, officialLock, []],
    [community, communityLock, ['community:ui', 'community:springboot']],
  ]) {
    assert.equal(lock.version, 2);
    const specs = Object.entries(lock.skills).map(([name, entry]) => `${entry.source}@${name}`);
    assert.deepEqual(specs.sort(), pkg.skills.toSorted());
    assert.deepEqual(names(...keys), Object.keys(lock.skills).sort());
    for (const { name, entry } of selectSkills(keys)) assert.deepEqual(entry, lock.skills[name]);
  }
});

test('根目录提供安装、诊断和预览命令，不重复维护依赖', () => {
  assert.equal(root.skills, undefined);
  assert.equal(root.scripts['skills:community:springboot'], 'node scripts/install-global.mjs community:springboot');
  assert.equal(root.scripts['skills:community:springboot:engineer'], 'node scripts/install-global.mjs community:spring-boot-engineer');
  const commands = ['install', 'local', 'community:ui', 'ui:all', 'nodejs:production', ...Object.keys(expected)];
  for (const cmd of commands) assert.ok(root.scripts[`skills:${cmd}`], cmd);
  for (const cmd of ['doctor', 'status', 'plan']) {
    assert.ok(root.scripts[cmd] && root.scripts[`skills:${cmd}`], cmd);
  }
});
