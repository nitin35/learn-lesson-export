'use strict';
// The facts an export may use, as the models see them.

/** Topics with their fact ids, without the facts that were replaced. */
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

module.exports = { topicFacts, allFacts };
