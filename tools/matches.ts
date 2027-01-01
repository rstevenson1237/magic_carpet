// Plays matches between the three temperaments, spread over the processors, and checks what docs/PLAN.md asks of phase 6.
//
//   npm run matches                 300 matches, which takes a while
//   npm run matches -- 24 1000      24 matches, with seeds from 1000

import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { LONGEST, playRivals, summary, TEMPERAMENTS, type Result } from '../src/rivals.ts';

if (isMainThread) {
  const count = Number(process.argv[2] ?? 300), first = Number(process.argv[3] ?? 0);
  const results: Result[] = [];
  let next = first;
  await Promise.all(Array.from({ length: Math.min(count, availableParallelism()) }, () => new Promise<void>((done, fail) => {
    const worker = new Worker(new URL(import.meta.url));
    const more = (): void => {
      if (next < first + count) worker.postMessage(next++);
      else void worker.terminate().then(() => done());
    };
    worker.on('message', (result: Result) => {
      results.push(result);
      if (results.length % 30 === 0) console.log(`${results.length} of ${count} played`);
      more();
    });
    worker.on('error', fail);
    more();
  })));
  const { won, median, longest, text } = summary(results);
  console.log(text);
  const wrong = [
    ...TEMPERAMENTS.filter((t) => won[t] < 0.25 * count || won[t] > 0.42 * count).map((t) => `the ${t} did not win 25% to 42%`),
    ...(median > 25 ? ['half did not end within 25 minutes'] : []),
    ...(longest >= LONGEST ? [`a match ran past ${LONGEST} minutes (seeds ${results.filter((r) => r.winner === 'none').map((r) => r.seed).join(', ')})`] : []),
    ...(results.some((r) => !r.manaHeld) ? ['mana was made or destroyed'] : []),
  ];
  console.log(wrong.length === 0 ? 'All as the plan asks.' : `Not as the plan asks: ${wrong.join('; ')}.`);
  process.exitCode = wrong.length === 0 ? 0 : 1;
} else {
  parentPort!.on('message', (seed: number) => void playRivals(seed).then((result) => parentPort!.postMessage(result)));
}
