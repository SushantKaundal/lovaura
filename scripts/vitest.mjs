// Launch Vitest from a working directory with the true path casing.
// On Windows, a shell whose path starts with a lowercase drive ("c:\", common in VS Code
// and Git Bash) makes Vitest load two copies of itself and fail with
// "Vitest failed to find the current suite". Normalizing before Vitest starts avoids it.
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = realpathSync.native(join(dirname(fileURLToPath(import.meta.url)), '..'));
const require = createRequire(join(root, 'package.json'));
const vitestBin = realpathSync.native(join(dirname(require.resolve('vitest/package.json')), 'vitest.mjs'));

const result = spawnSync(process.execPath, [vitestBin, ...process.argv.slice(2)], {
  cwd: root,
  stdio: 'inherit',
});
process.exit(result.status ?? 1);
