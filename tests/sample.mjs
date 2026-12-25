// A finished presentation with every kind of visual, on question slides and point slides, with and without bullets.
// The content is made up. PNG: one grey pixel, standing in for the pictures the window takes.
export const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNsaGj4DwAFhAKAjM1mJgAAAABJRU5ErkJggg==';

const SAY = 'Here is the thing people miss. The engine asks for data and then it waits.\n\nThe wire carries **nothing** while it waits, so a faster wire only makes the short part shorter. What we want is to ask again before the first answer is back. Set `ARLEN` & retry <now>.';
const slide = (kind, title, visual, bullets = [], notes = {}) => ({ kind, title, ...(visual ? { visual } : {}), bullets, notes: { say: SAY, ...notes }, minutes: 2, facts: ['T1.1'] });
const ASK = { ask: 'Who says more than half? Most people do. Give them 10 seconds.', next: 'So what would fill the gap?' };
const mark = (mark, means) => ({ mark, means });

export const visuals = {
	timeline: { kind: 'timeline', caption: 'One 256-byte read: 304 ns of waiting, then 16 ns of data', length: 320, unit: 'ns', key: [mark('#', 'waiting'), mark('*', 'data on the link')], lanes: [{ label: 'One read', spans: [{ from: 0, to: 304, mark: '#', label: 'round trip' }, { from: 304, to: 320, mark: '*', label: '16 ns of data' }] }] },
	lanes: { kind: 'timeline', caption: 'Four masters share one port', length: 450, unit: 'ns', key: [mark('#', 'request'), mark('*', 'data'), mark('x', 'refused')], lanes: ['CPU', 'Video engine', 'Copy engine 0', 'Copy engine 1'].map((label, at) => ({ label, spans: [{ from: at * 40, to: at * 40 + 150, mark: '#', label: 'address' }, { from: at * 40 + 170, to: at * 40 + 290, mark: at === 3 ? 'x' : '*', label: at === 3 ? 'no ID left' : 'data' }] })) },
	steps: { kind: 'steps', caption: 'Replies are held until the oldest read is back', key: [mark('#', 'arrived'), mark('*', 'delivered'), mark('.', 'still out')], rows: [{ label: 'After 100 ns', marks: '.#..', values: ['R0', 'R1', 'R2', 'R3'], note: 'R1 has to wait' }, { label: 'After 200 ns', marks: '.##.', values: ['R0', 'R1', 'R2', 'R3'] }, { label: 'After 300 ns', marks: '***.', values: ['R0', 'R1', 'R2', 'R3'], note: 'three at once' }] },
	grid: { kind: 'steps', caption: 'A 32-entry buffer fills up', key: [mark('#', 'in use'), mark('.', 'free'), mark('x', 'overflow')], rows: [4, 12, 20, 28, 32, 31].map((used, at) => ({ label: `${at + 1} masters active`, marks: at === 5 ? `${'#'.repeat(31)}x` : '#'.repeat(used).padEnd(32, '.'), note: `${used * 64} of 2048 bytes used` })) },
	flow: { kind: 'flow', caption: 'A read goes out and comes back', key: [mark('*', 'where it waits')], boxes: [{ id: 'm', label: 'Kernel (AXI master)' }, { id: 'n', label: 'NMU', mark: '*' }, { id: 's', label: 'NoC switch' }, { id: 'd', label: 'Memory controller' }], arrows: [{ from: 'm', to: 'n', label: 'AR request' }, { from: 'n', to: 's' }, { from: 's', to: 'd', label: 'read command' }, { from: 'n', to: 'm', label: 'R data' }, { from: 'd', to: 'n', label: 'data returns' }] },
	branch: { kind: 'flow', caption: 'Choosing an ID scheme', boxes: [{ id: 'q', label: 'Must replies keep order?' }, { id: 'one', label: 'Use a single ID' }, { id: 'many', label: 'Use one ID per stream', mark: '#' }, { id: 'buf', label: 'Add a reorder buffer' }], key: [mark('#', 'our choice')], arrows: [{ from: 'q', to: 'one', label: 'yes, always' }, { from: 'q', to: 'many', label: 'only per stream' }, { from: 'q', to: 'buf', label: 'no' }] },
	bars: { kind: 'chart', style: 'bar', caption: 'Throughput against reads in flight', unit: 'GB/s', categories: ['1 read in flight', '8 reads in flight', '16 reads in flight', '32 reads in flight'], series: [{ name: 'Throughput', values: [0.8, 6.4, 12.8, 16] }], highlight: '16 reads in flight', limit: { label: 'Link limit', value: 16 } },
	groups: { kind: 'chart', style: 'bar', caption: 'Read and write cost', unit: 'ns', categories: ['Row already open', 'Row closed', 'Another row open'], series: [{ name: 'Read', values: [20, 35, 50] }, { name: 'Write', values: [22, 38, 1055] }] },
	lines: { kind: 'chart', style: 'line', caption: 'Throughput levels off at the link limit', unit: 'GB/s', xLabel: 'Reads in flight', x: [1, 2, 4, 8, 16, 32], series: [{ name: '256-byte reads', values: [0.8, 1.6, 3.2, 6.4, 12.8, 16] }, { name: '64-byte reads', values: [0.2, 0.4, 0.8, 1.6, 3.2, 6.4] }], limit: { label: 'Link limit', value: 16 } },
	table: { kind: 'table', caption: 'What each signal does', columns: ['Signal', 'Set by', 'What it limits', 'Our value'], cells: [['`ARLEN`', 'Master', 'Beats in one burst', '16'], ['`ARID`', 'Master', 'Reads that must stay in order', '4'], ['Read issuing', 'Platform tool', 'Reads in flight per port', '32'], ['Buffer depth', '**NMU**', 'Bytes waiting for data', '2048']], hotRow: 3 },
	small: { kind: 'table', caption: 'Cost of each read', columns: ['Read', 'Cost'], cells: [['Same row', '20 ns'], ['Another row', '50 ns']] },
	code: { kind: 'code', caption: 'The setting that caps reads in flight', from: 'T1.code1', file: 'axi_cfg.tcl', hotLines: [2], text: 'set_property -dict [list \\\n  CONFIG.NUM_READ_OUTSTANDING {32} \\\n  CONFIG.ID_WIDTH {2} \\\n] [get_bd_intf_pins $kernel/M_AXI]\n...\nif { $depth < 16 && $w > 8 } { puts "too <small>" }' },
	short: { kind: 'code', caption: 'One read at a time', from: '', text: 'for (i = 0; i < n; i++)\n  sum += read(a + i);' },
	equation: { kind: 'equation', caption: 'Bandwidth from bytes in flight', tex: 'B = \\frac{N \\times S}{L}', where: [{ symbol: 'N', means: 'reads in flight' }, { symbol: 'S', means: 'bytes per read' }, { symbol: 'L', means: 'round trip' }] },
	simulator: { kind: 'simulator', caption: 'Four requests, two banks', sim: 'T1.sim1' },
};

const three = ['One read at a time', 'Each read is `256` bytes', 'The round trip takes 320 ns'];
const four = ['This first bullet shows how long a bullet can get', 'Twenty reads in flight would fill this particular link completely', 'The buffer inside the NMU allows only sixteen of them', 'So the kernel tops out at **12.8 GB/s** here'];
const LONG = 'Replies with the same ID have to come back in order, so one slow read holds the rest';

export function sample() {
	const v = visuals;
	const parts = [
		['Reads in flight', [
			slide('problem', 'How much of a 16 GB/s link does this kernel use?', v.timeline, three, ASK),
			slide('concept', 'Bandwidth is bytes in flight divided by latency', v.equation, three.slice(0, 2)),
			slide('demonstration', 'Throughput grows until sixteen reads are in flight', v.bars, three),
			slide('demonstration', 'The curve levels off at the link limit', v.lines),
			slide('concept', 'One line in our build script sets the limit', v.code, four),
			slide('problem', 'What happens when all the copy engines ask at once?', v.lanes, four, ASK),
		]],
		['IDs & ordering rules', [
			slide('concept', LONG, v.steps, three),
			slide('concept', 'The request crosses four blocks and waits in one', v.flow, three),
			slide('concept', LONG, v.branch, four),
			slide('problem', 'Which of these settings would you raise first?', v.table, [], ASK),
			slide('concept', 'An open row makes the next read cheap', v.small, three),
			slide('demonstration', 'Two banks take turns', v.simulator, three, { show: 'In the window the audience sees, click the picture and press Step twice.' }),
			slide('demonstration', 'A write to another row costs fifty times more', v.groups, three.slice(0, 2)),
			slide('concept', 'The buffer is full long before the link is', v.grid),
			slide('problem', 'Is this loop slow because of the memory or the code?', v.short, three, ASK),
			slide('concept', 'Raise reads in flight first, and IDs only for separate streams', null, four),
		]],
	];
	const topics = [{ id: 'T1', title: 'Outstanding transactions', after: [] }, { id: 'T2', title: 'IDs & ordering rules', after: ['T1'] }];
	const faq = Array.from({ length: 8 }, (_, at) => ({ question: at ? `What would you change if reply number ${at} came back late?` : 'Why not simply raise the quality-of-service setting and give this kernel more of the link?', answer: 'It orders traffic on **shared** links. Our kernel has the link to itself, and the link is idle for 304 of every 320 ns. Priority can\'t fill idle time.\n\nWhat fills it is a second request before the first answer is back.', deeper: 'The setting matters again once two masters share a port.', open: at === 1, facts: ['T1.1', 'T2.1'] }));
	const chapters = parts.map(([title, slides]) => ({ content: { slides, gaps: [] }, problems: [] }));
	chapters.push({ content: { opening: { say: SAY }, closing: { title: 'Ask again before the first answer is back', points: ['Count the bytes in flight before you touch the clock', 'Sixteen reads of 256 bytes is all that one NMU can hold for you'], say: SAY }, faq, gaps: [] }, problems: [] });
	return {
		id: 'sample', kind: 'deck', brief: { audience: 'Firmware engineers', goal: 'Pick the right settings', minutes: 60 }, note: '', banned: [], dropped: [], found: [], recap: [], topics,
		sheets: Object.fromEntries(topics.map(({ id }) => [id, { facts: [{ claim: 'The buffer holds 4,096 bytes.', certainty: 'unverified', check: 'Read page 62 of the manual.', sources: [] }], misconceptions: [], examples: [], workplace: [{ name: 'axi_cfg.tcl', about: 'the port settings', ours: true }], questions: [], gaps: [] }])),
		media: { simulators: [{ id: 'T1.sim1', topics: ['T1'], title: 'Bank simulator', notes: '', html: '<body><p>sim</p></body>' }], code: [{ id: 'T1.code1', topics: ['T1'], language: 'tcl', text: v.code.text }] },
		plan: { title: 'Choosing outstanding reads & IDs for a new AXI master', subtitle: 'Why a 16 GB/s link delivers 4, and the two settings that fix it', angle: 'a', otherAngle: 'b', example: 'c', corrections: [], references: [], later: [], approved: true, chapters: parts.map(([title, slides], at) => ({ title, topics: [topics[at].id], minutes: slides.length * 2, slides: slides.map(each => ({ kind: each.kind, title: each.title, visual: each.visual?.kind ?? 'none', shows: '' })) })) },
		chapters,
	};
}
export const views = { 'T1.sim1': { png: PNG, width: 640, height: 300 } };
