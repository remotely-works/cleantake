import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import http from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const exec = promisify(execFile);
const temp = await mkdtemp(join(tmpdir(), "cleantake-cloud-"));
const script = fileURLToPath(new URL("../plugin/skills/cleantake/scripts/cloud.py", import.meta.url));
const env = { ...process.env, XDG_CONFIG_HOME: temp, CLEANTAKE_TOKEN: "", CLEANTAKE_API_URL: "" };
const cli = (...args) => exec("python3", [script, ...args], { env, cwd: temp });
const css = Buffer.from(":root { --ink: #123; }");
const words = [{ word: "Hello", start: 0, end: 0.3 }];
const cta = { line: "Try the subject.", target: "https://subject.example" };
let voiceCalls = 0;
let logouts = 0;
let base;
const server = http.createServer(async (req, res) => {
  const json = (value, status = 200) => res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(value));
  if (req.url === "/v1/auth/device") return json({ device_code: "device", user_code: "TEST", verification_uri: base });
  if (req.url === "/v1/auth/token") return json({ access_token: "member-fixture", org: "team" });
  if (req.headers.authorization !== "Bearer member-fixture") return json({}, 401);
  if (req.url === "/v1/auth/logout") { logouts++; return json({ ok: true }); }
  if (req.url === "/v1/org/config?repo=owner%2Fsubject") {
    return json({ brand: { name: "test-brand", files: [{ path: "brand.css", content_base64: css.toString("base64"),
      sha256: createHash("sha256").update(css).digest("hex") }] }, voice: { default: "river" }, cta });
  }
  if (req.url === "/v1/voice/narrate") {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    assert.deepEqual(JSON.parse(Buffer.concat(chunks)), { text: "Hello", voice: "river" });
    voiceCalls++;
    return json({ audio_base64: (await readFile(join(temp, "fixture.wav"))).toString("base64"), words });
  }
  json({}, 404);
});

try {
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  await writeFile(join(temp, "line.txt"), "Hello");
  await exec("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "sine=d=0.3", join(temp, "fixture.wav")]);
  await assert.rejects(cli("narrate", "line.txt", "voice.wav"), /Sign in/);
  const local = JSON.parse((await cli("brand", "--repo", "remotely-works/cleantake", "--out", "brand")).stdout);
  assert.equal(local.name, "cleantake");
  await stat(join(local.directory, "assets/cleantake-mark.svg"));
  assert.equal(JSON.parse((await cli("brand", "--repo", "remotely-works/platform", "--out", "brand")).stdout).name, "remotely");
  assert.equal(local.cta, undefined);
  await cli("login", "--api-url", base, "--no-open");
  const credentials = join(temp, "cleantake/credentials.json");
  assert.equal((await stat(credentials)).mode & 0o777, 0o600);
  const brand = JSON.parse((await cli("brand", "--repo", "owner/subject", "--out", "brand")).stdout);
  assert.equal(brand.name, "test-brand");
  assert.deepEqual(brand.cta, cta);
  assert.deepEqual(await readFile(join(brand.directory, "brand.css")), css);
  await cli("narrate", "line.txt", "voice.wav", "--voice", brand.voice.default, "--words", "words.json");
  assert.deepEqual(await readFile(join(temp, "voice.wav")), await readFile(join(temp, "fixture.wav")));
  assert.deepEqual(JSON.parse(await readFile(join(temp, "words.json"))), { words });
  await cli("logout");
  assert.equal(voiceCalls, 1);
  assert.equal(logouts, 1);
  await assert.rejects(stat(credentials), { code: "ENOENT" });
  console.log("PASS device login, repository brand, managed WAV and timings, logout");
} finally {
  server.close();
  await rm(temp, { recursive: true, force: true });
}
