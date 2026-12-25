# Lesson Export: specification

Status: fifth draft, 2026-12-25, with your feedback so far. Version 0.3 of the plugin is built. It covers the writing part of stage 2, all of stage 3, and PowerPoint files with the built-in look from stage 4 in [section 8](#8-scope-and-order-of-work).

Lesson Export is a LearnHarness plugin. You pick topics from your past lessons, choose an output, and it writes one of two things:

1. **A refresher**: a piece of technical writing that gives you the same knowledge back in a new form.
2. **A presentation**: slides, presenter notes and an audience FAQ, so you can teach the material to your team.

Companion documents: [writing-guide.md](writing-guide.md) holds the rules the writing agent follows, and [research.md](research.md) holds the sources behind them.

## Decisions

Agreed on 2026-12-13:

| Question | Decision |
| --- | --- |
| What you select | Topics on a session's plan map, across one or more sessions |
| Deck format | HTML and PowerPoint, both made from the same deck content |
| Sources | Technical facts come only from the lesson, the research it used, any note you add, and answers from helper agents. Analogies, stories and worked numbers can be new. |
| Refresher length | About 1 hour for a full session: 12,000 to 15,000 words for 25 topics, at most 600 each, which you confirmed after the first run. This is a ceiling, not a quota. |
| Voice and slide style | The samples in sections 3 and 4 are the target, guided by three books you enjoy: *Algorithms in a Nutshell* for its visuals, *The C Programming Language* for saying a lot in few words, and *Programming in Lua* for how it raises the difficulty ([writing guide](writing-guide.md#the-style-to-aim-for)) |
| PowerPoint template | Optional. You can pick a template file from disk; otherwise the deck uses a clean built-in theme. |
| Workplace and code references | Allowed in presentations, because they ground the audience |
| Helper agents | The export agent can use subagents added by your other plugins, such as your workspace agent. Best effort: if none can be reached, the export carries on without them. |
| LearnHarness's own subagents | Not in version 1: web research, demo builder, figure maker and PDF reader |

Section 9 lists what is still open.

## 1. What your lessons look like

I read a backup copy of three real sessions. These findings shaped the design.

| Finding | What it means for the plugin |
| --- | --- |
| Every quiz names the plan topic it tests, and in a finished session the quizzes cover every topic. | Lesson text can be matched to topics without asking a model to guess. |
| A session can stop partway. Some planned topics then have answered quizzes, one may be just starting, and the rest have no lesson text. | The picker must show which topics were taught. A plan is not a lesson. |
| A topic can reopen later, for example when the learner asks for a visualizer. | Text is grouped by topic, not cut at one start and one end point. |
| The message after a topic's last quiz usually explains that answer and then opens the next topic. | Boundary messages go to both topics. |
| The lesson corrects itself as research arrives, and ends with nine points marked unverified. | Later statements win over earlier ones. Unverified points keep that label all the way to the output. |
| The text is full of lesson talk: "Resolving your prediction" appears 30 times, "in the simulator" 17 times. | This is checked by code and must be zero in the output. |
| The AXI/NoC session has 12 self-contained simulators. None loads anything from the internet. | They can be embedded in the refresher and the HTML deck, and will work offline. |
| Lessons already cite real code, down to the file and the line in a vendor's reference design. The learner's own hardware may differ from that design. | Decks can point at real files and settings. Your workspace agent can check them against the current code. Any it can't check go on the list to check before you present. |
| The learner's own questions and wrong quiz answers are saved with the lesson. | These are the best available clue to what your team will ask and where they will stumble. |

## 2. Using it

**Step 1, pick topics.** A sidebar view lists your teaching sessions. Opening one shows its topics in teaching order, each marked *taught*, *started* or *not reached*. Only topics with lesson text can be ticked. "Select all taught" covers the full-session case. If you tick a topic but not one it depends on, the plugin offers to add that topic or to recap it in a sentence or two. Recap is the default.

**Step 2, choose the output.** Both outputs let you pick the model and add a free-text note, such as "skip the Vivado screens". Both also list the helper agents found in your other plugins, all ticked to begin with. Untick any you don't want; the choice is remembered. A presentation also asks for:

- **Audience**: what they already know, in your words. "Firmware engineers, know AXI basics, never opened Vivado."
- **Time**: how many minutes you have, from 10 to 240, questions included.
- **Goal**: what they should be able to do afterwards.
- **PowerPoint template** (optional): a file from your disk. You can also add or change it after the deck is written, because it affects only the look.

**Step 3, approve the outline.** Nothing long is written until you do. You see the angle (the story that carries the piece), the running example, the chapters or slides in order, and where each topic went. You also see which workplace and code references it plans to use, and anything a helper agent found that differs from the lesson. You can reorder, drop, rename, or ask for a different angle. This is the cheapest place to fix a bad result.

If the topics don't fit the time, the outline says so and proposes a split. All 25 topics of a long session at three or four slides each would be 75 to 100 slides, or several hours. That is a series, not a talk.

**Step 4, read and revise.** The result opens inside LearnHarness. You can ask for a change to one chapter or slide ("too slow", "use a DMA example") without regenerating the rest, then save the files.

## 3. The refresher

**Purpose.** You knew this once. The refresher brings it back, in prose you would choose to read over reopening the lesson.

**Keeps from the lesson:** one concept at a time, each resting on the one before it. Prerequisite order on the plan map is never broken, though chapters may group or reorder topics within it.

**Changes from the lesson:**

- It has an angle. The lesson walked up a dependency map; the refresher follows a thread, such as one slow kernel and everything that could be slowing it down.
- Its lead examples are new. The lesson's own examples are listed for the writer as already used.
- It addresses someone who has seen this before, so it skips warm-ups and goes to the reasoning.
- It is prose, not a chat log: no quizzes in the flow, no talk of a teacher, a session or your earlier mistakes.

**Structure:**

- Opening: the problem that makes the whole subject worth knowing. At most 300 words.
- A quick tour as the first chapter: the whole path once, lightly, before any part is explained in depth.
- One running example that returns through the chapters, so new ideas arrive on familiar ground.
- Chapters of two to four related topics. Each opens with a concrete situation, builds the idea, and shows what breaks without it. Each can be read alone in 5 to 12 minutes.
- At least one figure in every chapter about a process, a structure or timing. The main kind shows a whole run, one row per step, with the changed part marked. The lesson's simulators are reused where they fit.
- A concept card at the end of each chapter: the idea in a sentence, its key number or rule, a small picture, and when it matters. Together the cards make a quick reference.
- One question at each chapter's end, with the answer folded away. Re-reading on its own is a weak way to remember things, and trying to recall is a strong one ([research](research.md#learning)).
- Closing page: the few base facts everything else follows from, then the points still to verify.

**Files:** one self-contained HTML file that works offline, plus Markdown.

**Sample of the intended voice**, from *Latency, throughput, bytes in flight*:

> A kernel reads DDR in 256-byte bursts. It sends one request, waits for the data, then sends the next. The round trip takes 320 ns, and the NoC link between them moves 16 bytes every nanosecond. How much of that link does the kernel use?
>
> The burst crosses the link in 16 ns. For the other 304 ns nothing crosses at all. The link is busy 5% of the time, so the kernel gets 5% of 16 GB/s, which is 0.8 GB/s.
>
> Doubling the link's width doesn't rescue it. The data now crosses in 8 ns and the kernel still waits out the same round trip. What the kernel needs is to ask again before the first answer comes back. Twenty requests in flight would fill the link exactly: 20 × 256 bytes every 320 ns.
>
> It won't get to twenty. The NMU has to reserve space for every read it has sent out, and it has room for 4,096 bytes. That is sixteen of our bursts. The kernel tops out at 12.8 GB/s on a 16 GB/s link, and no bandwidth setting will move it.
>
> *To verify: PG406 gives that buffer as 64 × 64 bytes on page 14 and 64 × 32 on page 62. The lesson used the larger figure.*

## 4. The presentation

**Purpose.** You stand up and teach this to colleagues, and you are ready for their questions.

**The rhythm of a topic.** The lesson's predict-then-resolve pattern becomes a short run of slides:

1. **Problem**: a question or a failure, shown and left open. You pause here.
2. **Concept**: the one idea that answers it.
3. **Demonstration**: a simulator, worked example or measurement that shows it.

A light topic may need only two of these. Asking the room to predict before a demonstration is worth the pause: people who predict first understand more than people who only watch ([research](research.md#slides)).

**What is on a slide:**

- A title. Problem slides ask a question; other slides state their point as a short sentence.
- One main visual that fills most of the slide: a diagram, timeline, table, chart, equation, code excerpt or simulator. It is really drawn on the slide. The samples below only describe it because this document is text.
- Two to four bullets of at most 10 words each. No bullets if the visual is enough.

The deck also gets a title slide, with the problem that makes the talk worth attending in its notes, and a closing slide that stays up during questions.

**Grounding in your work.** Slides may name your boards, designs, files, settings and past problems where the lesson covers them. A problem slide about a script your team maintains lands better than one about "a kernel". Three limits keep this safe:

- Names, paths, values and code are copied from the lesson, its research, your note or a helper agent's answer, never invented. If the lesson has no real example, the slide uses a generic one.
- References are about systems, not people. No colleague is named or blamed.
- The outline lists every reference, so you can remove some before showing the deck outside your team. To add one, put it in the free-text note.

**What is in the presenter notes,** under the same headings on every slide:

- **Say**: the explanation in spoken language, not a copy of the bullets.
- **Ask**: the question for the room, and what people usually answer.
- **Show**: for simulators, the exact controls to use and what to point at.
- **Watch for**: the likely misunderstanding, and how to clear it up.
- **Next**: one sentence that leads to the next slide.
- **Time**: minutes for this slide.

**The FAQ.** Between 8 and 15 questions the audience may ask, hardest first. Each has an answer you can say in about 30 seconds, a deeper follow-up, and where it comes from. Sources are the questions you asked, the wrong answers the lesson anticipated, the alternatives the design rejected, and the unverified points. Where the lesson can't answer a question, the FAQ says so and tells you where to look.

**Before you present.** A one-page list of every unverified claim, so you can check it or drop it. It also lists every workplace and code reference with the slide it is on. Each is marked either with the date a helper agent checked it, or "not checked", because your code may have changed since the lesson.

**Files:**

| File | Contents |
| --- | --- |
| HTML deck | One offline file with live simulators and a separate presenter window showing the current and next slide, notes and timer |
| PowerPoint deck | Editable text, tables, charts and diagrams, with notes in the notes pane. Equations are pictures. Simulators become a still picture plus steps. Each FAQ answer sits on a hidden slide after the last one. Uses your template if you chose one. |
| Presenter pack | Run sheet, all notes, FAQ and the pre-talk checklist, as HTML and Markdown |

**Simulators on slides.** Most of the lesson's simulators are too tall for a slide. Shrunk to fit, the text in 10 of the 12 would be under 8 pixels high. So:

- The slide shows a picture of the simulator's main figure, large enough to read. In PowerPoint that picture is all there is, with the steps in the notes.
- In the HTML deck, clicking the picture opens the live simulator over the whole window at full size, with scrolling. Closing it returns to the slide.
- You choose the moment the picture shows. While reviewing the deck, run the simulator to the state you want and press "Use this view". Some simulators are empty until you run them.
- Work the simulator in the window the audience sees. The presenter window runs its own separate copy, so clicks there don't show on the projector. The notes say so on these slides.

**Using your own PowerPoint template.** The deck takes the template's slide size, fonts, colours, logo and background. Any slides and notes already in the template are removed.

- The plugin picks a layout for each kind of slide by looking at the boxes it contains, since layout names vary by language and company. You see its choices and can change them.
- Text goes into the template's own title and text boxes, so later changes to the template's styles carry through in PowerPoint.
- If the file can't be used, such as one with a password, the plugin says why and offers the built-in theme.
- The HTML deck keeps its own theme in version 1.

**Sample slide pair:**

> **How much of a 16 GB/s link does this kernel get?** *(problem)*
> Visual: timeline of one 256-byte read, 16 ns of data in a 320 ns round trip.
> Bullets: one read at a time; 256 bytes per read; 320 ns round trip.
> *Ask:* Who says more than half? Give them ten seconds.
>
> **Bandwidth is bytes in flight divided by latency** *(concept)*
> Visual: the same timeline with twenty reads overlapping, and the formula.
> Bullets: one read in flight gives 0.8 GB/s; twenty fill the link.
> *Watch for:* "So we need a wider bus." A wider bus shortens the 16 ns, not the 320.

## 5. Rules for both outputs

1. **Every technical claim traces to a source.** Each links back to a lesson message, a research brief, your own note or a helper agent's saved answer, so you can check it. Numbers made up for an example are allowed if they are presented as an example and the arithmetic is right.
2. **Uncertainty survives.** Established, inferred and unverified are different things in the lesson, and they stay different in the output.
3. **Corrections win.** Where the lesson corrected itself, only the corrected version appears. For facts about your own systems, a helper agent's current answer wins over the lesson, and the outline shows you the difference.
4. **Your learning record stays private.** Wrong answers, confidence scores and personal remarks shape the output but are never quoted or mentioned in it. Facts you gave about your systems are different and can be used: "our design has two memory controllers" is usable, "I never understood this" is not.
5. **Lesson text goes only to the model you choose.** The plugin makes no web requests of its own in version 1. A question to a helper agent goes to whatever model and tools that agent uses, so questions carry only what is needed to answer them.
6. **Your lessons and knowledge graph are read, never changed.** Background helper agents do leave a small job record per question in LearnHarness's data folder. LearnHarness writes it, and it belongs to no lesson.

## 6. How it works

```text
collect → fact sheets → look up → outline → you approve → write → check → render
```

| Step | Who does it | Notes |
| --- | --- | --- |
| Collect | Code | Groups messages, quizzes, side chats, research briefs, simulators and your questions by topic. Saves a copy, so later changes to the lesson don't affect this export. |
| Fact sheets | Cheaper model, one task per topic | Lists facts with source and certainty, numbers, misconceptions, and examples already used. Both outputs reuse them, so a deck after a refresher skips this step. |
| Look up | Strong model, using helper agents | Checks the lesson's workplace and code references against the current state, and fills gaps the fact sheets show. Answers join the fact sheets with their source and date. Skipped if there are no helpers. |
| Outline | Strong model | Proposes the angle and structure. Code checks that every ticked topic has a place and prerequisites come first. |
| Write | Strong model, one chapter or topic at a time, in order | Each call sees the outline and everything written so far. Writing sections in parallel measurably hurts coherence. |
| Check | Code, then a separate model task | Code looks for lesson talk, stock AI phrases, length, bullet limits, missing or broken visuals, and file names that appear in no source. The model task compares each claim with the fact sheets and returns a list of problems, which the writer fixes once. Anything left is shown to you. |
| Render | Code only | The model writes content, never HTML, CSS or PowerPoint markup. For a visual it supplies the kind, labels and values, and code draws it. Layout is therefore consistent and can be fixed in one place. |

The model check also reports three things that stop a reader: a word such as "its" that could mean two things, a number without its unit, and a sentence whose link to the one before is missing. These are specific faults it has to quote, not a score.

Model opinion is not used to score style. In one study, leading models' agreement with human editors on what counts as AI slop was close to zero ([research](research.md#ai-writing)). Style is enforced by rules in code and by your reading.

**Cost.** A full 25-topic export needs roughly 45 model calls: 25 short ones for fact sheets, then one for the outline and one each to write and check about nine chapters. Fixes and your own revisions add to that. The plugin shows the planned number of calls before starting. They draw on your normal model quota.

**Interruptions.** Closing LearnHarness stops running work, and the host doesn't restart it. Finished steps are saved and the export offers to continue.

### Helper agents from other plugins

Your workspace plugin gives the teaching agent a subagent that knows your code and can run commands. The export agent should be able to use it too, and any others like it.

**How it works.** LearnHarness turns a plugin's subagent into a tool for the teaching agent. At the start of each export, the plugin asks LearnHarness for that list and hands the same tools to the export agent. Each tool carries its own description and input form, so this plugin needs no knowledge of your workspace plugin's code.

**When they are used.** Mostly in the look-up step, before you approve the outline. The writer and the fact checker can also ask when they hit a gap.

**Limits:**

- The export agent is told to ask for information only, never for changes to files or systems. That is an instruction, not a lock. What a helper is able to do is decided by its own plugin.
- At most 20 questions per export by default, because each can start a model run of its own. A question with no answer after 5 minutes is dropped and its reference is marked "not checked".
- If no helper is found, or LearnHarness changes and the list can't be read, the plugin says so once and uses the lesson alone.

**What is not covered.** LearnHarness's own four subagents (web research, demo builder, figure maker and PDF reader) are not on that list, and you decided to leave them out of version 1. Exports use the research, simulators and figures already in the lesson. Offering them later would need a small change to LearnHarness itself, made in your fork or accepted by the original project.

## 7. Fit with LearnHarness

Version 0.8.0 provides what this needs; no change to LearnHarness itself is required. All but one of these are official plugin features. Helper agents rely on an internal part of LearnHarness that could change in an update. It has been present in every release since 0.6.0.

| Need | Host feature |
| --- | --- |
| Screen and sidebar entry | `registerView`, `registerAction`, `placeAction` |
| Topic picker | `ctx.ui.mountTree` with checkboxes. The built-in knowledge picker selects graph facts, not plan topics. |
| Reading lessons | `ctx.learning.listSessions()` and `getSession()`, read-only |
| Model work | `ctx.workers`: saved tasks with checked results, cancel and progress |
| Helper agents | Not an official feature. Tools are read from the running plugin host (`agentContributions`). |
| Model choice | `ctx.ui.mountModelPicker`, starting from your configured strong and cheap models |
| In-app reading | `ctx.ui.mountMarkdown`, plus sandboxed frames for simulators |

Libraries, bundled into the plugin:

| Job | Choice | Why |
| --- | --- | --- |
| HTML deck | reveal.js 6.0.2 (MIT) | Mature, with a presenter window. Small enough to put inside one file. |
| PowerPoint file | PptxGenJS 4.0.1 (MIT) | Packs the file: its parts, the notes pages, pictures, sections, hidden slides and the workbook behind each chart |
| What is on the PowerPoint slides | Our own code, put in place with JSZip 3.10.1 (MIT) | Text, tables, charts, diagrams, layouts and theme. PptxGenJS can't do these well enough: it ignores where a layout's box should move to, breaks a paragraph that mixes fonts, and can't group shapes or attach arrows to boxes. |
| PowerPoint template | Our own code, using JSZip | PptxGenJS can't open an existing file, so its slides are moved into your template afterwards. The library made for this, pptx-automizer, failed the test ([research](research.md#tools)). |
| Diagrams | Mermaid (MIT) in refreshers, our own drawing with dagre 3.1.5 (MIT) on slides | The lessons already use Mermaid, and LearnHarness draws it. On slides it would add megabytes to every deck and can't become PowerPoint shapes. |
| Slide text | IBM Plex Sans and Mono (SIL OFL) | Inside the file, so a deck looks the same on any machine |
| Equations | KaTeX (MIT) | Same notation as the lessons. Pictures in PowerPoint, so not editable there. |

**Storage.** The plugin keeps each export's sources (selection, fact sheets, outline, text) in its own data folder. Finished files are rendered when you save them and go where you choose. Keeping them out of the data folder stops every automatic LearnHarness backup from carrying copies of your decks. The one exception is your last-used template, which is kept so you don't have to find it again.

### Technical tests

Run on 2026-12-13. Details are in [research.md](research.md#technical-tests), and the working code is in `prototypes/`.

**Passed:**

1. **Presenter window from a plain file.** A single-file deck opened from disk in Chrome. Notes, timer and slides stayed in step in both directions, with no web requests.
2. **Still pictures of simulators.** Pictures taken from inside the locked-down frame matched the real rendering for all 12 AXI/NoC simulators, before and after using their controls.
3. **Notes formatting in PowerPoint.** Notes now come out as separate paragraphs with bold section names. The file passes a strict validator.

**Still to do, with your help:**

1. **Your real template.** A prototype moved a four-slide test deck into two sample templates. Titles and bullets took on the template's fonts and colours, and the timeline, chart data, notes and hidden slide were all carried over, and both files pass the validator. In one template a fixed shape sat on top of our picture, so the plugin must detect those and keep clear. Not tested yet: opening the result in PowerPoint (it isn't installed on this Mac), `.potx` files, and a real company template.
2. **Your real workspace agent.** I tested helper agents with a stand-in plugin on scratch data. The export side found both kinds of tool: one that answers at once, and one that runs in the background. A model task inside our plugin called the background one and used its answer. No chat was created or woken. Your own plugin still has to be tried on your work machine. It could fail if its agent needs to know which lesson it was called from. The export never passes a real lesson, because the answer would then be delivered into that lesson and wake the teacher.

## 8. Scope and order of work

These are stages of building the plugin. Every refresher and deck is written by the plugin's own agent, inside LearnHarness, after you install it.

1. **Technical tests.** Three of five are done. The template test needs a copy of your template and a machine with PowerPoint. The workspace agent test needs a small test plugin installed beside your workspace plugin. Neither blocks the refresher.
2. **Refresher feature.** Picker, fact sheets, helper agents, outline approval, writing, checks, in-app reading, HTML and Markdown.
   - *Version 0.1, built:* everything up to in-app reading. It writes the first chapter after you approve the outline, and each later one when you ask, so the writing can be judged early and cheaply.
   - *Still missing:* HTML and Markdown files for refreshers, the lesson's simulators inside chapters, the small picture on concept cards, and helper agents for the fact checker. An opening and a closing page are part of the first chapter and the "Still to verify" list for now.
   - *First real run, 2026-12-13:* three AXI topics with Opus at high, three chapters, 15 model calls in about 10 minutes including one requested change. The wording of two figure descriptions had to be fixed. The fact sheet instructions changed after that run.
   - *Version 0.1.1, after your notes on that run:* you would rather read the refresher than the lesson, but it saved words in the wrong places: unclear "its", missing units, unlinked sentences, and a side case that confused. The guide now says to save words by dropping whole points, and the checks look for these faults. A fresh first chapter on the same topics, written without your notes, had none of them. The planner had also copied the guide's sample numbers, so it is now told to make its own.
3. **HTML presentation feature.** Deck, notes, FAQ, presenter pack.
   - *Version 0.2, built:* audience, time and goal; an outline with every slide, a proposed split, and real names you can untick; slides drawn as steps, timelines, diagrams, charts, tables, code, equations or simulators; notes; FAQ; the "Before you present" list; changes to one slide or a whole part; and the three files.
   - *First real run, 2026-12-13:* a 20-minute talk on outstanding reads and IDs with Opus at high. Nine slides and 14 questions took 9 model calls and about 6 minutes. It showed four faults that the sample deck had not: an equation that ran over the title, odd steps on a time axis, a crowded table, and notes that spelled out numbers without units. Changing one slide also let the checks alter its neighbours. All are fixed and have tests.
   - *Still missing:* the checks can't see a finished slide, so they judge its size from estimates. Look through the deck once before you present it.
4. **PowerPoint feature.** The same deck content through a second renderer, first with the built-in theme and then with your template.
   - *Version 0.3, built:* the built-in look. The deck has its own theme and a layout for each kind of slide, so changing a colour, a font or a layout in PowerPoint changes every slide. Steps, timelines and diagrams are grouped shapes, and a straight arrow stays attached when you move its box. Charts open their numbers with "Edit Data". Parts of the talk are sections.
   - *How sizes are decided:* PowerPoint needs fixed positions, so the plugin works out where lines break from Arial's letter widths. Titles, bullets and tables that are too long for their place get a smaller size. Tests build thousands of slides at the limits the checks allow and look for anything that leaves the slide or touches its neighbour.
   - *Still missing:* your template. It needs a copy of the real one. The file has also not been opened in PowerPoint yet.

Not in version 1: LearnHarness's own subagents, web re-checking of facts, opening your code base without a helper agent, building new simulators, PDF files (the browser's print command covers it), voice narration, picking knowledge graph facts, and practice sessions as a source.

**Done means,** tested on a copy of a finished session and one that stopped early:

- The picker marks every topic of the finished session as taught. In the other session it tells taught, started and not reached topics apart.
- A full-session refresher covers every ticked topic in at most 15,000 words. Coming in shorter is fine; padding to reach a length is a failure.
- Every chapter about a process, a structure or timing has a figure you can follow without reading the text around it.
- No lesson talk survives. None of the nine unverified points is stated as fact.
- For 20 claims picked at random, the source link supports the claim.
- Both decks open offline. PowerPoint opens its file without a repair message, every slide has notes, and no text overflows.
- With a template, the deck looks like your other decks. None of the template's old slides or notes remain, and nothing covers its fixed shapes.
- Every slide that calls for a visual has one. Every file name and setting in the deck appears in the lesson, its research, your note or a helper's answer.
- With a helper agent installed, its answers appear in the deck with a date. With none installed, the same export still finishes.
- You read one chapter and would rather have it than the lesson. If not, the writing guide changes before anything else is built.

Development follows the fork's data rules: scratch data only, and nothing is installed into your live LearnHarness without your go-ahead.

## 9. Still open

Each has a default, so none blocks the first two stages.

1. **Chapter questions.** Keep the one question at the end of each refresher chapter? The Lua book ends its chapters with exercises too. *Default: yes.*
2. **Concept cards.** Include the card at the end of each refresher chapter? It is modelled on the boxed fact sheets in *Algorithms in a Nutshell*. *Default: yes.*
