import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {build as viteBuild, defineConfig, type Plugin} from 'vite';

const DELIVERABLE_DATA_ELEMENT_ID = 'microgrid-deliverable-data';
const DELIVERABLE_JSON_PLACEHOLDER = '__MICROGRID_DELIVERABLE_JSON__';

function assembleDeliverableShellHtml(cssText: string, jsText: string): string {
  const safeCss = cssText.replace(/<\/style/gi, '<\\/style');
  const safeJs = jsText.replace(/<\/script/gi, '<\\/script');

  return [
    '<!doctype html>',
    '<html lang="en">',
    '  <head>',
    '    <meta charset="UTF-8" />',
    '    <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
    '    <title>Microgrid Peak Shaver — Client Deliverable</title>',
    `    <style>${safeCss}</style>`,
    '  </head>',
    '  <body>',
    '    <div id="root"></div>',
    `    <script id="${DELIVERABLE_DATA_ELEMENT_ID}" type="application/json">${DELIVERABLE_JSON_PLACEHOLDER}</script>`,
    `    <script>${safeJs}</script>`,
    '  </body>',
    '</html>',
  ].join('\n');
}

async function compileDeliverableShellHtml(): Promise<string> {
  const prevFlag = process.env.VITE_BUILDING_DELIVERABLE;
  const prevNodeEnv = process.env.NODE_ENV;
  process.env.VITE_BUILDING_DELIVERABLE = '1';
  process.env.NODE_ENV = 'production';

  try {
    const result = await viteBuild({
      configFile: false,
      envFile: false,
      mode: 'production',
      logLevel: 'silent',
      plugins: [react(), tailwindcss()],
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        },
      },
      define: {
        'process.env.NODE_ENV': JSON.stringify('production'),
      },
      build: {
        write: false,
        emptyOutDir: false,
        cssCodeSplit: false,
        assetsInlineLimit: 100_000_000,
        lib: {
          entry: path.resolve(__dirname, 'src/deliverableEntry.tsx'),
          name: 'MicrogridDeliverable',
          formats: ['iife'],
          fileName: () => 'deliverable-bundle.js',
        },
        rolldownOptions: {
          output: {
            codeSplitting: false,
          },
        },
      },
    });

    const outputs = Array.isArray(result)
      ? result.flatMap((item) => item.output)
      : 'output' in result
      ? result.output
      : [];

    const jsChunks = outputs.filter(
      (item): item is Extract<(typeof outputs)[number], {type: 'chunk'}> =>
        item.type === 'chunk' && item.fileName.endsWith('.js')
    );
    const cssAssets = outputs.filter(
      (item): item is Extract<(typeof outputs)[number], {type: 'asset'}> =>
        item.type === 'asset' && item.fileName.endsWith('.css')
    );

    if (jsChunks.length === 0) {
      throw new Error('Deliverable HTML build produced no JS bundle.');
    }

    const jsText = jsChunks.map((chunk) => chunk.code).join('\n');
    const cssText = cssAssets
      .map((asset) =>
        typeof asset.source === 'string'
          ? asset.source
          : Buffer.from(asset.source).toString('utf8')
      )
      .join('\n');

    return assembleDeliverableShellHtml(cssText, jsText);
  } finally {
    if (prevFlag === undefined) {
      delete process.env.VITE_BUILDING_DELIVERABLE;
    } else {
      process.env.VITE_BUILDING_DELIVERABLE = prevFlag;
    }
    if (prevNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = prevNodeEnv;
    }
  }
}

function deliverableShellPlugin(base: string): Plugin {
  let cachedDevShell: string | null = null;
  let pendingBuild: Promise<string> | null = null;

  const getDevShell = (): Promise<string> => {
    if (cachedDevShell) {
      return Promise.resolve(cachedDevShell);
    }
    if (!pendingBuild) {
      pendingBuild = compileDeliverableShellHtml()
        .then((html) => {
          cachedDevShell = html;
          return html;
        })
        .finally(() => {
          pendingBuild = null;
        });
    }
    return pendingBuild;
  };

  return {
    name: 'microgrid-deliverable-shell',
    configureServer(server) {
      server.watcher?.on('change', (filePath) => {
        if (filePath.includes(`${path.sep}src${path.sep}`)) {
          cachedDevShell = null;
        }
      });

      const shellRoute = `${base}deliverable-shell.html`;
      server.middlewares.use(async (req, res, next) => {
        const reqPath = req.url?.split('?')[0];
        if (reqPath !== shellRoute && reqPath !== '/deliverable-shell.html') {
          next();
          return;
        }
        try {
          const html = await getDevShell();
          res.statusCode = 200;
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(html);
        } catch (err) {
          next(err);
        }
      });
    },
    async closeBundle(error?: Error): Promise<void> {
      if (error || process.env.VITE_BUILDING_DELIVERABLE === '1') {
        return;
      }
      const distDir = path.resolve(__dirname, 'dist');
      if (!fs.existsSync(distDir)) {
        return;
      }
      const html = await compileDeliverableShellHtml();
      fs.writeFileSync(path.join(distDir, 'deliverable-shell.html'), html, 'utf8');
    },
  };
}

export default defineConfig(() => {
  const repoName = process.env.GITHUB_REPOSITORY?.split('/')[1];
  const base =
    process.env.GITHUB_PAGES === 'true'
      ? `/${repoName || 'microgrid-peak-shaver-v2'}/`
      : '/';

  return {
    base,
    plugins: [
      react(),
      tailwindcss(),
      deliverableShellPlugin(base),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error || process.env.VITE_BUILDING_DELIVERABLE === '1') {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
