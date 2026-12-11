import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  matchesIgnorePattern,
  matchWildcard,
  parseIgnoreFile,
  planWorkspaceSync,
} from '../../src/core/syncPlanner.js';

describe('syncPlanner', () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    for (const dir of tempDirs) {
      await fs.rm(dir, { recursive: true, force: true });
    }
    tempDirs.length = 0;
  });

  it('matches wildcards and ignore patterns without regex', () => {
    expect(matchWildcard('*.pyc', 'main.pyc')).toBe(true);
    expect(matchWildcard('*.pyc', 'main.py')).toBe(false);
    expect(matchWildcard('test_?.py', 'test_a.py')).toBe(true);
    expect(matchWildcard('test_?.py', 'test_ab.py')).toBe(false);

    const patterns = parseIgnoreFile('# comment\n*.log\nbuild/\n/local_only.py\ndocs/*.md\n');
    expect(patterns).toEqual(['*.log', 'build/', '/local_only.py', 'docs/*.md']);

    expect(matchesIgnorePattern('debug.log', 'debug.log', false, patterns)).toBe(true);
    expect(matchesIgnorePattern('build', 'build', true, patterns)).toBe(true);
    expect(matchesIgnorePattern('build', 'build', false, patterns)).toBe(false);
    expect(matchesIgnorePattern('local_only.py', 'local_only.py', false, patterns)).toBe(true);
    expect(matchesIgnorePattern('sub/local_only.py', 'local_only.py', false, patterns)).toBe(false);
    expect(matchesIgnorePattern('docs/readme.md', 'readme.md', false, patterns)).toBe(true);
  });

  it('plans directory creation before uploads and respects .quecpythonignore', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'qpy-sync-'));
    tempDirs.push(tmp);

    await fs.mkdir(path.join(tmp, '.git'), { recursive: true });
    await fs.writeFile(path.join(tmp, '.git', 'HEAD'), 'ref: refs/heads/main\n');
    await fs.mkdir(path.join(tmp, 'lib'), { recursive: true });
    await fs.mkdir(path.join(tmp, 'lib', '__pycache__'), { recursive: true });
    await fs.writeFile(path.join(tmp, 'lib', '__pycache__', 'sensor.cpython-312.pyc'), 'pyc');
    await fs.writeFile(path.join(tmp, 'lib', 'sensor.py'), 'def read():\n    return 1\n');
    await fs.writeFile(path.join(tmp, 'main.py'), 'import lib.sensor\n');
    await fs.writeFile(path.join(tmp, 'notes.txt'), 'ignore me\n');
    await fs.writeFile(path.join(tmp, '.quecpythonignore'), '*.txt\n');

    const plan = await planWorkspaceSync({
      localRoot: tmp,
      remoteRoot: '/usr',
    });

    expect(plan.totalDirs).toBe(1);
    expect(plan.totalFiles).toBe(2);
    expect(plan.ignoredCount).toBeGreaterThanOrEqual(4);

    expect(plan.items.map((item) => `${item.type}:${item.remotePath}`)).toEqual([
      'mkdir:/usr/lib',
      'upload:/usr/lib/sensor.py',
      'upload:/usr/main.py',
    ]);
  });
});
