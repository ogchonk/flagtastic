// Builds the page into dist/: one HTML file, one script, one stylesheet, the two fonts, the flags, the wall pictures and the footer's pictures. Every path is relative,
// so the folder works at any address.
import { build } from 'esbuild';
import { cpSync, mkdirSync, rmSync } from 'node:fs';

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');
cpSync('src/app/index.html', 'dist/index.html');
cpSync('src/app/flags', 'dist/flags', { recursive: true });
cpSync('src/app/made', 'dist/made', { recursive: true });
cpSync('src/app/site', 'dist/site', { recursive: true });
await build({
  entryPoints: ['src/app/main.js', 'src/app/style.css'], outdir: 'dist', bundle: true, minify: true, format: 'esm', target: 'es2022',
  loader: { '.svg': 'text', '.woff2': 'file' }, assetNames: '[name]', legalComments: 'linked', logLevel: 'info',
});
