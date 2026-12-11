import { AdaptiveReplClient, toPythonStringLiteral } from './replClient.js';
import { DeviceFileEntry, TransferProgress } from './types.js';

export function normalizeRemotePath(remotePath: string): string {
  const slashPath = remotePath.split('\\').join('/');
  const rawSegments = slashPath.split('/');
  const resolved: string[] = [];

  for (const segment of rawSegments) {
    if (segment === '' || segment === '.') {
      continue;
    }
    if (segment === '..') {
      if (resolved.length > 0) {
        resolved.pop();
      }
      continue;
    }
    resolved.push(segment);
  }

  return '/' + resolved.join('/');
}

export function joinRemotePath(base: string, ...parts: string[]): string {
  const combined = [base, ...parts].join('/');
  return normalizeRemotePath(combined);
}

export function dirnameRemote(remotePath: string): string {
  const normalized = normalizeRemotePath(remotePath);
  if (normalized === '/') {
    return '/';
  }
  const lastSlash = normalized.lastIndexOf('/');
  if (lastSlash <= 0) {
    return '/';
  }
  return normalized.slice(0, lastSlash);
}

export function basenameRemote(remotePath: string): string {
  const normalized = normalizeRemotePath(remotePath);
  if (normalized === '/') {
    return '/';
  }
  const lastSlash = normalized.lastIndexOf('/');
  return normalized.slice(lastSlash + 1);
}

function extractJsonPayload(stdout: string): string {
  const trimmed = stdout.trim();
  const arrStart = trimmed.indexOf('[');
  const objStart = trimmed.indexOf('{');

  let start = -1;
  let end = -1;

  if (arrStart !== -1 && (objStart === -1 || arrStart < objStart)) {
    start = arrStart;
    end = trimmed.lastIndexOf(']');
  } else if (objStart !== -1) {
    start = objStart;
    end = trimmed.lastIndexOf('}');
  }

  if (start === -1 || end === -1 || end < start) {
    throw new Error(`Unexpected device output (expected JSON): ${JSON.stringify(trimmed)}`);
  }
  return trimmed.slice(start, end + 1);
}

function concatUint8Arrays(chunks: Uint8Array[]): Uint8Array {
  let totalLength = 0;
  for (const chunk of chunks) {
    totalLength += chunk.byteLength;
  }
  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

export class DeviceFsClient {
  private readonly repl: AdaptiveReplClient;
  private readonly defaultChunkSize: number;

  constructor(repl: AdaptiveReplClient, defaultChunkSize = 512) {
    this.repl = repl;
    this.defaultChunkSize = defaultChunkSize;
  }

  public async listDir(remotePath: string): Promise<DeviceFileEntry[]> {
    const normalized = normalizeRemotePath(remotePath);
    const pathLit = toPythonStringLiteral(normalized);
    const code = [
      'import uos',
      'try:',
      '    import ujson as _qpy_j',
      'except ImportError:',
      '    import json as _qpy_j',
      `_qpy_p = ${pathLit}`,
      '_qpy_out = []',
      'for _qpy_n in uos.listdir(_qpy_p):',
      "    _qpy_fp = (_qpy_p.rstrip('/') + '/' + _qpy_n) if _qpy_p != '/' else ('/' + _qpy_n)",
      '    try:',
      '        _qpy_st = uos.stat(_qpy_fp)',
      '        _qpy_d = 1 if (_qpy_st[0] & 0x4000) else 0',
      '        _qpy_s = 0 if _qpy_d else int(_qpy_st[6])',
      '    except Exception:',
      '        _qpy_d = 0',
      '        _qpy_s = 0',
      '    _qpy_out.append([_qpy_n, _qpy_d, _qpy_s])',
      'print(_qpy_j.dumps(_qpy_out))',
    ].join('\n');

    const res = await this.repl.exec(code);
    if (!res.success) {
      throw new Error(`Failed to list directory ${normalized}: ${res.stderr}`);
    }

    const parsed = JSON.parse(extractJsonPayload(res.stdout)) as Array<[string, number, number]>;
    const entries: DeviceFileEntry[] = parsed.map(([name, isDirFlag, size]) => ({
      name,
      path: joinRemotePath(normalized, name),
      type: isDirFlag ? 'directory' : 'file',
      size: typeof size === 'number' ? size : 0,
    }));

    entries.sort((a, b) => {
      if (a.type !== b.type) {
        return a.type === 'directory' ? -1 : 1;
      }
      return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
    });

    return entries;
  }

  public async stat(remotePath: string): Promise<DeviceFileEntry | null> {
    const normalized = normalizeRemotePath(remotePath);
    if (normalized === '/') {
      return { name: '/', path: '/', type: 'directory', size: 0 };
    }

    const pathLit = toPythonStringLiteral(normalized);
    const code = [
      'import uos',
      'try:',
      '    import ujson as _qpy_j',
      'except ImportError:',
      '    import json as _qpy_j',
      'try:',
      `    _qpy_st = uos.stat(${pathLit})`,
      '    _qpy_d = 1 if (_qpy_st[0] & 0x4000) else 0',
      '    _qpy_s = 0 if _qpy_d else int(_qpy_st[6])',
      '    print(_qpy_j.dumps([1, _qpy_d, _qpy_s]))',
      'except OSError:',
      '    print(_qpy_j.dumps([0, 0, 0]))',
    ].join('\n');

    const res = await this.repl.exec(code);
    if (!res.success) {
      throw new Error(`Failed to stat ${normalized}: ${res.stderr}`);
    }

    const [exists, isDirFlag, size] = JSON.parse(extractJsonPayload(res.stdout)) as [
      number,
      number,
      number,
    ];
    if (!exists) {
      return null;
    }

    return {
      name: basenameRemote(normalized),
      path: normalized,
      type: isDirFlag ? 'directory' : 'file',
      size: typeof size === 'number' ? size : 0,
    };
  }

  public async mkdir(remotePath: string, recursive = true): Promise<void> {
    const normalized = normalizeRemotePath(remotePath);
    if (normalized === '/') {
      return;
    }

    if (!recursive) {
      const pathLit = toPythonStringLiteral(normalized);
      const res = await this.repl.exec(`import uos\nuos.mkdir(${pathLit})`);
      if (!res.success) {
        throw new Error(`Failed to create directory ${normalized}: ${res.stderr}`);
      }
      return;
    }

    const segments = normalized.slice(1).split('/');
    const pathsToEnsure: string[] = [];
    let current = '';
    for (const seg of segments) {
      current += '/' + seg;
      pathsToEnsure.push(current);
    }

    const pathsJson = JSON.stringify(pathsToEnsure);
    const code = [
      'import uos',
      `for _qpy_p in ${pathsJson}:`,
      '    try:',
      '        uos.stat(_qpy_p)',
      '    except OSError:',
      '        try:',
      '            uos.mkdir(_qpy_p)',
      '        except OSError as _qpy_e:',
      '            if getattr(_qpy_e, "args", [0])[0] != 17:',
      '                raise',
    ].join('\n');

    const res = await this.repl.exec(code);
    if (!res.success) {
      throw new Error(`Failed to create directory ${normalized}: ${res.stderr}`);
    }
  }

  public async writeFile(
    remotePath: string,
    data: Uint8Array,
    options: {
      chunkSize?: number;
      createParents?: boolean;
      onProgress?: (progress: TransferProgress) => void;
    } = {},
  ): Promise<void> {
    const normalized = normalizeRemotePath(remotePath);
    if (normalized === '/') {
      throw new Error('Cannot write to root directory "/"');
    }

    const chunkSize = Math.max(64, options.chunkSize ?? this.defaultChunkSize);
    const createParents = options.createParents ?? true;

    if (createParents) {
      const parent = dirnameRemote(normalized);
      if (parent !== '/') {
        await this.mkdir(parent, true);
      }
    }

    const pathLit = toPythonStringLiteral(normalized);
    const openRes = await this.repl.exec(
      [
        'try:',
        '    import ubinascii as _qpy_b64',
        'except ImportError:',
        '    import binascii as _qpy_b64',
        `_qpy_wf = open(${pathLit}, 'wb')`,
      ].join('\n'),
    );
    if (!openRes.success) {
      throw new Error(`Failed to open remote file ${normalized} for writing: ${openRes.stderr}`);
    }

    const totalBytes = data.byteLength;
    let bytesTransferred = 0;
    let closeError: Error | undefined;

    try {
      if (totalBytes === 0) {
        options.onProgress?.({
          bytesTransferred: 0,
          totalBytes: 0,
          percent: 100,
        });
      } else {
        for (let offset = 0; offset < totalBytes; offset += chunkSize) {
          const slice = data.subarray(offset, Math.min(offset + chunkSize, totalBytes));
          const b64 = Buffer.from(slice).toString('base64');
          const writeRes = await this.repl.exec(`_qpy_wf.write(_qpy_b64.a2b_base64('${b64}'))`);
          if (!writeRes.success) {
            throw new Error(`Failed writing chunk to ${normalized}: ${writeRes.stderr}`);
          }
          bytesTransferred += slice.byteLength;
          options.onProgress?.({
            bytesTransferred,
            totalBytes,
            percent: Math.round((bytesTransferred / totalBytes) * 100),
          });
        }
      }
    } finally {
      const closeRes = await this.repl.exec(
        [
          'try:',
          '    _qpy_wf.flush()',
          'except Exception:',
          '    pass',
          'try:',
          '    _qpy_wf.close()',
          'except Exception:',
          '    pass',
        ].join('\n'),
      );
      if (!closeRes.success && bytesTransferred === totalBytes) {
        closeError = new Error(`Failed closing remote file ${normalized}: ${closeRes.stderr}`);
      }
    }
    if (closeError) {
      throw closeError;
    }
  }

  public async readFile(
    remotePath: string,
    options: {
      chunkSize?: number;
      onProgress?: (progress: TransferProgress) => void;
    } = {},
  ): Promise<Uint8Array> {
    const normalized = normalizeRemotePath(remotePath);
    const chunkSize = Math.max(64, options.chunkSize ?? this.defaultChunkSize);
    const info = await this.stat(normalized);
    if (!info) {
      throw new Error(`Remote file not found: ${normalized}`);
    }
    if (info.type === 'directory') {
      throw new Error(`Cannot read directory as file: ${normalized}`);
    }

    const totalBytes = info.size;
    const pathLit = toPythonStringLiteral(normalized);

    const openRes = await this.repl.exec(
      [
        'try:',
        '    import ubinascii as _qpy_b64',
        'except ImportError:',
        '    import binascii as _qpy_b64',
        `_qpy_rf = open(${pathLit}, 'rb')`,
      ].join('\n'),
    );
    if (!openRes.success) {
      throw new Error(`Failed to open remote file ${normalized} for reading: ${openRes.stderr}`);
    }

    const chunks: Uint8Array[] = [];
    let bytesTransferred = 0;

    try {
      while (true) {
        const readRes = await this.repl.exec(
          [
            `_qpy_d = _qpy_rf.read(${chunkSize})`,
            "print(_qpy_b64.b2a_base64(_qpy_d).decode('ascii').strip() if _qpy_d else '')",
          ].join('\n'),
        );
        if (!readRes.success) {
          throw new Error(`Failed reading chunk from ${normalized}: ${readRes.stderr}`);
        }

        const b64 = readRes.stdout.trim();
        if (b64.length === 0) {
          break;
        }
        const chunk = new Uint8Array(Buffer.from(b64, 'base64'));
        chunks.push(chunk);
        bytesTransferred += chunk.byteLength;
        options.onProgress?.({
          bytesTransferred,
          totalBytes: totalBytes > 0 ? totalBytes : undefined,
          percent: totalBytes > 0 ? Math.min(100, Math.round((bytesTransferred / totalBytes) * 100)) : undefined,
        });
      }

      if (totalBytes === 0) {
        options.onProgress?.({
          bytesTransferred: 0,
          totalBytes: 0,
          percent: 100,
        });
      }
    } finally {
      await this.repl.exec(
        ['try:', '    _qpy_rf.close()', 'except Exception:', '    pass'].join('\n'),
      );
    }

    return concatUint8Arrays(chunks);
  }

  public async removeFile(remotePath: string): Promise<void> {
    const normalized = normalizeRemotePath(remotePath);
    if (normalized === '/') {
      throw new Error('Cannot remove root directory "/"');
    }
    const pathLit = toPythonStringLiteral(normalized);
    const res = await this.repl.exec(`import uos\nuos.remove(${pathLit})`);
    if (!res.success) {
      throw new Error(`Failed to remove file ${normalized}: ${res.stderr}`);
    }
  }

  public async removeDir(remotePath: string, recursive = false): Promise<void> {
    const normalized = normalizeRemotePath(remotePath);
    if (normalized === '/') {
      throw new Error('Cannot remove root directory "/"');
    }

    if (recursive) {
      const entries = await this.listDir(normalized);
      for (const entry of entries) {
        if (entry.type === 'directory') {
          await this.removeDir(entry.path, true);
        } else {
          await this.removeFile(entry.path);
        }
      }
    }

    const pathLit = toPythonStringLiteral(normalized);
    const res = await this.repl.exec(`import uos\nuos.rmdir(${pathLit})`);
    if (!res.success) {
      throw new Error(`Failed to remove directory ${normalized}: ${res.stderr}`);
    }
  }

  public async rename(oldPath: string, newPath: string): Promise<void> {
    const fromNormalized = normalizeRemotePath(oldPath);
    const toNormalized = normalizeRemotePath(newPath);
    if (fromNormalized === '/' || toNormalized === '/') {
      throw new Error('Cannot rename root directory "/"');
    }
    const fromLit = toPythonStringLiteral(fromNormalized);
    const toLit = toPythonStringLiteral(toNormalized);
    const res = await this.repl.exec(`import uos\nuos.rename(${fromLit}, ${toLit})`);
    if (!res.success) {
      throw new Error(`Failed to rename ${fromNormalized} to ${toNormalized}: ${res.stderr}`);
    }
  }
}
