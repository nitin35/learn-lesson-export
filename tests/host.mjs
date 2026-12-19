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

export const sheet = title => ({ facts: [{ claim: `${title} fact one.`, certainty: 'established', sources: ['S1'] }, { claim: `${title} doubtful.`, certainty: 'unverified', sources: ['S1'], check: 'Read the manual' }], misconceptions: [], examples: [], workplace: [{ name: 'ddr_map.tcl', about: 'map', ours: true }], questions: [], gaps: [] });

/** A stand-in for LearnHarness: `answer` plays the model, and real validators run on what it returns. */
export function setup(answer, { helper, directory = fs.mkdtempSync(path.join(os.tmpdir(), 'lesson-export-')) } = {}) {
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
					let result;
					try { result = await answer(id, { turn, ...options, tools: worker.tools?.(context) ?? [] }); } catch (error) { return { status: 'failed', error: { code: 'run_error', message: error.message } }; }
					// The real host sends the correction back to the model. Here one refusal uses up its turns.
					try { await worker.validateResult(result, context); } catch { return { status: 'failed', error: { code: 'max_turns', message: 'max turns' } }; }
					return { status: 'succeeded', result };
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
