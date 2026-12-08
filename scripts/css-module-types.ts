// Regenerates declarations for every CSS Module under src/ and removes ones
// whose stylesheet is gone.
//
//   node scripts/css-module-types.ts

import { globSync, rmSync } from 'node:fs';

import { declarationPath, writeCssModuleTypes } from './lib/css-module-types.ts';

const modules = globSync('src/**/*.module.css');
const changed = modules.map((file) => writeCssModuleTypes(file)).filter(Boolean).length;
const expected = new Set(modules.map((file) => declarationPath(file)));
const stale = globSync('src/**/*.module.css.d.ts').filter((f) => !expected.has(f));
for (const file of stale) rmSync(file);
console.log(`CSS module types: ${modules.length} modules, ${changed} updated, ${stale.length} removed`);
