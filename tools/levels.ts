// Plays the story's levels with the scripted player, spread over the processors: each so many times, and then as often with balloons alone.
//
//   npm run levels                              4 runs of each level
//   npm run levels -- 10                        10 runs of each
//   npm run levels -- 10 duelist high-nest      10 runs of one level, played at about a person's pace

import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { describeRuns, LEVELS, playLevel, type Run } from '../src/campaign.ts';

interface Job { level: string; seed: number; balloonsAlone: boolean; mind: string }

if (isMainThread) {
  const count = Number(process.argv[2] ?? 4), mind = process.argv[3] ?? 'scripted', named = process.argv.slice(4), levels = named.length > 0 ? named : LEVELS;
  const jobs = [false, true].flatMap((balloonsAlone) => levels.flatMap((level) => Array.from({ length: count }, (_, i): Job => ({ level, seed: i + 1, balloonsAlone, mind }))));
  const runs: Run[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(jobs.length, availableParallelism()) }, () => new Promise<void>((done, fail) => {
    const worker = new Worker(new URL(import.meta.url));
    const more = (): void => {
      if (next < jobs.length) worker.postMessage(jobs[next++]);
      else void worker.terminate().then(() => done());
    };
    worker.on('message', (run: Run) => {
      runs.push(run);
      const all = runs.filter((r) => r.level === run.level && r.balloonsAlone === run.balloonsAlone);
      if (all.length === count) console.log(describeRuns(all));
      more();
    });
    worker.on('error', fail);
    more();
  })));
  const wrong = runs.filter((r) => r.winner < 0 || !r.manaHeld), lost = [false, true].flatMap((alone) => levels.filter((l) => !runs.some((r) => r.level === l && r.balloonsAlone === alone && r.winner === 0)).map((l) => `${l}${alone ? ', balloons alone' : ''}`));
  if (wrong.length > 0) console.log(`No winner, or mana made or destroyed: ${wrong.map((r) => `${r.level} ${r.seed}`).join('; ')}`);
  if (lost.length > 0) console.log(`Never won: ${lost.join('; ')}`);
  process.exitCode = wrong.length + lost.length === 0 ? 0 : 1;
} else {
  parentPort!.on('message', (job: Job) => void playLevel(job.level, job.seed, job.balloonsAlone, job.mind).then((run) => parentPort!.postMessage(run)));
}
