import { runNextJob } from "../lib/runner.mjs";

const pause = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
const state = { running: false, connected: false, error: null, jobId: null };
let quietChecks = 0;
let failedChecks = 0;
while (quietChecks < 3 && failedChecks < 5) {
  const job = await runNextJob(state);
  if (job) { quietChecks = 0; failedChecks = 0; continue; }
  if (state.error) failedChecks++;
  else quietChecks++;
  await pause(10000);
}
console.log(failedChecks ? `Cleantake renderer stopped after repeated lease failures: ${state.error}` : "Cleantake renderer: the queue is empty.");
process.exitCode = failedChecks ? 1 : 0;
