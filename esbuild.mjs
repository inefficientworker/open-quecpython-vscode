import esbuild from 'esbuild';
import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import * as path from 'node:path';

const production = process.argv.includes('--production');
const watch = process.argv.includes('--watch');

function copySerialportPrebuilds() {
  const rootRequire = createRequire(import.meta.url);
  const serialportPkg = rootRequire.resolve('serialport/package.json');
  const serialportRequire = createRequire(serialportPkg);
  const bindingsPkg = serialportRequire.resolve('@serialport/bindings-cpp/package.json');
  const srcPrebuilds = path.join(path.dirname(bindingsPkg), 'prebuilds');
  const destPrebuilds = path.resolve('prebuilds');

  fs.rmSync(destPrebuilds, { recursive: true, force: true });
  fs.cpSync(srcPrebuilds, destPrebuilds, { recursive: true });
}

/** @type {esbuild.BuildOptions} */
const buildOptions = {
  entryPoints: ['src/extension.ts'],
  bundle: true,
  format: 'cjs',
  minify: production,
  sourcemap: !production,
  sourcesContent: false,
  platform: 'node',
  target: 'node18',
  outfile: 'dist/extension.js',
  external: ['vscode'],
  logLevel: 'info',
};

async function main() {
  copySerialportPrebuilds();

  if (watch) {
    const ctx = await esbuild.context(buildOptions);
    await ctx.watch();
    console.log('[esbuild] Watching for changes...');
  } else {
    await esbuild.build(buildOptions);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
