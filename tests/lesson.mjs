// A small invented lesson with the message shapes LearnHarness saves.
let count = 0;
const id = () => `msg_${(count += 1)}`;
const said = message => ({ id: id(), role: 'assistant', content: [{ type: 'toolCall', id: id(), name: 'send_to_user', arguments: { message } }] });
const steer = (kind, result) => ({ id: id(), role: 'custom', customType: 'subagent-steer', details: { kind, result } });
const plan = () => ({ id: id(), role: 'assistant', content: [{ type: 'toolCall', id: id(), name: 'plan_init', arguments: {} }] });
function quiz(nodeId, question, { right = true, thinking = '', answered = true } = {}) {
	const call = id();
	const asked = { id: id(), role: 'assistant', content: [{ type: 'toolCall', id: call, name: 'quiz', arguments: { type: 'check', nodeId, question, options: [{ label: 'good', value: 'a' }, { label: 'bad', value: 'b' }], correctAnswer: 'a', explanation: `Because of ${nodeId}.` } }] };
	if (!answered) return [asked];
	return [asked, { id: id(), role: 'toolResult', toolName: 'quiz', toolCallId: call, details: {
		kind: 'quiz', options: [{ index: 1, label: 'bad' }, { index: 2, label: 'good' }], correctIndices: [2], answers: [{ index: right ? 2 : 1 }], correct: right, confidence: 73, thinking } }];
}

export function lesson() {
	const side = said('A row stays open after a read. Opening another row costs 30 ns.');
	return {
		id: 'chat_one', title: 'Memory lesson',
		tree: {
			nodes: [{ id: 'row', title: 'Open rows', summary: 'One row per bank.' }, { id: 'bank', title: 'Banks' }, { id: 'map', title: 'Address maps', summary: 'Which bits pick the bank.' }, { id: 'refresh', title: 'Refresh' }, { id: 'power', title: 'Power' }],
			edges: [{ from: 'row', to: 'bank' }, { from: 'bank', to: 'map' }, { from: 'map', to: 'power' }],
		},
		sideChats: [{ id: 's', anchor: { messageId: side.id }, messages: [{ role: 'user', text: 'Is a row a page?' }, { role: 'assistant', text: 'Yes, same thing.' }] }],
		messages: [
			{ id: id(), role: 'user', content: 'Teach me DRAM.' },
			said('Welcome. Let me plan this.'),
			steer('research', { brief: '# Rows\n\nA row buffer holds 2 KB per bank.\n\nRefresh blocks a bank for 280 ns.', sources: [] }),
			plan(),
			side,
			...quiz('row', 'What does a second read in the same row cost?', { right: false, thinking: 'Is it the column delay only?' }),
			steer('demo', { title: 'Row simulator', html: '<b>secret html</b>', notes: 'Shows open and closed rows.' }),
			said('That read pays the column delay. Now, banks: each has its own row buffer.'),
			...quiz('bank', 'Why do banks help?'),
			said('Back to rows for a moment, then address maps.'),
			...quiz('row', 'And a third read?'),
			said('The map decides which bits choose the bank, set in ddr_map.tcl.'),
			...quiz('gone', 'A question about a topic that was dropped from the plan'),
			...quiz('map', 'Where do the bank bits go?', { answered: false }),
		],
	};
}
