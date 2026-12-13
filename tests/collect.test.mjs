import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { lesson } from './lesson.mjs';
const { listTopics, collect, relevantResearch } = createRequire(import.meta.url)('../src/collect.cjs');

const textOf = topic => topic.sources.map(source => source.text).join('\n');

test('topics come in teaching order with how far the lesson got', () => {
	assert.deepEqual(listTopics(lesson()).map(topic => [topic.id, topic.status]), [['row', 'taught'], ['bank', 'taught'], ['map', 'started'], ['refresh', 'not reached'], ['power', 'not reached']]);
});

test('a message between two topics goes to both, and a reopened topic keeps its later text', () => {
	const [row, bank, map] = collect(lesson(), ['row', 'bank', 'map']);
	for (const topic of [row, bank]) assert.match(textOf(topic), /each has its own row buffer/);
	assert.match(textOf(row), /And a third read/);
	assert.match(textOf(map), /ddr_map\.tcl/);
	assert.doesNotMatch(textOf(map), /Opening another row costs/);
	assert.doesNotMatch(textOf(row), /Welcome/, 'text from before the plan belongs to no topic');
});

test('side chats, simulators and questions are kept without scores or simulator code', () => {
	const [row] = collect(lesson(), ['row']);
	const kinds = new Set(row.sources.map(source => source.kind));
	for (const kind of ['lesson', 'question', 'side chat', 'simulator', 'learner', 'learner question', 'research']) assert.ok(kinds.has(kind), kind);
	assert.match(textOf(row), /Wrong: bad \(a real stumbling point\)/);
	assert.match(textOf(row), /Right: good/);
	assert.doesNotMatch(textOf(row), /secret html|73/);
	assert.deepEqual(row.sources.map(source => source.id), row.sources.map((_, index) => `S${index + 1}`));
});

test('topics the lesson never reached are refused', () => {
	assert.throws(() => collect(lesson(), ['refresh']), /never reached "Refresh"/);
	assert.throws(() => collect(lesson(), ['nope']), /no topic/);
});

test('research is chosen by shared words and kept within its limit', () => {
	const research = ['rows and banks share a buffer', 'unrelated cooking recipe', 'banks bank buffer detail'].map(text => ({ text }));
	assert.deepEqual(relevantResearch(research, 'banks have a row buffer', 1000).map(item => item.text), [research[0].text, research[2].text]);
	assert.equal(relevantResearch(research, 'banks have a row buffer', 25).length, 1);
});
