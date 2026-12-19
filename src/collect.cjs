'use strict';
// Reads one saved session and groups its material by plan topic. No model is involved.

const RESEARCH_LIMIT = 9000; // characters of research given to one topic

const words = text => text.toLowerCase().match(/[a-z0-9_]{3,}/g) ?? [];
const partsOf = message => (Array.isArray(message.content) ? message.content : []);

/** Quiz calls joined with their answers, in the order they were asked. */
function readQuizzes(messages) {
	const answers = new Map();
	for (const message of messages) {
		if (message.role === 'toolResult' && message.toolName === 'quiz') answers.set(message.toolCallId, message.details ?? {});
	}
	const quizzes = new Map();
	for (const message of messages) {
		if (message.role !== 'assistant') continue;
		for (const part of partsOf(message)) {
			if (part.type !== 'toolCall' || part.name !== 'quiz') continue;
			const answer = answers.get(part.id);
			quizzes.set(part.id, { nodeId: part.arguments?.nodeId, args: part.arguments ?? {}, answer, answered: !!answer && (Array.isArray(answer.answers) || answer.dontKnow === true) });
		}
	}
	return quizzes;
}

/** The plan's topics in teaching order, each with how far the lesson got. */
function listTopics(chat) {
	const nodes = chat.tree?.nodes ?? [];
	const edges = chat.tree?.edges ?? [];
	const order = [];
	const state = new Map();
	for (const quiz of readQuizzes(chat.messages).values()) {
		if (!nodes.some(node => node.id === quiz.nodeId)) continue;
		if (!order.includes(quiz.nodeId)) order.push(quiz.nodeId);
		if (quiz.answered) state.set(quiz.nodeId, 'taught');
		else if (!state.has(quiz.nodeId)) state.set(quiz.nodeId, 'started');
	}
	for (const node of nodes) if (!order.includes(node.id)) order.push(node.id);
	return order.map(id => {
		const node = nodes.find(each => each.id === id);
		return {
			id,
			title: node.title,
			summary: node.summary ?? '',
			status: state.get(id) ?? 'not reached',
			requires: edges.filter(edge => edge.to === id).map(edge => edge.from),
		};
	});
}

function quizText({ args, answer }) {
	const options = answer?.options ?? args.options ?? [];
	const right = new Set(answer?.correctIndices ?? []);
	const picked = new Set((answer?.answers ?? []).map(each => each.index));
	const lines = [`Question: ${args.question ?? ''}`];
	options.forEach((option, position) => {
		const index = option.index ?? position + 1;
		const isRight = right.size ? right.has(index) : option.value !== undefined && option.value === args.correctAnswer;
		lines.push(`${isRight ? 'Right' : 'Wrong'}: ${option.label}${!isRight && picked.has(index) ? ' (a real stumbling point)' : ''}`);
	});
	if (args.explanation ?? answer?.explanation) lines.push(`Explanation: ${args.explanation ?? answer.explanation}`);
	return lines.join('\n');
}

/** Splits a research brief into paragraphs of a useful size. */
function researchParagraphs(result) {
	const out = [];
	let buffer = '';
	for (const piece of String(result.brief ?? result.text ?? '').split(/\n\s*\n/)) {
		if (buffer && buffer.length + piece.length > 900) { out.push(buffer); buffer = ''; }
		buffer += (buffer ? '\n\n' : '') + piece;
	}
	if (buffer.trim()) out.push(buffer);
	return out;
}

/**
 * Turns the transcript into a flat list of items and the topics each belongs to.
 * The quiz before and the quiz after an item say where it sits. Between two
 * topics the same message often explains the last answer and opens the next
 * topic, so it goes to both.
 */
function readItems(chat) {
	const { messages } = chat;
	const quizzes = readQuizzes(messages);
	const known = new Set((chat.tree?.nodes ?? []).map(node => node.id));
	const sides = new Map();
	for (const thread of chat.sideChats ?? []) {
		const id = thread.anchor?.messageId;
		sides.set(id, [...(sides.get(id) ?? []), thread]);
	}
	const firstQuiz = messages.findIndex(message => partsOf(message).some(part => part.type === 'toolCall' && part.name === 'quiz'));
	let planned = -1; // the last plan made before teaching began
	messages.forEach((message, index) => {
		if ((firstQuiz < 0 || index < firstQuiz) && partsOf(message).some(part => part.type === 'toolCall' && part.name === 'plan_init')) planned = index;
	});

	const items = [];
	const research = [];
	const learner = [];
	let previous = null;
	let waiting = []; // items since the last quiz, still missing their next topic
	const add = (kind, messageId, text, extra) => {
		if (!text?.trim()) return;
		const item = { kind, messageId, text: text.trim(), topics: new Set(previous ? [previous] : []), ...extra };
		items.push(item);
		waiting.push(item);
	};
	messages.forEach((message, index) => {
		const teaching = index > planned;
		if (message.role === 'user') {
			const text = typeof message.content === 'string' ? message.content : partsOf(message).filter(part => part.type === 'text').map(part => part.text).join('\n');
			if (text.trim()) learner.push({ kind: 'learner', messageId: message.id, text: text.trim() });
		} else if (message.role === 'assistant') {
			for (const part of partsOf(message)) {
				if (part.type === 'text' && teaching) add('lesson', message.id, part.text);
				if (part.type !== 'toolCall') continue;
				if (part.name === 'send_to_user' && teaching) add('lesson', message.id, part.arguments?.message);
				if (part.name === 'quiz') {
					const quiz = quizzes.get(part.id);
					// A topic that a later plan dropped marks no place, so text around it stays with its neighbours.
					const marksPlace = known.has(quiz.nodeId);
					if (marksPlace) {
						for (const item of waiting) item.topics.add(quiz.nodeId);
						previous = quiz.nodeId;
					}
					add('question', message.id, quizText(quiz));
					if (marksPlace) waiting = [];
					for (const said of [quiz.answer?.readingThinking, quiz.answer?.thinking]) {
						if (said?.includes('?')) items.push({ kind: 'learner question', messageId: message.id, text: said.trim(), topics: new Set(previous ? [previous] : []) });
					}
				}
			}
		} else if (message.role === 'custom' && message.customType === 'subagent-steer') {
			const { kind, result } = message.details ?? {};
			if (!result || typeof result !== 'object') return;
			if (kind === 'demo') add('simulator', message.id, `${result.title}\n${result.notes ?? ''}`, typeof result.html === 'string' ? { html: result.html } : {});
			else if (kind === 'visual') add('figure', message.id, result.notes);
			else for (const text of researchParagraphs(result)) research.push({ kind: kind === 'research' ? 'research' : 'helper', messageId: message.id, text });
		}
		for (const thread of sides.get(message.id) ?? []) {
			add('side chat', message.id, thread.messages.map(each => `${each.role === 'user' ? 'Asked' : 'Answered'}: ${each.text}`).join('\n\n'));
		}
	});
	return { items, research, learner };
}

/** Picks the research paragraphs that share the most distinctive words with a topic. */
function relevantResearch(research, text, limit = RESEARCH_LIMIT) {
	const paragraphs = research.map(item => ({ item, set: new Set(words(item.text)) }));
	const frequency = new Map();
	for (const { set } of paragraphs) for (const word of set) frequency.set(word, (frequency.get(word) ?? 0) + 1);
	const wanted = new Set(words(text));
	const scored = paragraphs.map(({ item, set }, index) => {
		let score = 0;
		for (const word of set) if (wanted.has(word)) score += Math.log((research.length + 1) / frequency.get(word));
		return { item, index, score: score / Math.sqrt(set.size + 1) };
	}).filter(each => each.score > 0).sort((a, b) => b.score - a.score);
	const kept = [];
	let used = 0;
	for (const each of scored) {
		if (used + each.item.text.length > limit) continue;
		kept.push(each);
		used += each.item.text.length;
	}
	return kept.sort((a, b) => a.index - b.index).map(each => each.item);
}

/** Everything the lesson says about each chosen topic, with local source ids S1, S2, … */
function collect(chat, topicIds) {
	const topics = listTopics(chat);
	const { items, research, learner } = readItems(chat);
	return topicIds.map(id => {
		const topic = topics.find(each => each.id === id);
		if (!topic) throw new Error(`This lesson has no topic called "${id}".`);
		const own = items.filter(item => item.topics.has(id));
		if (topic.status === 'not reached' || !own.length) throw new Error(`The lesson never reached "${topic.title}".`);
		const text = own.map(item => item.text).join('\n');
		const all = [...own, ...relevantResearch(research, `${topic.title} ${text}`), ...learner];
		return { ...topic, sources: all.map((item, index) => ({ id: `S${index + 1}`, kind: item.kind, messageId: item.messageId, text: item.text, ...(item.html ? { html: item.html } : {}) })) };
	});
}

/** What a slide can reuse from the collected sources: simulators, and blocks of code or plain text to quote. */
function mediaOf(sources) {
	const simulators = [];
	const code = [];
	for (const [topicId, list] of Object.entries(sources)) {
		let sims = 0;
		let blocks = 0;
		for (const { kind, text, html } of list) {
			if (html) {
				// A simulator often sits between two topics and belongs to both. It is one simulator.
				const same = simulators.find(each => each.html === html);
				if (same) same.topics.push(topicId);
				else { const [title, ...notes] = text.split('\n'); simulators.push({ id: `${topicId}.sim${sims += 1}`, topics: [topicId], title, notes: notes.join('\n').trim(), html }); }
			}
			if (kind === 'learner') continue;
			for (const [, language, body] of text.matchAll(/^```([\w+-]*)[^\n]*\n([\s\S]*?)^```/gm)) {
				const lines = body.replace(/\s+$/, '');
				if (language === 'mermaid' || !lines || lines.split('\n').length > 60) continue;
				const same = code.find(each => each.text === lines);
				if (same) same.topics.push(topicId);
				else code.push({ id: `${topicId}.code${blocks += 1}`, topics: [topicId], language, text: lines });
			}
		}
	}
	return { simulators, code };
}

module.exports = { listTopics, collect, readItems, relevantResearch, mediaOf };
