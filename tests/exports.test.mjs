import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { lesson } from './lesson.mjs';
const require = createRequire(import.meta.url);
const { createStore } = require('../src/store.cjs');
const { createExports } = require('../src/exports.cjs');
const guide = fs.readFileSync(new URL('../docs/writing-guide.md', import.meta.url), 'utf8');

const sheet = title => ({ facts: [{ claim: `${title} fact one.`, certainty: 'established', sources: ['S1'] }, { claim: `${title} doubtful.`, certainty: 'unverified', sources: ['S1'], check: 'Read the manual' }], misconceptions: [], examples: [], workplace: [{ name: 'ddr_map.tcl', about: 'map', ours: true }], questions: [], gaps: [] });
const plan = chapters => ({ title: 'Memory, again', angle: 'a', otherAngle: 'b', example: 'c', corrections: [], chapters: chapters.map(topics => ({ title: `About ${topics.join(' ')}`, topics, opens: 'o', explains: 'e', figure: '' })) });
const chapter = (text, facts = ['T1.1']) => ({ blocks: [{ type: 'text', text, facts }], card: { idea: 'i', rule: 'r', when: 'w', facts: [] }, question: { ask: 'a', answer: 'b', facts: [] }, gaps: [] });
const clean = { problems: [] };

/** A stand-in for LearnHarness: `answer` plays the model, and real validators run on what it returns. */
function setup(answer, { helper, directory = fs.mkdtempSync(path.join(os.tmpdir(), 'lesson-export-')) } = {}) {
	const workers = new Map();
	const tasks = new Map();
	const calls = [];
	const closing = new AbortController();
	let counts = {};
	const ctx = {
		dataDirectory: directory, signal: closing.signal, cleanup() {}, events: { emit() {} },
		learning: { directory, getSession: id => (id === 'chat_one' ? lesson() : null) },
		workers: {
			register: worker => { workers.set(worker.id, worker); return () => {}; },
			start(id, options) {
				const worker = workers.get(id);
				const controller = new AbortController();
				const context = { taskId: `t${tasks.size}`, input: options.input, signal: controller.signal };
				const turn = counts[id] = (counts[id] ?? 0) + 1;
				calls.push({ id, prompt: options.prompt, model: options.model });
				const stopped = new Promise(resolve => controller.signal.addEventListener('abort', () => resolve({ status: 'cancelled', error: { code: 'cancelled', message: 'x' } })));
				const work = (async () => {
					await null;
					try {
						const result = await answer(id, { turn, ...options, tools: worker.tools?.(context) ?? [] });
						await worker.validateResult(result, context);
						return { status: 'succeeded', result };
					} catch (error) { return { status: 'failed', error: { code: 'run_error', message: error.message } }; }
				})();
				tasks.set(context.taskId, { outcome: Promise.race([stopped, work]), controller });
				return { id: context.taskId };
			},
			wait: id => tasks.get(id).outcome,
			cancel: id => tasks.get(id).controller.abort(),
		},
	};
	const helpers = { list: () => ({ available: true, helpers: helper ? [{ name: 'workspace' }] : [] }), createTools: options => (helper ? [{ name: 'workspace', execute: input => helper(input, options) }] : []) };
	const store = createStore(directory);
	const work = createExports({ ctx, store, helpers, guide });
	const until = async (id, ...states) => {
		for (let i = 0; i < 400; i++) { const view = work.view(id); if (states.includes(view.state)) return view; await new Promise(done => setTimeout(done, 2)); }
		assert.fail(`still ${work.view(id).state}`);
	};
	const start = (topicIds = ['row', 'bank'], extra = {}) => work.create({ selection: [{ sessionId: 'chat_one', topicIds }], note: '', models: { writer: { provider: 'p', id: 'strong' }, facts: { provider: 'p', id: 'cheap' } }, helpers: [], ...extra });
	return { work, calls, store, directory, until, start, closing, reset: () => { counts = {}; } };
}
const approveAll = (work, id) => work.approve(id, { title: '', chapters: work.view(id).plan.chapters.map((_, from) => ({ from, title: '' })) });
const usual = (worker, { turn, prompt }) => ({
	sheet: () => sheet(prompt.match(/Topic: (.*)/)[1]), outline: () => plan([['T1'], ['T2']]), writer: () => chapter(`Chapter text ${turn}.`), checker: () => clean,
})[worker]();

test('a whole refresher: facts, outline, approval, then chapters one at a time', async () => {
	const { work, calls, until, start } = setup(usual);
	const id = start();
	const outlined = await until(id, 'outline');
	assert.equal(outlined.title, 'Memory, again');
	assert.deepEqual(outlined.topics.map(topic => [topic.id, topic.title, topic.after]), [['T1', 'Open rows', []], ['T2', 'Banks', ['T1']]]);
	assert.deepEqual(calls.map(call => [call.id, call.model.id]), [['sheet', 'cheap'], ['sheet', 'cheap'], ['outline', 'strong']]);
	assert.throws(() => work.write(id, 0), /no such chapter/);
	approveAll(work, id);
	await until(id, 'writing');
	assert.equal(work.view(id).chapters[0].content.blocks[0].text, 'Chapter text 1.');
	assert.equal(work.view(id).chapters[1].content, null, 'the second chapter waits to be asked for');
	work.write(id, 1);
	await until(id, 'done');
	assert.match(calls.at(-2).prompt, /<earlier_chapter>[\s\S]*Chapter text 1/);
	assert.deepEqual(work.sources(id, 'T1.1').map(source => source.kind), ['lesson']);
});

test('problems are sent back once, and whatever is left is shown', async () => {
	const { work, calls, until, start } = setup((worker, options) => {
		if (worker === 'writer') return chapter(options.turn === 1 ? 'Your prediction was right.' : 'In the last lesson this came up.');
		if (worker === 'checker' && options.turn === 1) return { problems: [{ kind: 'fact', block: 1, quote: 'right', problem: 'No fact says so.' }] };
		return usual(worker, options);
	});
	const id = start();
	await until(id, 'outline');
	approveAll(work, id);
	const { chapters } = await until(id, 'writing');
	assert.deepEqual(calls.filter(call => ['writer', 'checker'].includes(call.id)).map(call => call.id), ['writer', 'checker', 'writer', 'checker']);
	const fix = calls.filter(call => call.id === 'writer')[1].prompt;
	assert.match(fix, /refers to the lesson/);
	assert.match(fix, /No fact says so/);
	assert.equal(chapters[0].fixed, 2);
	assert.deepEqual(chapters[0].problems.map(each => each.quote), ['last lesson']);
});

test('an unclear sentence is fixed without a second model check', async () => {
	const { work, calls, until, start } = setup((worker, options) => (worker === 'checker' ? { problems: [{ kind: 'clarity', block: 1, quote: 'Its', problem: 'The engine or the NoC.' }] } : usual(worker, options)));
	const id = start();
	await until(id, 'outline');
	approveAll(work, id);
	assert.deepEqual((await until(id, 'writing')).chapters[0].problems, []);
	assert.deepEqual(calls.slice(-3).map(call => call.id), ['writer', 'checker', 'writer']);
});

test('a stopped export continues without repeating finished steps', async () => {
	let hold = true;
	const { work, calls, until, start } = setup((worker, options) => (worker === 'outline' && hold ? new Promise(() => {}) : usual(worker, options)));
	const id = start();
	await until(id, 'working');
	while (!calls.some(call => call.id === 'outline')) await new Promise(done => setTimeout(done, 2));
	work.stop(id);
	const view = await until(id, 'stopped');
	assert.equal(view.error, null, 'stopping on purpose is not an error');
	hold = false;
	work.resume(id);
	await until(id, 'outline');
	assert.deepEqual(calls.map(call => call.id), ['sheet', 'sheet', 'outline', 'outline']);
});

test('an export left unfinished by a restart is offered again', async () => {
	const first = setup((worker, options) => (worker === 'outline' ? new Promise(() => {}) : usual(worker, options)));
	const id = first.start();
	while (!first.calls.some(call => call.id === 'outline')) await new Promise(done => setTimeout(done, 2));
	first.closing.abort();
	const second = setup(usual, { directory: first.directory });
	assert.equal(second.work.view(id).state, 'stopped');
	second.work.resume(id);
	await second.until(id, 'outline');
	assert.deepEqual(second.calls.map(call => call.id), ['outline']);
});

test('fact sheets are reused by later exports of the same topics', async () => {
	const { calls, until, start } = setup(usual);
	await until(start(), 'outline');
	await until(start(), 'outline');
	assert.equal(calls.filter(call => call.id === 'sheet').length, 2);
});

test('a failure is reported in words and can be retried', async () => {
	let fail = true;
	const { work, until, start } = setup((worker, options) => { if (worker === 'sheet' && fail) throw new Error('No quota left.'); return usual(worker, options); });
	const id = start();
	assert.equal((await until(id, 'stopped')).error, 'No quota left.');
	fail = false;
	work.resume(id);
	assert.equal((await until(id, 'outline')).error, null);
});

test('a helper answer replaces the lesson fact it contradicts, and the difference is shown', async () => {
	const { work, calls, until, start } = setup(async (worker, options) => {
		if (worker !== 'lookup') return usual(worker, options);
		await options.tools[0].execute('What is the map now?');
		return { answers: [{ claim: 'The map is now in map_v2.tcl.', helper: 'workspace', evidence: 'line 4', certainty: 'established', contradicts: ['T1.1'] }] };
	}, { helper: (input, { admit, record }) => { assert.ok(admit()); return record({ helper: 'workspace', input, answer: 'map_v2.tcl', at: 'now' }); } });
	const id = start(['row', 'bank'], { helpers: ['workspace'] });
	const view = await until(id, 'outline');
	assert.deepEqual(view.replaced.map(each => [each.was, each.now]), [['Open rows fact one.', 'The map is now in map_v2.tcl.']]);
	assert.equal(view.questionsAsked, 1);
	const { prompt } = calls.find(call => call.id === 'outline');
	assert.doesNotMatch(prompt, /Open rows fact one/);
	assert.match(prompt, /H1, established\] The map is now/);
	assert.equal(work.view(id).facts.H1.helper, 'workspace');
});

test('helpers that fail or have gone away do not stop the export', async () => {
	const broken = setup((worker, options) => { if (worker === 'lookup') throw new Error('It broke.'); return usual(worker, options); }, { helper: () => '' });
	assert.match((await broken.until(broken.start(['row'], { helpers: ['workspace'] }), 'outline', 'stopped')).notice ?? '', /It broke/);
	const missing = setup((worker, options) => (worker === 'outline' ? plan([['T1']]) : usual(worker, options)));
	assert.match((await missing.until(missing.start(['row'], { helpers: ['workspace'] }), 'outline')).notice, /could not be found/);
});

test('topics that rest on unpicked ones get a recap', async () => {
	const { calls, until, start } = setup((worker, options) => (worker === 'outline' ? plan([['T1']]) : usual(worker, options)));
	await until(start(['bank']), 'outline');
	assert.match(calls.at(-1).prompt, /P1, established\] Open rows: One row per bank/);
});

test('an unpicked topic with only a title is named, not cited as a fact', async () => {
	const { work, calls, until, start } = setup((worker, options) => (worker === 'outline' ? plan([['T1']]) : usual(worker, options)));
	const id = start(['map']);
	await until(id, 'outline');
	assert.match(calls.at(-1).prompt, /Also taught before this\nBanks/);
	assert.equal(work.view(id).facts.P1, undefined);
});

test('the outline can be renamed, trimmed and reordered, but not against the plan map', async () => {
	const { work, until, start } = setup(usual);
	const id = start();
	await until(id, 'outline');
	assert.throws(() => work.approve(id, { title: '', chapters: [{ from: 1, title: '' }, { from: 0, title: '' }] }), /"Open rows" has to come first/);
	work.approve(id, { title: 'Mine', chapters: [{ from: 1, title: 'Only banks' }] });
	const view = await until(id, 'done');
	assert.equal(view.title, 'Mine');
	assert.deepEqual(view.plan.chapters.map(each => [each.title, each.topics]), [['Only banks', ['T2']]]);
});

test('a change keeps the earlier version, and a failed change can be dropped', async () => {
	let fail = false;
	const { work, calls, until, start } = setup((worker, options) => { if (worker === 'writer' && fail) throw new Error('Offline.'); return worker === 'outline' ? plan([['T1', 'T2']]) : usual(worker, options); });
	const id = start();
	await until(id, 'outline');
	approveAll(work, id);
	await until(id, 'done');
	work.change(id, 0, 'Use a DMA example');
	const changed = await until(id, 'done');
	assert.equal(changed.chapters[0].content.blocks[0].text, 'Chapter text 2.');
	assert.match(calls.filter(call => call.id === 'writer')[1].prompt, /Chapter text 1[\s\S]*Use a DMA example/);
	work.swap(id, 0);
	assert.equal(work.view(id).chapters[0].content.blocks[0].text, 'Chapter text 1.');
	fail = true;
	work.change(id, 0, 'Shorter');
	const stopped = await until(id, 'stopped');
	assert.equal(stopped.canDismiss, true);
	work.dismiss(id);
	assert.equal(work.view(id).state, 'done');
	assert.equal(work.view(id).chapters[0].content.blocks[0].text, 'Chapter text 1.');
});
