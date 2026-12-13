'use strict';
// Runs an export step by step: fact sheets, helper agents, outline, then one chapter at a time.
// Every finished step is saved at once, so a stopped export continues where it was.
const { createHash } = require('node:crypto');
const results = require('./results.cjs');
const { collect, listTopics } = require('./collect.cjs');
const { lint } = require('./lint.cjs');
const prompts = require('./prompts.cjs');

const MINUTE = 60_000;
const SHEETS_AT_ONCE = 3;
const HELPER_QUESTIONS = 20;
const WORDS_PER_TOPIC = 600;
const TOUR_WORDS = 900;

class Stopped extends Error {}

/** Topics this one rests on, directly or through others, mapped to the ids in this export. */
function prerequisites(all, id) {
	const found = new Set();
	const visit = each => { for (const need of all.find(topic => topic.id === each)?.requires ?? []) if (!found.has(need)) { found.add(need); visit(need); } };
	visit(id);
	return found;
}

/** Turns the reader's ticks into the export's topics, plus unticked topics to recap. */
function selectTopics(selection, getSession) {
	const topics = [];
	const recap = [];
	const sources = {};
	for (const { sessionId, topicIds } of selection) {
		const chat = getSession(sessionId);
		if (!chat) throw new Error('One of these lessons no longer exists.');
		const all = listTopics(chat);
		const wanted = all.filter(topic => topicIds.includes(topic.id)).map(topic => topic.id);
		if (wanted.length !== new Set(topicIds).size) throw new Error(`Some topics are no longer in "${chat.title}". Pick them again.`);
		const ids = new Map(wanted.map((id, index) => [id, `T${topics.length + index + 1}`]));
		for (const topic of collect(chat, wanted)) {
			const needs = [...prerequisites(all, topic.id)];
			topics.push({
				id: ids.get(topic.id), sessionId, nodeId: topic.id, lesson: chat.title, title: topic.title, summary: topic.summary,
				after: needs.filter(need => ids.has(need)).map(need => ids.get(need)),
			});
			sources[ids.get(topic.id)] = topic.sources;
			for (const need of topic.requires) {
				const missing = all.find(each => each.id === need);
				if (ids.has(need) || !missing || recap.some(each => each.nodeId === need && each.sessionId === sessionId)) continue;
				recap.push({ id: `P${recap.length + 1}`, sessionId, nodeId: need, title: missing.title, claim: missing.summary ? `${missing.title}: ${missing.summary}` : '', certainty: 'established' });
			}
		}
	}
	if (!topics.length) throw new Error('Pick at least one topic.');
	return { topics, recap, sources };
}

/** The topics as the models see them: facts with ids, without the ones that were replaced. */
function topicFacts(record) {
	const dropped = new Set([...record.dropped, ...record.found.flatMap(each => each.contradicts ?? [])]);
	return record.topics.filter(topic => record.sheets[topic.id]).map(topic => {
		const sheet = record.sheets[topic.id];
		return {
			...topic, ...sheet,
			afterTitles: topic.after.map(id => `${id} ${record.topics.find(each => each.id === id).title}`),
			facts: sheet.facts.map((fact, index) => ({ ...fact, id: `${topic.id}.${index + 1}` })).filter(fact => !dropped.has(fact.id)),
		};
	});
}
const allFacts = record => [...topicFacts(record).flatMap(topic => topic.facts), ...record.recap.filter(each => each.claim), ...record.found];

function createExports({ ctx, store, helpers, guide }) {
	const running = new Map(); // export id -> { controller, activity }
	const text = prompts.refresherGuide(guide);
	const changed = id => ctx.events.emit('changed', { id });
	const factIds = exportId => allFacts(store.get(exportId)).map(fact => fact.id);

	const helperTools = context => {
		const record = store.get(context.input.exportId);
		return helpers.createTools({
			directory: ctx.learning.directory, allowed: record.helpers, signal: context.signal,
			admit: () => record.helperLog.length < HELPER_QUESTIONS,
			record(entry) {
				record.helperLog.push(entry);
				if (entry.failed) { store.save(record); return ''; }
				if (context.input.purpose !== 'write') { store.save(record); return entry.answer; }
				// While writing there is no later step to turn the answer into facts, so it becomes one here.
				const fact = { id: `H${record.found.length + 1}`, claim: entry.answer.slice(0, 2000), certainty: 'inferred', helper: entry.helper, evidence: '', contradicts: [], at: entry.at };
				record.found.push(fact);
				store.save(record);
				return `Recorded as fact ${fact.id}. Cite it if you use it.\n\n${entry.answer}`;
			},
		});
	};
	const workers = [
		{ id: 'sheet', instructions: prompts.instructions.sheets, resultSchema: results.sheetSchema, validateResult: (result, { input }) => results.validateSheet(result, input) },
		{ id: 'lookup', instructions: prompts.instructions.lookup, resultSchema: results.lookupSchema, tools: helperTools, validateResult: (result, { input }) => results.validateLookup(result, { helpers: input.helpers, factIds: factIds(input.exportId) }) },
		{ id: 'outline', instructions: prompts.instructions.outline(text), resultSchema: results.outlineSchema, validateResult: (result, { input }) => results.validateOutline(result, { topics: store.get(input.exportId).topics, factIds: factIds(input.exportId) }) },
		{ id: 'writer', instructions: prompts.instructions.writer(text), resultSchema: results.chapterSchema, tools: helperTools, validateResult: (result, { input }) => results.validateChapter(result, { factIds: factIds(input.exportId) }) },
		{ id: 'checker', instructions: prompts.instructions.checker, resultSchema: results.checkSchema, validateResult: (result, { input }) => results.validateCheck(result, input) },
	];
	for (const worker of workers) ctx.cleanup(ctx.workers.register(worker));

	/** One model task. Resolves with its accepted result or throws a message worth showing. */
	async function ask(record, signal, worker, { prompt, input, model, maxTurns = 8, minutes = 20 }) {
		if (signal.aborted) throw new Stopped();
		record.calls += 1;
		const task = ctx.workers.start(worker, { requestId: `${record.id}.${worker}.${crypto.randomUUID()}`, input: { exportId: record.id, ...input }, prompt, model, purpose: 'user', maxTurns, timeoutMs: minutes * MINUTE });
		const cancel = () => ctx.workers.cancel(task.id);
		signal.addEventListener('abort', cancel, { once: true });
		try {
			const outcome = await ctx.workers.wait(task.id);
			if (outcome.status === 'succeeded') return outcome.result;
			if (signal.aborted) throw new Stopped();
			const reasons = { timeout: 'The model took too long.', max_turns: 'The model kept returning something unusable.', no_result: 'The model stopped without returning a result.' };
			throw new Error(reasons[outcome.error.code] ?? outcome.error.message);
		} finally { signal.removeEventListener('abort', cancel); }
	}

	async function readTopics(record, { signal, say }) {
		const sources = store.sources(record.id);
		const left = record.topics.filter(topic => !record.sheets[topic.id]);
		const total = record.topics.length;
		const progress = () => say(`Reading topic ${Math.min(total - record.topics.filter(topic => !record.sheets[topic.id]).length + 1, total)} of ${total}`);
		progress();
		let failure = null;
		const next = async () => {
			while (left.length && !failure) {
				const topic = left.shift();
				const prompt = prompts.sheetPrompt({ ...topic, sources: sources[topic.id] });
				const key = createHash('sha256').update(JSON.stringify([prompts.instructions.sheets, results.sheetSchema, prompt, record.models.facts])).digest('hex');
				try {
					let sheet = store.sheet(key);
					if (!sheet) {
						sheet = await ask(record, signal, 'sheet', { prompt, model: record.models.facts, input: { sourceIds: sources[topic.id].map(source => source.id) } });
						store.saveSheet(key, sheet);
					}
					record.sheets[topic.id] = sheet;
					store.save(record);
					progress();
				} catch (error) { failure ??= error; }
			}
		};
		await Promise.all(Array.from({ length: SHEETS_AT_ONCE }, next));
		if (failure) throw failure;
	}

	async function lookUp(record, { signal, say }) {
		if (record.lookedUp) return;
		const topics = topicFacts(record);
		const worthAsking = topics.some(topic => topic.workplace.length || topic.gaps.length);
		const present = helpers.list().helpers.map(each => each.name);
		const usable = record.helpers.filter(name => present.includes(name));
		if (record.helpers.length && !usable.length) record.notice = 'The helper agents you picked could not be found, so this uses the lesson alone.';
		if (usable.length && worthAsking) {
			say('Asking helper agents');
			try {
				const result = await ask(record, signal, 'lookup', { prompt: prompts.lookupPrompt({ topics, note: record.note }), model: record.models.writer, input: { helpers: usable, purpose: 'look up' }, maxTurns: HELPER_QUESTIONS + 8, minutes: 60 });
				const at = new Date().toISOString();
				for (const answer of result.answers) record.found.push({ ...answer, id: `H${record.found.length + 1}`, at });
			} catch (error) {
				// Helpers are a bonus. The export is still worth having without them.
				if (signal.aborted) throw error;
				record.notice = `Helper agents could not be used: ${error.message}`;
			}
		}
		record.lookedUp = true;
		store.save(record);
	}

	async function makeOutline(record, { signal, say }, request) {
		say(request ? 'Changing the outline' : 'Planning the outline');
		if (!request) record.dropped = [];
		const plan = await ask(record, signal, 'outline', {
			prompt: prompts.outlinePrompt({ topics: topicFacts(record), recap: record.recap, found: record.found, note: record.note, current: request ? record.plan : null, feedback: request }),
			model: record.models.writer,
		});
		record.dropped = [...new Set([...record.dropped, ...plan.corrections.map(each => each.wrong)])];
		record.plan = { ...plan, approved: false };
		record.title = plan.title;
		record.chapters = [];
	}

	async function writeChapter(record, { signal, say }, { index, request }) {
		const chapter = record.chapters[index];
		const spec = record.plan.chapters[index];
		const kept = new Set(record.plan.chapters.flatMap(each => each.topics));
		const facts = topicFacts(record).filter(topic => kept.has(topic.id));
		const topics = spec.topics.length ? facts.filter(topic => spec.topics.includes(topic.id)) : facts;
		const limit = spec.topics.length ? spec.topics.length * WORDS_PER_TOPIC : TOUR_WORDS;
		const number = `chapter ${index + 1}`;
		const shared = () => ({ plan: record.plan, index, topics, recap: record.recap, found: record.found, note: record.note, limit, earlier: record.chapters.slice(0, index).map((each, at) => ({ title: record.plan.chapters[at].title, content: each.content })).filter(each => each.content) });
		const write = extra => ask(record, signal, 'writer', { prompt: prompts.writePrompt({ ...shared(), ...extra }), model: record.models.writer, input: { purpose: 'write' }, maxTurns: 12, minutes: 45 });
		const check = async content => {
			const byCode = lint(content, { facts: allFacts(record), limit, needsFigure: !!spec.figure.trim() });
			const { problems } = await ask(record, signal, 'checker', { prompt: prompts.checkPrompt({ ...shared(), topics: facts, content }), model: record.models.writer, input: { blockCount: content.blocks.length } });
			return { byCode, byModel: problems };
		};
		const draft = chapter.draft ??= { step: 'write' };
		if (draft.step === 'write') {
			say(request ? `Changing ${number}` : `Writing ${number}`);
			draft.content = await write(request ? { current: chapter.content, request } : {});
			draft.step = 'check';
			store.save(record);
		}
		if (draft.step === 'check') {
			say(`Checking ${number}`);
			const { byCode, byModel } = await check(draft.content);
			draft.problems = [...byCode, ...byModel];
			draft.recheck = byModel.some(each => each.kind === 'fact');
			draft.step = draft.problems.length ? 'fix' : 'done';
			store.save(record);
		}
		if (draft.step === 'fix') {
			say(`Fixing ${number}`);
			draft.fixed = draft.problems.length;
			draft.content = await write({ current: draft.content, problems: draft.problems });
			draft.step = 'recheck';
			store.save(record);
		}
		if (draft.step === 'recheck') {
			// A wrong fact is worth a second look by the model. An unclear sentence is not.
			if (draft.recheck) {
				say(`Checking ${number} again`);
				const { byCode, byModel } = await check(draft.content);
				draft.problems = [...byCode, ...byModel];
			} else draft.problems = lint(draft.content, { facts: allFacts(record), limit, needsFigure: !!spec.figure.trim() });
		}
		if (chapter.content) chapter.previous = { content: chapter.content, problems: chapter.problems, fixed: chapter.fixed };
		Object.assign(chapter, { content: draft.content, problems: draft.problems ?? [], fixed: draft.fixed ?? 0 });
		delete chapter.draft;
	}

	const jobs = {
		async prepare(record, tools) { await readTopics(record, tools); await lookUp(record, tools); await makeOutline(record, tools); },
		outline: (record, tools, job) => makeOutline(record, tools, job.request),
		chapter: writeChapter,
	};

	/** Starts a job and returns at once. The record says what is left if it doesn't finish. */
	function run(record, job) {
		if (running.has(record.id)) throw new Error('This export is already working. Wait for it or stop it first.');
		const controller = new AbortController();
		const state = { controller, activity: '' };
		running.set(record.id, state);
		record.job = job;
		record.error = null;
		const say = activity => { state.activity = activity; changed(record.id); };
		(async () => {
			try {
				store.save(record);
				await jobs[job.type](record, { signal: controller.signal, say }, job);
				record.job = null;
			} catch (error) {
				if (ctx.signal.aborted) return; // LearnHarness is closing. The saved job is offered again next time.
				if (!(error instanceof Stopped)) record.error = error.message;
			} finally { running.delete(record.id); }
			try { store.save(record); } catch (error) { record.error = `The export could not be saved: ${error.message}`; }
			changed(record.id);
		})();
	}

	const idle = id => {
		const record = store.get(id);
		if (running.has(id)) throw new Error('Wait for this export to finish what it is doing, or stop it first.');
		return record;
	};
	const chapterOf = (record, index) => {
		if (!record.chapters[index]) throw new Error('There is no such chapter.');
		return record.chapters[index];
	};

	return {
		create({ selection, note, models, helpers: wanted }) {
			const { topics, recap, sources } = selectTopics(selection, id => ctx.learning.getSession(id));
			const record = store.create({
				title: topics.length === 1 ? topics[0].title : `${topics[0].title} and ${topics.length - 1} more`,
				topics, recap, note, models, helpers: wanted, helperLog: [], found: [], lookedUp: false, notice: null,
				sheets: {}, dropped: [], plan: null, chapters: [], job: null, error: null, calls: 0,
			}, sources);
			run(record, { type: 'prepare' });
			return record.id;
		},
		changeOutline(id, request) {
			const record = idle(id);
			if (!record.plan || record.plan.approved) throw new Error('This outline can no longer be changed.');
			run(record, { type: 'outline', request });
		},
		/** The reader's own renames, moves and removals, then approval. */
		approve(id, { title, chapters }) {
			const record = idle(id);
			if (!record.plan || record.plan.approved) throw new Error('This outline has already been approved.');
			const next = chapters.map(({ from, title: name }) => {
				const chapter = record.plan.chapters[from];
				if (!chapter) throw new Error('That chapter is not in the outline.');
				return { ...chapter, title: name.trim() || chapter.title };
			});
			if (!next.length) throw new Error('Keep at least one chapter.');
			if (new Set(chapters.map(each => each.from)).size !== chapters.length) throw new Error('A chapter appears twice.');
			const kept = new Set(next.flatMap(chapter => chapter.topics));
			const problems = results.outlineProblems(next, record.topics.filter(topic => kept.has(topic.id)));
			if (problems.length) throw new Error(problems.join('\n'));
			record.plan = { ...record.plan, title: title.trim() || record.plan.title, chapters: next, approved: true };
			record.title = record.plan.title;
			record.chapters = next.map(() => ({ content: null, problems: [], fixed: 0 }));
			run(record, { type: 'chapter', index: 0 });
		},
		write(id, index) {
			const record = idle(id);
			const chapter = chapterOf(record, index);
			if (chapter.content) throw new Error('This chapter is already written.');
			if (record.chapters.slice(0, index).some(each => !each.content)) throw new Error('Write the earlier chapters first, because this one builds on them.');
			run(record, { type: 'chapter', index });
		},
		change(id, index, request) {
			const record = idle(id);
			const chapter = chapterOf(record, index);
			if (!chapter.content) throw new Error('This chapter is not written yet.');
			if (!request.trim()) throw new Error('Say what you want changed.');
			delete chapter.draft; // an unfinished change is replaced by this one
			run(record, { type: 'chapter', index, request: request.trim() });
		},
		/** Swaps a chapter with its previous version, so it can be undone too. */
		swap(id, index) {
			const record = idle(id);
			const chapter = chapterOf(record, index);
			if (!chapter.previous) throw new Error('There is no earlier version.');
			const { previous, content, problems, fixed } = chapter;
			Object.assign(chapter, previous, { previous: { content, problems, fixed } });
			store.save(record);
			changed(id);
		},
		resume(id) {
			const record = idle(id);
			if (!record.job) throw new Error('There is nothing left to continue.');
			run(record, record.job);
		},
		/** Gives up on an unfinished change and keeps the version that was there before it. */
		dismiss(id) {
			const record = idle(id);
			if (!canDismiss(record)) throw new Error('This step is still needed. Continue it instead.');
			if (record.job.type === 'chapter') delete record.chapters[record.job.index].draft;
			record.job = null;
			record.error = null;
			store.save(record);
			changed(id);
		},
		stop(id) { running.get(id)?.controller.abort(); },
		list: () => store.list().map(record => ({ id: record.id, title: record.title, createdAt: record.createdAt, topics: record.topics.length, state: stateOf(record) })),
		view(id) {
			const record = store.get(id);
			const facts = Object.fromEntries(allFacts(record).map(fact => [fact.id, {
				claim: fact.claim, certainty: fact.certainty, check: fact.check, helper: fact.helper, at: fact.at, evidence: fact.evidence,
				from: record.topics.find(topic => topic.id === fact.id.split('.')[0])?.title,
			}]));
			const replaced = record.found.flatMap(answer => (answer.contradicts ?? []).map(wrong => {
				const [topic, number] = wrong.split('.');
				return { was: record.sheets[topic]?.facts[number - 1]?.claim, now: answer.claim, helper: answer.helper, at: answer.at };
			}));
			return {
				id, title: record.title, createdAt: record.createdAt, state: stateOf(record), activity: running.get(id)?.activity ?? null, error: record.error, notice: record.notice, calls: record.calls, canDismiss: !running.has(id) && canDismiss(record),
				topics: record.topics.map(({ id: key, title, lesson, after }) => ({ id: key, title, lesson, after })),
				workplace: [...new Map(record.topics.flatMap(topic => record.sheets[topic.id]?.workplace ?? []).map(each => [each.name, each])).values()], replaced, questionsAsked: record.helperLog.length,
				plan: record.plan, chapters: record.chapters.map(({ content, problems, fixed, previous }) => ({ content, problems, fixed, hasPrevious: !!previous })), facts,
			};
		},
		/** The lesson text behind one fact, so a claim can be checked. */
		sources(id, factId) {
			const record = store.get(id);
			const [topicId, number] = String(factId).split('.');
			const fact = record.sheets[topicId]?.facts[number - 1];
			if (!fact) return [];
			return (store.sources(id)[topicId] ?? []).filter(source => fact.sources.includes(source.id)).map(({ kind, text: body }) => ({ kind, text: body }));
		},
	};

	function canDismiss({ job, plan, chapters }) {
		return job?.type === 'outline' ? !!plan : job?.type === 'chapter' && !!chapters[job.index].content;
	}
	function stateOf(record) {
		if (running.has(record.id)) return 'working';
		if (record.job) return 'stopped';
		if (!record.plan?.approved) return 'outline';
		return record.chapters.every(chapter => chapter.content) ? 'done' : 'writing';
	}
}

module.exports = { createExports, selectTopics, topicFacts, allFacts };
