# Research notes

Gathered 2026-12-13 for [spec.md](spec.md) and [writing-guide.md](writing-guide.md). The "Read" column says how far I got: *full* means the page or paper itself, *part* means some of it directly and the rest through a summary, and *search* means only search-result excerpts. Treat *search* rows as leads, not evidence.

## Explaining and technical writing

| Source | What we take from it | Read |
| --- | --- | --- |
| Julia Evans, [Patterns in confusing explanations](https://jvns.ca/blog/confusing-explanations/) | The most practical checklist found: 13 faults, with a fix for nearly all. We use: write for one specific person, start concrete, keep an analogy to a single idea, use realistic examples, give the why, and say up front when something is the wrong way. | full |
| Olah and Carter, [Research Debt](https://distill.pub/2017/research-debt/) | Good explanation often means transforming the idea, not polishing the wording. This is why the refresher needs its own angle. | full |
| Hohman et al., [Communicating with Interactive Articles](https://distill.pub/2020/communicating-with-interactive-articles/) | Interactivity helps when it is central to the message. Only a fraction of readers interact, so the text must stand without it. | part |
| Procida, [Diátaxis: Explanation](https://diataxis.fr/explanation/) | Explanation answers a *why* question, makes connections, weighs alternatives, and keeps instructions out. | full |
| Gopen and Swan, [The Science of Scientific Writing](https://www.cs.columbia.edu/~djhsu/coms6998-f17/science-of-writing.pdf) | Start sentences with known information and end them on what is new. | search |
| Google, [Technical Writing One](https://developers.google.com/tech-writing/one/summary) | One idea per sentence, one topic per paragraph, active voice, consistent terms. | search |
| Amit Patel, [notes on explorable explanations](https://redblobgames.com/x/2306-educ432) | A sandbox without guidance is not an explanation. | search |

### Books you enjoy

You named these on 2026-12-13. I looked at the contents and about ten sample pages in all, not the whole books. The techniques are in the [writing guide](writing-guide.md#the-style-to-aim-for). The PDFs stay in `tc_references/`, outside this repository, and are never sent to the writing model.

| Book | What you like | What the sampled pages do |
| --- | --- | --- |
| *Algorithms in a Nutshell* | Visuals that explain concepts | Each algorithm gets a boxed fact sheet with its cost, steps and a picture. A second figure shows a full run, one row per step, with moved items shaded. Insertion sort and Quicksort are shown on the same small array. An unlucky Quicksort run comes before a luckier one. |
| *The C Programming Language*, 2nd edition | Concise, yet detailed | `strcpy` is written four times, from a plain array loop to the one-line idiom. Each version changes one thing and gives the reason. Only the parts that aren't obvious are explained. |
| *Programming in Lua*, 4th edition | Complexity grows gradually | Chapter 2 shows a complete eight-queens program and says the details will follow. The closures chapter asks "what does it mean?" of each new term and answers at once, then moves to a real need, sorting records by name. |

Other writers worth studying for voice: Julia Evans, [Bartosz Ciechanowski](https://ciechanow.ski), and the [Distill](https://distill.pub) archive. I found no good analysis of Ciechanowski's method, so nothing in the guide claims to follow it.

## Learning

| Source | What we take from it | Read |
| --- | --- | --- |
| Dunlosky et al. 2013, via [Dunlosky's own summary](https://www.aft.org/ae/fall2013/dunlosky) | Of ten study techniques, self-testing and spacing were rated highest. Re-reading was rated low. Hence one recall question per chapter. | search |
| Kalyuga 2007, [Expertise reversal effect](https://www.uky.edu/~gmswan3/EDC608/Kalyuga2007_Article_ExpertiseReversalEffectAndItsI.pdf) | Guidance that helps beginners can slow people who already know the subject. Hence no warm-ups in the refresher. A later meta-analysis suggests the cost to experts is smaller than the benefit to novices, so when in doubt, explain. | search |

## Slides

| Source | What we take from it | Read |
| --- | --- | --- |
| Garner, Alley et al. 2011, [Assertion-evidence slides](https://peer.asee.org/assertion-evidence-slides-appear-to-lead-to-better-comprehension-and-recall-of-more-complex-concepts.pdf) | 111 students heard the same 6-minute talk with one of two slide styles. A sentence title plus a visual beat topic titles plus bullets on complex concepts a week later (2.17 against 1.84 out of 3, p = 0.038). The immediate essay result was not significant (p = 0.098). It did worse for secondary numbers missing from the slide (39% recall against 69%). Hence: state the point in the title, and put a number on the slide if it must be remembered. | part |
| Farkas 2010, [critique of Alley](https://faculty.washington.edu/farkas/dfpubs/Farkas-Assessment%20Of%20Alleys%20Slide%20Design.pdf) | The counterweight. Says the comparison slides were poor and the effects modest, that short bullets do no harm, and that not every slide needs a visual. Still sees a good case for sentence titles. An informal note, not a study. Supports your wish to keep a few bullets. | part |
| Crouch, Fagen, Callan and Mazur 2004, [Classroom demonstrations](https://mazur.harvard.edu/presentations/classroom-demonstrations-learning-tools-or-entertainment) | Students who predicted a demonstration's outcome first understood it better than those who only watched. Figures quoted from later slides: about 61% correct with no demonstration, 70% after watching, 77% after predicting. I couldn't open the paper. | search |
| Mayer, [multimedia principles](https://www.unh.edu/teaching-learning-resource-hub/sites/default/files/media/2023-06/itow-research-based-principles-for-designing-multimedia-instruction-mayer.pdf) | Cut extra material (supported in 18 of 19 tests) and highlight what matters (26 of 28). The case against repeating narration on screen is weaker (8 of 12, small effect). | search |
| Zheng et al. 2025, [PPTAgent](https://arxiv.org/html/2501.03936v3) | Judges decks on content, design and coherence. Removing its outline step dropped coherence from 4.48 to 3.36 out of 5. Hence an approved outline. | part |

## AI writing

| Source | What we take from it | Read |
| --- | --- | --- |
| Bai et al. 2024, [LongWriter](https://arxiv.org/html/2408.07055v1) | Models struggle past about 2,000 words in one go. Planning first, then writing sections in order with everything so far in view, fixes this. Writing in parallel cost 6% in coherence. Tested on 2024 models. | part |
| Shaib et al. 2025, [Measuring AI "Slop" in Text](https://arxiv.org/html/2509.19163v2) | Low relevance, low density and wrong tone best predict a "slop" label. Three leading models barely agreed with human editors (κ about 0), so we don't use a model to score style. Human editors also disagreed with each other a good deal. | part |
| Wikipedia, [Signs of AI writing](https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing) | The habits table in the writing guide. The page warns that these are signs, not proof, and that clusters matter more than single words. | part |
| Anthropic, [Prompting best practices](https://platform.claude.com/docs/build-with-claude/prompt-engineering/claude-prompting-best-practices) | Say what to do rather than what to avoid. Give 3 to 5 examples. Put long source material before the instructions. Have the model pull out relevant quotes first. The fact sheets do that last job. | part |
| Min et al. 2023, [FActScore](https://arxiv.org/abs/2305.14251) | Check long text by splitting it into small claims and testing each against a chosen source. Our fact check works this way. | search |

## Tools

Versions and licences are from npm on 2026-12-13.

| Tool | Verdict |
| --- | --- |
| [PptxGenJS](https://github.com/gitbrent/PptxGenJS) 4.0.1, MIT | **Use.** I built a test file: notes and hidden slides work, but line breaks in notes are lost. Documentation doesn't mention equations. It can't open an existing file or template. No release since June 2025 and 240 open issues, so pin the version. Used only to pack the file, because of the faults listed under [PowerPoint file](#powerpoint-file). |
| [pptx-automizer](https://github.com/singerla/pptx-automizer) 0.9.4, MIT | **Not chosen.** It is made for filling templates, but needs Node. In my test it carried over slides, charts and notes, but I couldn't get it to attach slides to the template's own layout, and it left behind notes from the template's deleted slides. |
| [JSZip](https://stuk.github.io/jszip/), MIT or GPLv3 | **Use, with our own code, for templates.** A short prototype attached slides to the right layout in two sample templates, removed the old slides and notes, and fixed the line breaks in notes. Every internal link in both files resolved. I viewed the slides with macOS Quick Look, not PowerPoint. Quick Look shows no PptxGenJS charts, with or without a template, so charts still need a check by eye. |
| [reveal.js](https://revealjs.com/speaker-view) 6.0.2, MIT | **Use.** About 240 KB for the core script, styles and notes plugin, before a theme. |
| KaTeX 0.19.1, MIT | **Use.** Same notation as the lessons. It can also report a formula's height without a browser, which is how slides fit an equation. |
| Mermaid 12.4.1, MIT | **Refreshers only,** where LearnHarness draws it. Too large to put in every deck. |
| [dagre](https://github.com/dagrejs/dagre) 3.1.5, MIT | **Use on slides** to place boxes and arrows. Our own code draws them, so the same positions can become PowerPoint shapes. |
| Marp 4.4.0 and Slidev 53.2.1, MIT | Not needed. Good for hand-written Markdown decks, but they add a build step or fit our fixed slide types less well. |
| dom-to-pptx 2.1.3, MIT | Not chosen. Converting web pages to PowerPoint is harder to keep tidy than writing both from one source. Not tested. |
| mathml2omml 0.5.0, LGPL-3.0 | Later, if editable PowerPoint equations matter. Check the licence fit first. |
| [Vale](https://vale.sh/docs/styles), MIT | Not bundled. It is a separate program to install, and our checks are simple enough to write as code. Its rule types are a good model. |
| anti-ai-writing 2.1.0 by Tato Polanco, MIT | **Borrow from it.** You already have this Claude skill installed. Its word list can seed the style check, with credit. Its ban on all hyphenated compounds would damage technical text ("read-only", "64-byte"), so leave that out. |
| pptx skill, Apache 2.0 | **Borrow from it.** Also already installed. It documents PptxGenJS faults that corrupt files, such as `#` in colours, reused option objects and some chart label positions. |

## Using other plugins' subagents

Read from the LearnHarness 0.8.0 source and tested on scratch data on 2026-12-13. The test used a stand-in plugin and a fake local model, not your workspace plugin.

| Finding | Result |
| --- | --- |
| Can a plugin see tools that another plugin gave the teacher? | Yes, through the running plugin host: `globalThis.__lhPlugins.host.agentContributions({ chatId, agent: "teacher" }, [])`. This is internal, not part of the plugin API. It is in every release from 0.6.0 to 0.8.0 and absent from 0.5.0. |
| A tool that answers at once | Works. The answer comes straight back. |
| A background subagent (`createBackgroundTool`) | Works, with one extra step. The call returns only "dispatched" and a job ID. The answer is then read from `jobs/<id>.json` in the data folder when a `jobs-changed` event arrives. |
| Which chat ID to pass | A made-up one. LearnHarness then finds no chat to deliver to, so no teacher is woken. A real ID would put the answer into that lesson. |
| What is left behind | One small job file per background question, and one "chat not found" line in the server log. Restart recovery skips these files because it only looks at existing chats. |
| A model task in our plugin using the other plugin's subagent | Works, called through a wrapper tool that waits for the answer. |
| When the subagent fails | Its error text comes back like an answer, so the export can note it and move on. |
| Built-in research, demo, visual and PDF subagents | Not in that list. They are built separately for each teacher turn, and I found no safe way to start them from a plugin. |

## Technical tests

Run on 2026-12-13 in headless Chrome 158 on scratch copies. Not yet tried in LearnHarness's own window (Electron), Safari, Firefox or PowerPoint.

| Test | Result |
| --- | --- |
| reveal.js 6.0.2 deck in one file, opened from disk | Works. The file was about 800 KB with one simulator. The presenter window opened with S, and moving in either window moved the other. No web requests, no errors. |
| Slide keys after clicking inside a simulator | **Failed at first.** The simulator takes the keyboard, so Page Up and Page Down stop moving the slides. Fixed by a small script in each simulator that passes those keys on. Arrows and Space stay with the simulator, because sliders and buttons use them. |
| Simulator state across windows | Separate. The audience window and both presenter panes each run their own copy, with different random values. |
| Picture of a simulator from inside its frame | Works for all 12, at the start and after changing sliders, menus and steps. At most 1.25% of pixels differed noticeably, and the worst cases looked the same side by side. One was still running between the two shots. Each took under 0.15 seconds. |
| Fit on a slide | Poor. At slide width the 12 are 708 to 1,816 pixels tall. Scaled into 560 pixels, 13-pixel text ends up between 4 and 10 pixels. |
| Picture of the main figure only | Good for most. The largest canvas or SVG is cropped out. One simulator has no single drawing, so it falls back to the whole picture. Two look nearly empty until they are run. |
| Notes in PowerPoint | Works after rewriting the notes part of the file. Checked by reading it back with python-pptx: 12 paragraphs where there was 1. |
| File validity | The notes file and both template files pass the validator from the pptx skill, which looks for faults that PowerPoint refuses. It isn't proof that PowerPoint opens them. It flagged folder entries in the ZIP, which can break opening from cloud storage, so they are now removed. |

### PowerPoint file

Run on 2026-12-25 on a sample deck of 18 slides and 8 questions with every kind of visual, and on decks of random slides at the limits the checks allow.

| Test | Result |
| --- | --- |
| PptxGenJS faults found on the way | It ignores a position given to text in a layout's box. It writes a second set of paragraph settings when fonts mix in one paragraph, which is invalid. It repeats shape numbers, centres titles, and uses Office's own colours. It also keeps counting charts from one file to the next in the same session, so the second file's charts have other names. The plugin writes these parts itself and reads each chart's name from its slide. |
| File validity | Both decks pass the validator from the pptx skill. python-pptx opens the sample, and the workbook behind each chart holds the numbers the chart shows. |
| Look | Checked slide by slide in LibreOffice 26.8.4. Lines broke where the plugin had worked out they would, including titles full of wide capitals. LibreOffice reverses the legend of a chart with two sets of bars, and drops the footer's look when a layout leaves the footer empty. |
| Room | About 157,000 random slides at the limits: nothing left the slide or touched the title, the bullets or the footer. |
| Saving from LearnHarness | Works in Chrome with a scratch copy of the app: about half a second for the sample, 200 KB. Equations come out sharp, with their own fonts. |
| Not tested | PowerPoint itself, Keynote and Google Slides. |
