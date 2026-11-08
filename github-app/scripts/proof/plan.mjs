// Executes CleanTake's actual PR planning entry point without a local Codex install.
import { planFilm } from '../../lib/film-plan.mjs';
const nativeFetch = globalThis.fetch;
let httpStatus, hostedReceipt;
// Record the real HTTP response; do not replace or synthesize inference.
globalThis.fetch = async (...args) => {
  const response = await nativeFetch(...args);
  httpStatus = response.status;
  hostedReceipt = await response.clone().json();
  return response;
};
let input = ''; for await (const chunk of process.stdin) input += chunk;
const plan = await planFilm(JSON.parse(input));
console.log(JSON.stringify({ plan, httpStatus, hostedReceipt }));
