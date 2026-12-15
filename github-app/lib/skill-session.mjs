import { once } from 'node:events';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { createAssistantMessageEventStream } from '@earendil-works/pi-ai';
import { createAgentSession, DefaultResourceLoader, ModelRuntime, SessionManager, SettingsManager } from '@earendil-works/pi-coding-agent';

const skill = fileURLToPath(new URL('../../plugin/skills/cleantake/SKILL.md', import.meta.url));

async function callHost(op, data) {
  const response = once(process, 'message');
  process.send({ op, data });
  return (await response)[0];
}

const cost = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };

function streamTurn(model, context, options) {
  const stream = createAssistantMessageEventStream();
  const message = { role: 'assistant', api: model.api, provider: model.provider, model: model.id, content: [], timestamp: Date.now(), stopReason: 'pending',
    usage: { ...cost, totalTokens: 0, cost } };
  async function run() {
    const user = context.messages.find(m => m.role === 'user');
    const brief = user.content.find(block => block.type === 'text').text;
    if (!brief.includes('<skill name="cleantake"')) throw new Error('Pi did not load the CleanTake skill.');
    const last = context.messages.at(-1);
    if (last.isError) throw new Error('The CleanTake tool failed.');
    const request = { brief, result: last.role === 'toolResult' ? last.content : undefined };
    const turn = await callHost('infer', await options.onPayload?.(request, model) ?? request);
    await options.onProviderStreamEvent?.(turn, model);
    options.signal?.throwIfAborted();
    const input = turn.usage?.prompt_tokens ?? 0, output = turn.usage?.completion_tokens ?? 0;
    Object.assign(message.usage, { input, output, totalTokens: input + output });
    stream.push({ type: 'start', partial: message });
    if (turn.tool) {
      const call = { type: 'toolCall', id: randomUUID(), name: turn.tool, arguments: {} };
      message.content.push(call);
      stream.push({ type: 'toolcall_start', contentIndex: 0, partial: message });
      call.arguments = turn.args;
      stream.push({ type: 'toolcall_delta', contentIndex: 0, delta: JSON.stringify(turn.args), partial: message });
      stream.push({ type: 'toolcall_end', contentIndex: 0, toolCall: call, partial: message });
      message.stopReason = 'toolUse';
    } else {
      const block = { type: 'text', text: '' };
      message.content.push(block);
      stream.push({ type: 'text_start', contentIndex: 0, partial: message });
      block.text = turn.text;
      stream.push({ type: 'text_delta', contentIndex: 0, delta: block.text, partial: message });
      stream.push({ type: 'text_end', contentIndex: 0, content: block.text, partial: message });
      message.stopReason = 'stop';
    }
    stream.push({ type: 'done', reason: message.stopReason, message });
    stream.end();
  }
  run().catch(error => {
    message.stopReason = options.signal?.aborted ? 'aborted' : 'error';
    message.errorMessage = error.message;
    stream.push({ type: 'error', reason: message.stopReason, error: message });
    stream.end();
  });
  return stream;
}

async function runSkill({ task, definitions }) {
  const cwd = process.cwd();
  const tools = definitions.map(tool => ({ ...tool, execute: (_, args) => callHost(tool.name, args) }));
  let session;
  try {
    const settingsManager = SettingsManager.inMemory({ compaction: { enabled: false }, retry: { enabled: false } });
    const resourceLoader = new DefaultResourceLoader({ cwd, agentDir: cwd, settingsManager, noExtensions: true, noSkills: true,
      noPromptTemplates: true, noContextFiles: true, noThemes: true, additionalSkillPaths: [skill] });
    await resourceLoader.reload();
    const modelRuntime = await ModelRuntime.create({ authPath: join(cwd, 'auth.json'), modelsPath: join(cwd, 'models.json') });
    modelRuntime.registerProvider('cleantake', { api: 'cleantake', baseUrl: 'https://cleantake.invalid', apiKey: 'in-process',
      models: [{ id: 'director', name: 'CleanTake', reasoning: false, input: ['text', 'image'], contextWindow: 256000, maxTokens: 32000, cost }],
      streamSimple: streamTurn });
    const names = tools.map(tool => tool.name);
    ({ session } = await createAgentSession({ cwd, agentDir: cwd, modelRuntime, model: modelRuntime.getModel('cleantake', 'director'),
      settingsManager, resourceLoader, sessionManager: SessionManager.inMemory(cwd), customTools: tools, tools: names }));
    if (session.getActiveToolNames().sort().join() !== names.sort().join()) throw new Error('Unexpected Pi tool selection.');
    await session.prompt(`/skill:cleantake ${task}`);
    const last = session.messages.at(-1);
    if (last?.stopReason !== 'stop') throw new Error(last?.errorMessage || 'The CleanTake session stopped before delivery.');
    return session.getLastAssistantText();
  } finally {
    session?.dispose();
  }
}

process.once('message', async request => {
  try { process.send({ op: 'done', data: await runSkill(request) }); }
  catch (error) { process.send({ op: 'error', data: error.message }); }
});
