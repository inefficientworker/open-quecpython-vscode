import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { joinRemotePath, normalizeRemotePath } from './deviceFsClient.js';
import { SyncPlan, SyncPlanItem } from './types.js';

export const DEFAULT_SYNC_IGNORE_PATTERNS: string[] = [
  '.git',
  '.vscode',
  '__pycache__',
  '.venv',
  'venv',
  'node_modules',
  '*.pyc',
  '*.pyo',
  '.DS_Store',
  'quecpython.json',
  '.quecpythonignore',
];

export function parseIgnoreFile(content: string): string[] {
  const patterns: string[] = [];
  const lines = content.split('\n');
  for (const rawLine of lines) {
    const line = (rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine).trim();
    if (line.length === 0 || line.startsWith('#')) {
      continue;
    }
    patterns.push(line);
  }
  return patterns;
}

/**
 * Simple wildcard matcher supporting `*` and `?` without regular expressions.
 */
export function matchWildcard(pattern: string, text: string): boolean {
  let pIdx = 0;
  let tIdx = 0;
  let starIdx = -1;
  let matchIdx = 0;

  while (tIdx < text.length) {
    if (pIdx < pattern.length && (pattern[pIdx] === '?' || pattern[pIdx] === text[tIdx])) {
      pIdx += 1;
      tIdx += 1;
    } else if (pIdx < pattern.length && pattern[pIdx] === '*') {
      starIdx = pIdx;
      matchIdx = tIdx;
      pIdx += 1;
    } else if (starIdx !== -1) {
      pIdx = starIdx + 1;
      matchIdx += 1;
      tIdx = matchIdx;
    } else {
      return false;
    }
  }

  while (pIdx < pattern.length && pattern[pIdx] === '*') {
    pIdx += 1;
  }

  return pIdx === pattern.length;
}

export function matchesIgnorePattern(
  relativePosixPath: string,
  name: string,
  isDir: boolean,
  patterns: string[],
): boolean {
  const segments = relativePosixPath.split('/');

  for (const rawPattern of patterns) {
    let pattern = rawPattern.trim();
    if (pattern.length === 0) {
      continue;
    }

    const dirOnly = pattern.endsWith('/');
    if (dirOnly) {
      if (!isDir) {
        continue;
      }
      pattern = pattern.slice(0, -1);
    }

    const anchored = pattern.startsWith('/');
    if (anchored) {
      pattern = pattern.slice(1);
    }

    if (pattern.includes('/')) {
      if (matchWildcard(pattern, relativePosixPath)) {
        return true;
      }
      if (!anchored && relativePosixPath.endsWith('/' + pattern)) {
        return true;
      }
      continue;
    }

    if (anchored) {
      if (matchWildcard(pattern, relativePosixPath)) {
        return true;
      }
      continue;
    }

    if (matchWildcard(pattern, name)) {
      return true;
    }
    for (const seg of segments) {
      if (matchWildcard(pattern, seg)) {
        return true;
      }
    }
  }

  return false;
}

export interface PlanWorkspaceSyncOptions {
  localRoot: string;
  remoteRoot?: string;
  ignorePatterns?: string[];
  respectQuecPythonIgnore?: boolean;
}

export async function planWorkspaceSync(options: PlanWorkspaceSyncOptions): Promise<SyncPlan> {
  const localRoot = path.resolve(options.localRoot);
  const remoteRoot = normalizeRemotePath(options.remoteRoot ?? '/usr');

  const patterns = [...(options.ignorePatterns ?? DEFAULT_SYNC_IGNORE_PATTERNS)];
  if (options.respectQuecPythonIgnore !== false) {
    const ignoreFilePath = path.join(localRoot, '.quecpythonignore');
    try {
      const content = await fs.readFile(ignoreFilePath, 'utf8');
      patterns.push(...parseIgnoreFile(content));
    } catch {
      // No .quecpythonignore present
    }
  }

  const items: SyncPlanItem[] = [];
  let totalFiles = 0;
  let totalDirs = 0;
  let totalBytes = 0;
  let ignoredCount = 0;

  async function walk(currentLocalDir: string, currentRelativePosix: string): Promise<void> {
    const dirEntries = await fs.readdir(currentLocalDir, { withFileTypes: true });
    dirEntries.sort((a, b) => {
      if (a.isDirectory() !== b.isDirectory()) {
        return a.isDirectory() ? -1 : 1;
      }
      return a.name.localeCompare(b.name);
    });

    for (const entry of dirEntries) {
      const isDir = entry.isDirectory();
      const isFile = entry.isFile();
      if (!isDir && !isFile) {
        continue;
      }

      const relPosix =
        currentRelativePosix.length > 0 ? `${currentRelativePosix}/${entry.name}` : entry.name;

      if (matchesIgnorePattern(relPosix, entry.name, isDir, patterns)) {
        ignoredCount += 1;
        continue;
      }

      const localEntryPath = path.join(currentLocalDir, entry.name);
      const remoteEntryPath = joinRemotePath(remoteRoot, relPosix);

      if (isDir) {
        items.push({
          type: 'mkdir',
          remotePath: remoteEntryPath,
          relativePath: relPosix,
        });
        totalDirs += 1;
        await walk(localEntryPath, relPosix);
      } else {
        const stat = await fs.stat(localEntryPath);
        items.push({
          type: 'upload',
          localPath: localEntryPath,
          remotePath: remoteEntryPath,
          relativePath: relPosix,
          size: stat.size,
        });
        totalFiles += 1;
        totalBytes += stat.size;
      }
    }
  }

  await walk(localRoot, '');

  return {
    localRoot,
    remoteRoot,
    items,
    totalFiles,
    totalDirs,
    totalBytes,
    ignoredCount,
  };
}
