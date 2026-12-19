'use strict';
// Instructions for planning, writing and checking a presentation, and the text that carries its material.
const { presentationGuide, shared } = require('./prompts.cjs');
const { budget } = require('./budget.cjs');

const { SAMPLES, MATERIAL, FIGURES, block, material, topicText, recapText, extraText } = shared;

const follow = guide => `${MATERIAL}

Follow this guide:

<guide>
${guide}
</guide>

${SAMPLES}`;

const NAMES = `Real names (boards, designs, files, settings) ground the audience. Copy them exactly from the facts. Say "our" only for what is marked as the presenter's own. Talk about systems, never about a person. Never invent a name, a file or an incident.`;

const outline = guide => `You plan a talk. The presenter learned this material and will now teach it to colleagues, standing up, with slides, and then take their questions. You decide the story, the slides and their order. Someone else writes the slides after the presenter approves your plan.

${follow(guide)}

What to return:
- title: what the talk is about, plain and specific, under 60 characters.
- subtitle: one line for the first slide that says what the audience will be able to do afterwards.
- angle: the thread that makes each topic necessary in turn. Two or three sentences addressed to the presenter.
- otherAngle: one real alternative, in a sentence or two.
- example: the running example and its numbers, in two or three sentences. Prefer a real case from the facts. Every number must be possible under the facts.
- chapters: the parts of the talk, in order. One part covers one topic, or two or three that belong together.
  - title: a few words that say something.
  - topics: the ids of the topics it covers.
  - minutes: how long the part takes.
  - slides: in order. For each: its kind, its title as it will appear, the kind of visual, and in "shows" what that visual shows, with its numbers.
    - problem: a question or a failure the audience could meet at work, left open. Its title is the question. Neither the title nor the visual gives the answer away.
    - concept: the one idea that answers it. Its title states the point in a sentence.
    - demonstration: something that shows the idea working, such as a worked example, a measurement, a simulator or real code.
- later: topics that don't fit, grouped into further talks with a title and minutes each. Empty if everything fits.
- references: every real board, design, file or setting you plan to put on a slide, and what for. Leave out the products, blocks and manuals the talk itself is about. Often empty.
- corrections: pairs of facts where one topic's fact contradicts a later, better one. wrong is dropped and right is kept. Usually an empty list.

Every topic appears exactly once, in "chapters" or in "later". Topics marked "builds on" come after the topics they name. Don't plan a title slide, an agenda, a summary or a slide for questions. The first and last slide and the FAQ are made separately.

A shorter talk that explains three things well beats one that mentions nine. When time is short, move whole topics to "later" before you thin out an explanation.

${NAMES}`;

const writer = guide => `You write one part of a talk at a time: its slides, and the notes the presenter speaks from. The audience sees only the slide. The presenter sees the notes.

${follow(guide)}

Return the planned slides in order. Each has:
- kind: problem, concept or demonstration, as planned.
- title: two lines at most, 84 characters. A problem slide asks a question. Any other slide states its point.
- visual: the main thing on the slide. Leave it out only when the plan says none.
- bullets: two to four cues of at most 10 words, for what the visual can't carry. An empty list if the visual is enough. On a problem slide they give the situation, never the answer.
- notes:
  - say: 60 to 150 words of natural speech that add the reasoning the slide leaves out. It is spoken aloud, so use short sentences. Write every number in digits with its unit, as the slide shows it, so the presenter can find it while talking. Don't read the bullets out.
  - ask: the question for the room, what people usually answer first, and how long to wait. Every problem slide has one.
  - show: the exact actions and what to point at, when the visual needs walking through. For a simulator, start with "In the window the audience sees".
  - watchFor: one specific misunderstanding, and the sentence that clears it up.
  - next: one sentence that leads into the next slide.
- minutes: time for this slide. Together the slides fit the part's minutes.
- facts: the ids of the facts the slide and its notes rely on.

The visual has a kind, a caption that says in one sentence what it shows (for someone who can't see it, not printed on the slide), and the fields of its kind. Never describe a picture in words instead of supplying its values.
${FIGURES}
  On a slide, use at most 6 rows of 32 cells, or 4 lanes, or 7 boxes. Labels have at most 20 characters, notes in a row 26, boxes 30, arrows 28. A box may have a mark, such as "*" for the one that matters, and the key explains it.
- chart: amounts to compare. style "bar" has categories, one value per category in each of 1 to 3 series, and an optional highlight naming the one category that matters. style "line" is for a quantity that depends on a number: x holds increasing numbers and xLabel names them with their unit. Both need unit, and may have a limit drawn as a dashed line.
  {"kind":"chart","caption":"Bandwidth rises with reads in flight until the buffer is full.","style":"line","unit":"GB/s","x":[1,4,8,16,24],"xLabel":"reads in flight","series":[{"name":"Read bandwidth","values":[0.8,3.2,6.4,12.8,12.8]}],"limit":{"label":"link peak","value":16}}
- table: columns and cells, at most 4 columns and 5 rows. Each entry has at most 34 characters, and the longest entries of all columns together at most 84. hotRow is the number of the row that matters.
- code: an excerpt of at most 10 lines of 78 characters in "text". hotLines are the numbers of the lines that matter. To quote the material, put the id of the code block in "from", copy its lines exactly (you may drop a comment at the end of a line or cut a long line with ...), put ... on a line of its own where you leave lines out, and name the file in "file" if a fact names it. An example of your own has an empty "from" and no file, and is labelled as an illustration.
- equation: LaTeX in "tex": one formula and at most two short worked lines. Put in "where" up to 4 symbols with what they mean.
- simulator: the id of a simulator in "sim". The slide shows its main picture, and a click opens it live. Choose one only where the audience gains from seeing it react.

gaps: facts you needed and didn't have. Don't fill them in yourself.

${NAMES}
Facts marked unverified: leave them out, or say in the notes that the point still needs checking and how. Facts marked inferred: say in the notes what the inference rests on.
If you have helper tools, you may ask one for a missing fact about the presenter's own systems. Ask for information only, never for changes.`;

const ending = guide => `You finish a talk whose slides are written: what the presenter says over the title slide, the closing slide, and the answers to questions the audience may ask.

${follow(guide)}

What to return:
- opening.say: 40 to 120 words spoken while the title slide is up. Here and below, write every number in digits with its unit. Begin with the problem that makes this worth their time, and say what they will be able to do afterwards. No greeting, no biography, no list of contents.
- closing: the slide that stays up during questions. title states the one thing to remember. points: two to four things the audience can now do or should check, at most 16 words each. say: 40 to 100 words that end the talk and invite questions.
- faq: 8 to 15 questions, hardest first, in the words a sceptical colleague would use. They come from the questions and wrong ideas in the material, the alternatives the design turned down, the limits of what was said, and the unverified points. Include one about cost or alternatives and one about limits. Don't ask what a slide already answered.
  - answer: about 30 seconds of speech, 75 words at most. Start with the direct answer.
  - deeper: the detail for someone who pushes further.
  - open: true only when the facts can't answer it. Then say so in the answer, and name in "deeper" the document, test or person that could settle it.
  - facts: the ids the answer relies on.
- gaps: facts you needed and didn't have.

${NAMES}
State an unverified fact only as something that still needs checking, and say how. For an inferred one, say what it rests on.`;

const checker = `You check part of a talk against the facts it was written from, then look at it once as someone in the audience.

${MATERIAL}

The parts are numbered. First go through them and report these with kind "fact":
- a technical claim, on a slide or in its notes, that no fact supports. Support from any fact counts, not only the cited ones.
- a number, unit, name, path, setting or line of code that differs from the facts.
- arithmetic that is wrong. Recalculate every result, including the values in charts and tables.
- a visual whose marks, labels or values disagree with the slide, its notes or the facts.
- an unverified or inferred fact presented as settled.
- a cause and effect the facts don't state or imply.

Then report these with kind "clarity", only where the audience or the presenter would be lost:
- a problem slide that gives its answer away in the title, the visual or a bullet.
- a slide that uses a term, an abbreviation or a number that nothing before it has introduced, unless the audience is said to know it.
- notes that point at something the visual doesn't show.
- in the notes, a word such as "it", "this" or "one" that could mean two different things, or a number without its unit.

Don't report: short bullets that aren't sentences, an invented example that is plainly an example and calculated correctly, ordinary knowledge this audience has, or a matter of taste.

For each problem give its kind, the part's number as "block", the exact words at fault, and what is wrong in one or two sentences, including the right value if the facts give it. An empty list is the right answer for clean work. Invented problems cost the presenter a good slide.`;

function briefText({ audience, minutes, goal }) {
	const { teaching, slides } = budget(minutes);
	return [
		`Audience: ${audience || 'colleagues in the same field who have not studied this subject'}`,
		goal && `Afterwards they should be able to: ${goal}`,
		`Time: ${minutes} minutes in all. That leaves ${teaching} minutes of teaching and at most ${slides} slides. The rest is for the first and last slide and for questions.`,
	].filter(Boolean).join('\n');
}

function mediaText({ simulators, code }, wanted) {
	const mine = list => list.filter(each => each.topics.some(id => wanted.includes(id)));
	const sims = mine(simulators);
	const blocks = mine(code);
	return [
		sims.length ? `## Simulators that can go on a slide\n${sims.map(each => `[${each.id}, for ${each.topics.join(' and ')}] ${each.title}\n${each.notes}`).join('\n\n')}` : '',
		blocks.length ? `## Code and plain text that can be quoted\n${blocks.map(each => `[${each.id}, for ${each.topics.join(' and ')}]\n\`\`\`${each.language}\n${each.text}\n\`\`\``).join('\n\n')}` : '',
	].filter(Boolean).join('\n\n');
}

const facts = ({ topics, recap, found }) => [...topics.map(topic => topicText(topic, { fresh: false })), recapText(recap), extraText('Checked by helper agents. Prefer these for the presenter\'s own systems', found)];

const outlinePrompt = ({ topics, recap, found, note, brief, media, current, feedback }) => [
	material(...facts({ topics, recap, found }), mediaText(media, topics.map(topic => topic.id))),
	block('brief', briefText(brief)),
	note && `The presenter asked for this: ${note}`,
	current && `Your current plan:\n${JSON.stringify(current, null, 1)}`,
	feedback ? `The presenter wants this changed: ${feedback}\n\nRevise the plan.` : 'Plan the talk.',
].filter(Boolean).join('\n\n');

function planText({ title, subtitle, angle, example, chapters }) {
	return [`Title: ${title}`, `Subtitle: ${subtitle}`, `Thread: ${angle}`, `Running example: ${example}`,
		...chapters.map((chapter, index) => `Part ${index + 1}: ${chapter.title} (${chapter.topics.join(', ')}, ${chapter.minutes} minutes)\n${chapter.slides.map(slide => `  - ${slide.kind}: ${slide.title}`).join('\n')}`)].join('\n');
}

const notesText = ({ say, ask, show, watchFor, next }) => [['Say', say], ['Ask', ask], ['Show', show], ['Watch for', watchFor], ['Next', next]].filter(each => each[1]).map(([name, text]) => `${name}: ${text}`).join('\n');
const slideText = (slide, index) => `[${index + 1}${slide.facts.length ? `, facts ${slide.facts.join(', ')}` : ''}] ${slide.kind} slide, ${slide.minutes} min\nTitle: ${slide.title}\n${slide.visual ? `Visual: ${JSON.stringify(slide.visual)}` : 'No visual'}\n${slide.bullets.map(bullet => `- ${bullet}`).join('\n')}\n${notesText(slide.notes)}`;
const endingText = ({ opening, closing, faq }) => [
	`[1] title slide\nSay: ${opening.say}`,
	`[2] closing slide\nTitle: ${closing.title}\n${closing.points.map(point => `- ${point}`).join('\n')}\nSay: ${closing.say}`,
	...faq.map((each, index) => `[${index + 3}${each.facts.length ? `, facts ${each.facts.join(', ')}` : ''}] question${each.open ? ' the facts can\'t answer' : ''}\n${each.question}\nAnswer: ${each.answer}\nDeeper: ${each.deeper}`),
].join('\n\n');
const contentText = content => (content.slides ? content.slides.map(slideText).join('\n\n') : endingText(content));

/** What the audience has already seen, short enough to repeat in every request. */
const seenText = slides => slides.map(slide => `${slide.kind}: ${slide.title}\n${slide.visual ? `(${slide.visual.kind}: ${slide.visual.caption})\n` : ''}${slide.bullets.map(bullet => `- ${bullet}\n`).join('')}Said: ${slide.notes.say}`).join('\n\n');

function revision({ current, problems, request, slide }) {
	if (!current) return [];
	const parts = [block('current', contentText(current))];
	if (problems) parts.push(`A check found these problems:\n${problems.map(each => `- ${each.block ? `Number ${each.block}` : 'As a whole'}: "${each.quote}". ${each.problem}`).join('\n')}\n\nFix every one that is right and leave the rest as it is. Submit everything again.`);
	else parts.push(`The presenter wants this changed${slide ? ` in number ${slide}, "${(current.slides ?? [])[slide - 1]?.title ?? ''}"` : ''}: ${request}\n\nChange what that needs and leave the rest as it is. Submit everything again.`);
	return parts;
}

function slidesPrompt({ plan, index, topics, recap, found, note, brief, media, earlier, banned, ...extra }) {
	const part = plan.chapters[index];
	const next = plan.chapters[index + 1];
	return [
		material(...facts({ topics, recap, found }), mediaText(media, part.topics)),
		block('brief', briefText(brief)), block('plan', planText(plan)),
		earlier.length > 0 && block('already_shown', seenText(earlier)),
		note && `The presenter asked for this: ${note}`,
		banned.length > 0 && `The presenter doesn't want these names in the talk: ${banned.join(', ')}.`,
		`This is part ${index + 1} of ${plan.chapters.length}: "${part.title}", ${part.minutes} minutes.\n${part.slides.map((slide, at) => `${at + 1}. ${slide.kind}: "${slide.title}"\n   Visual: ${slide.visual === 'none' ? 'none' : `${slide.visual}. ${slide.shows}`}`).join('\n')}`,
		next ? `After it comes "${next.title}", which opens with "${next.slides[0]?.title}".` : 'It is the last part. After it comes the closing slide.',
		...revision(extra),
		!extra.current && 'Write its slides.',
	].filter(Boolean).join('\n\n');
}

const endingPrompt = ({ plan, topics, recap, found, note, brief, earlier, banned, ...extra }) => [
	material(...facts({ topics, recap, found })),
	block('brief', briefText(brief)), block('plan', planText(plan)), block('already_shown', seenText(earlier)),
	note && `The presenter asked for this: ${note}`,
	banned.length > 0 && `The presenter doesn't want these names in the talk: ${banned.join(', ')}.`,
	...revision(extra),
	!extra.current && 'Write the opening, the closing slide and the FAQ.',
].filter(Boolean).join('\n\n');

const checkPrompt = ({ plan, topics, recap, found, brief, media, earlier, content }) => `${material(
	...facts({ topics, recap, found }), content.slides ? mediaText(media, topics.map(topic => topic.id)) : '',
	`The running example, which may be invented: ${plan.example}`,
	earlier.length ? block('already_shown', seenText(earlier)) : '', block('talk', contentText(content)),
)}\n\n${block('brief', briefText(brief))}\n\nCheck what is inside <talk>.`;

module.exports = {
	instructions: guide => { const text = presentationGuide(guide); return { outline: outline(text), writer: writer(text), ending: ending(text), checker }; },
	outlinePrompt, slidesPrompt, endingPrompt, checkPrompt,
};
