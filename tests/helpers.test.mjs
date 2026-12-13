import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const { list, createTools } = createRequire(import.meta.url)('../src/helpers.cjs');

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'lesson-export-'));
fs.mkdirSync(path.join(directory, 'jobs'));
const withTool = (execute, asked = []) => {
	globalThis.__lhPlugins = { host: { agentContributions: (context, names) => { asked.push(context, names); return { tools: [{ name: 'workspace', label: 'Workspace', description: 'Knows the code.', parameters: { type: 'object' }, execute }] }; } } };
	return asked;
};
const ask = async (options = {}) => {
	const log = [];
	const [tool] = createTools({ directory, allowed: ['workspace'], admit: () => true, record: entry => { log.push(entry); return entry.answer; }, signal: new AbortController().signal, pollMs: 2, ...options });
	const result = await tool.execute('call', { question: 'q' });
	return { text: result.content[0].text, log };
};

test('no plugin host, or one that changed, means no helpers', () => {
	delete globalThis.__lhPlugins;
	assert.deepEqual(list(), { available: false, helpers: [] });
	globalThis.__lhPlugins = { host: { agentContributions() { throw new Error('changed'); } } };
	assert.deepEqual(list(), { available: false, helpers: [] });
});

test('helpers are asked from a made-up chat, never a real lesson', async () => {
	const asked = withTool(async () => ({ content: [{ type: 'text', text: 'line 12' }] }));
	assert.deepEqual(list().helpers.map(helper => helper.name), ['workspace']);
	assert.equal((await ask()).text, 'line 12');
	assert.ok(asked.filter(each => each.chatId).every(each => each.chatId === 'lesson-export-lookup'));
	assert.equal(createTools({ directory, allowed: [], signal: new AbortController().signal }).length, 0, 'unticked helpers are not offered');
});

test('a background helper is waited for until its answer is complete', async () => {
	const file = path.join(directory, 'jobs', 'job_1.json');
	withTool(async () => {
		fs.writeFileSync(file, JSON.stringify({ status: 'running' }));
		setTimeout(() => fs.writeFileSync(file, JSON.stringify({ status: 'done' })), 5);
		setTimeout(() => fs.writeFileSync(file, JSON.stringify({ status: 'done', delivery: { status: 'pending' }, result: { text: 'from the job' } })), 15);
		return { content: [], details: { dispatched: true, jobId: 'job_1' } };
	});
	assert.equal((await ask()).text, 'from the job');
});

test('slow, failing and used-up helpers give the model a reason to carry on', async () => {
	withTool(() => new Promise(() => {}));
	const slow = await ask({ timeoutMs: 10 });
	assert.match(slow.text, /No answer in time.*not checked/);
	assert.equal(slow.log[0].failed, 'No answer in time.');
	withTool(async () => { throw new Error('Not here.'); });
	assert.match((await ask()).text, /Not here/);
	withTool(async () => ({ content: [], details: { dispatched: true, jobId: '../../auth' } }));
	assert.match((await ask()).text, /unusable job id/);
	assert.match((await ask({ admit: () => false })).text, /used all its questions/);
});
