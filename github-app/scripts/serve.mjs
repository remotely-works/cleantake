import { startControl } from "../lib/control.mjs";

const control = await startControl();
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => { control.close(); process.exit(0); });
