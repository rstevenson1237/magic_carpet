// The full balance run: `npm run balance`. The same tests as `npm test`, with 20 matches and 20 runs of level 2 in place of a few.
import { spawnSync } from 'node:child_process';

const run = spawnSync('npx', ['vitest', 'run', 'src/balance', '--reporter=verbose'], { stdio: 'inherit', env: { ...process.env, BALANCE_RUNS: '20' }, shell: process.platform === 'win32' });
process.exit(run.status ?? 1);
