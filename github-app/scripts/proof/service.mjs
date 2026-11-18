// Local HTTP host for CleanTake's actual deployable Worker handler.
// This process never launches Codex or reads ChatGPT authentication.
import { createServer } from 'node:http';
import worker from '../../src/worker.js';
const env = {
  RUNNER_TOKEN: process.env.APP_CALLER_TOKEN,
  CODEX_BRIDGE_URL: process.env.BRIDGE_URL,
  CODEX_BRIDGE_TOKEN: process.env.BRIDGE_TOKEN,
  OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
  ALLOWED_REPOSITORIES: 'remotely-works/cleantake',
};
const server = createServer(async (req, res) => {
  try {
    const chunks = []; for await (const chunk of req) chunks.push(chunk);
    const request = new Request(`http://localhost${req.url}`, { method: req.method, headers: req.headers, body: req.method === 'GET' ? undefined : Buffer.concat(chunks) });
    const response = await worker.fetch(request, env, { waitUntil: promise => promise.catch(() => {}) });
    res.writeHead(response.status, Object.fromEntries(response.headers)); res.end(Buffer.from(await response.arrayBuffer()));
  } catch { res.writeHead(500); res.end('Service failed'); }
});
server.listen(0, '127.0.0.1', () => console.log(JSON.stringify({ url: `http://127.0.0.1:${server.address().port}`, codex_on_path: false, openai_credentials_supplied: false })));
process.on('SIGTERM', () => server.close(() => process.exit(0)));
