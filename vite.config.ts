import { fileURLToPath } from 'node:url';

import { cloudflare } from '@cloudflare/vite-plugin';
import react from '@vitejs/plugin-react';
import rsc from '@vitejs/plugin-rsc';
import { defineConfig, type Logger, type Plugin, type Rolldown } from 'vite';

import { writeCssModuleTypes } from './scripts/lib/css-module-types.ts';

const regenerate = (file: string) => {
  if (!file.endsWith('.module.css')) return;
  try {
    writeCssModuleTypes(file);
  } catch (error) {
    // a syntax error mid-edit; Vite reports it too
    console.error(error);
  }
};

/** Keeps CSS Module type declarations current while the dev server runs. */
const cssModuleTypes = (): Plugin => ({
  name: 'mockdraftable:css-module-types',
  apply: 'serve',
  configureServer(server) {
    server.watcher.on('add', regenerate);
    server.watcher.on('change', regenerate);
  },
});

// lifetimes exports its AsyncLocalStorage build only under the `node`
// condition, which the Workers environments don't resolve with. They'd get the
// browser build instead, whose single scope makes runInRequestScope throw from
// the second request on.
const LIFETIMES_FOR_WORKERS = fileURLToPath(
  new URL('./node_modules/lifetimes/dist/lifetimes.node.js', import.meta.url),
);

/** Points `lifetimes` at its AsyncLocalStorage build in the Worker's environments. */
const lifetimesForWorkers = (): Plugin => ({
  name: 'mockdraftable:lifetimes-for-workers',
  enforce: 'pre',
  applyToEnvironment: (environment) => environment.config.consumer === 'server',
  resolveId: (id) => (id === 'lifetimes' ? LIFETIMES_FOR_WORKERS : undefined),
});

/**
 * Build warnings that are accepted, each for a stated reason. Anything else
 * that warns fails the build (see failOnWarnings).
 */
const isAcceptedWarning = (warning: Rolldown.RolldownLog) =>
  // @vitejs/plugin-rsc's own virtual modules and transforms don't produce source
  // maps; nothing here can fix that.
  warning.code === 'SOURCEMAP_BROKEN' && warning.plugin?.startsWith('rsc:') === true;

/** Fails a build in which Vite or Rolldown logged any warning. */
const failOnWarnings = (): Plugin => {
  let logger: Logger | undefined;
  return {
    name: 'mockdraftable:fail-on-warnings',
    apply: 'build',
    configResolved(config) {
      ({ logger } = config);
    },
    closeBundle() {
      if (logger?.hasWarned === true) throw new Error('The build logged warnings, and warnings fail the build.');
    },
  };
};

export default defineConfig(({ command }) => ({
  css: {
    transformer: 'lightningcss',
    lightningcss: {
      // [hash] is per file, so production names still need [local] to be distinct.
      cssModules: {
        pattern: command === 'build' ? '[hash]_[local]' : '[name]__[local]',
        // Every rule must select a class or id, so nothing in a module styles globally.
        pure: true,
      },
      // Invalid CSS is an error, not something to recover from and drop.
      errorRecovery: false,
    },
  },
  build: {
    // Always emit imported assets as content-hashed files rather than inlining
    // small ones as data: URLs into every page.
    assetsInlineLimit: 0,
    rolldownOptions: {
      onLog(level, log, defaultHandler) {
        if (level === 'warn' && isAcceptedWarning(log)) return;
        defaultHandler(level, log);
      },
    },
  },
  plugins: [
    cssModuleTypes(),
    failOnWarnings(),
    lifetimesForWorkers(),
    react(),
    rsc({
      entries: { client: './src/framework/entry.browser.tsx' },
      // The Cloudflare plugin serves requests through the Worker instead.
      serverHandler: false,
    }),
    cloudflare({
      viteEnvironment: { name: 'rsc', childEnvironments: ['ssr'] },
    }),
  ],
  environments: {
    ssr: {
      build: {
        // SSR runs inside the Worker, so its bundle must ship with the Worker's.
        outDir: './dist/rsc/ssr',
        rolldownOptions: { input: { index: './src/framework/entry.ssr.tsx' } },
      },
    },
  },
}));
