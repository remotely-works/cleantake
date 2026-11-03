import { startControl } from "../lib/control.mjs";
import { listJobs, startRunner, submitPR } from "../lib/runner.mjs";
import { stopChildren } from "../lib/runtime.mjs";

const runner = startRunner();
const control = await startControl({ jobs: listJobs, submit: submitPR, runnerStatus: runner.status });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => {
  runner.stop(); control.close(); stopChildren();
  setTimeout(() => process.exit(0), 5000).unref();
});
