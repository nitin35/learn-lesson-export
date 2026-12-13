'use strict';
// Finds subagents that other plugins gave the teaching agent, and lets our own tasks call them.
// This reads an internal part of LearnHarness (present in 0.6.0 to 0.8.0), so everything
// here is best effort: if it changes, the list is empty and exports carry on without helpers.
const fs = require('node:fs');
const path = require('node:path');

// Never a real lesson's id. A background answer is delivered to the chat it was asked from.
const CHAT = 'lesson-export-lookup';

function discover() {
	const host = globalThis.__lhPlugins?.host;
	if (typeof host?.agentContributions !== 'function') return { available: false, tools: [] };
	try {
		const found = host.agentContributions({ chatId: CHAT, agent: 'teacher' }, []).tools ?? [];
		const tools = found.filter(tool => typeof tool?.execute === 'function' && typeof tool.name === 'string' && tool.name !== 'submit_result');
		return { available: true, tools };
	} catch { return { available: false, tools: [] }; }
}

/** Settles with the promise, or fails as soon as the signal says to stop waiting. */
function within(promise, signal) {
	return new Promise((resolve, reject) => {
		const stop = () => reject(new Error(signal.reason?.name === 'TimeoutError' ? 'No answer in time.' : 'Stopped.'));
		if (signal.aborted) { stop(); return; }
		signal.addEventListener('abort', stop, { once: true });
		Promise.resolve(promise).then(resolve, reject).finally(() => signal.removeEventListener('abort', stop));
	});
}

const textOf = result => (result?.content ?? []).filter(part => part.type === 'text').map(part => part.text).join('\n').trim();

/** Waits for a background subagent by reading the job record LearnHarness keeps for it. */
async function waitForJob(file, signal, pollMs) {
	for (;;) {
		let job = null;
		try { job = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* Not written yet, or being replaced. */ }
		// The answer's text is added just after the run ends, together with its delivery.
		if (job && job.status !== 'running' && (job.delivery || job.error)) {
			if (job.error) throw new Error(String(job.error));
			return String(job.result?.text ?? '').trim();
		}
		await within(new Promise(done => setTimeout(done, pollMs)), signal);
	}
}

/**
 * Tools for one task. `allowed` are the helpers the reader left ticked.
 * `admit()` returns false once the export has used up its questions.
 * `record(entry)` keeps the question and answer, and returns the text the model sees.
 */
function createTools({ directory, allowed, admit, record, signal, timeoutMs = 5 * 60_000, pollMs = 1000 }) {
	const reply = text => ({ content: [{ type: 'text', text }], details: null });
	return discover().tools.filter(tool => allowed.includes(tool.name)).map(tool => ({
		name: tool.name,
		label: tool.label ?? tool.name,
		description: `${tool.description}\n\nAsk for information only. Never ask it to change anything.`,
		parameters: tool.parameters,
		async execute(callId, input, callSignal) {
			if (!admit()) return reply('This export has used all its questions. Carry on without asking.');
			const entry = { helper: tool.name, input, at: new Date().toISOString() };
			const limit = AbortSignal.any([signal, ...(callSignal ? [callSignal] : []), AbortSignal.timeout(timeoutMs)]);
			try {
				const result = await within(tool.execute(callId, input, limit), limit);
				const jobId = result?.details?.dispatched ? result.details.jobId : undefined;
				if (jobId !== undefined && !/^[\w-]+$/.test(jobId)) throw new Error('It returned an unusable job id.');
				const answer = jobId ? await waitForJob(path.join(directory, 'jobs', `${jobId}.json`), limit, pollMs) : textOf(result);
				if (!answer) throw new Error('It sent back nothing.');
				return reply(record({ ...entry, answer: answer.slice(0, 20_000) }));
			} catch (error) {
				if (signal.aborted) throw error;
				record({ ...entry, failed: error.message });
				return reply(`No answer from this helper (${error.message}) Carry on without it and treat the point as not checked.`);
			}
		},
	}));
}

const list = () => {
	const { available, tools } = discover();
	return { available, helpers: tools.map(tool => ({ name: tool.name, label: tool.label ?? tool.name, description: tool.description ?? '' })) };
};

module.exports = { list, createTools };
