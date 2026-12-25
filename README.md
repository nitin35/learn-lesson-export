# Lesson Export

A LearnHarness plugin that turns topics from past lessons into one of two things:

- **A refresher**: a short piece of technical writing that gives you the same knowledge back in a new form. You read it inside LearnHarness.
- **A presentation**: slides, presenter notes and answers to likely questions, saved as files you can present from without a network.

Version 0.3 covers both, with presentations as HTML and PowerPoint. Using your own PowerPoint template, and saving refreshers as files, come later. [docs/spec.md](docs/spec.md) has the full plan.

## Making a refresher

1. Open **Lesson Export** in the sidebar, leave **Refresher** selected, and tick topics from one or more lessons.
2. Choose the models. Writing deserves your best one. Reading the lesson can use a cheaper one.
3. Press **Make the outline**. Rename, move or remove chapters, or ask for a different angle.
4. Approve it. The first chapter is written, checked and fixed. Ask for the next ones when you want them.
5. Under a chapter, **Show sources** opens the facts behind each paragraph and the lesson text they came from. **Ask for a change** rewrites one chapter and keeps the version before it.

## Making a presentation

1. Choose **Presentation** and tick topics. Say who the audience is, how many minutes you have, and what they should be able to do afterwards.
2. The outline shows every slide. Rename, move or remove them. If the topics don't fit the time, it proposes a second talk. Untick any real file or board name that shouldn't be shown.
3. Approve it. The first part is written. Then take the parts one by one, or press **Write everything that's left**.
4. Read it through. **Ask for a change to this slide** leaves all the other slides as they are. On a slide with a simulator, run the simulator to the moment you want and press **Use this view**.
5. Go through **Before you present**, which lists unverified claims and real names.
6. Save the files:
   - **The HTML deck** is one file. Open it in a browser, press S for the presenter window and F for full screen. Clicking a simulator's picture opens it live.
   - **The PowerPoint deck** has the same slides, with text, tables, charts and diagrams you can edit. Equations and simulators are pictures. Each likely question has a hidden slide after the last one. During the show, type its number and press Enter.
   - **The presenter pack** has the run sheet, all notes, the questions and the list of things to check, as HTML or Markdown.

## Quota and interruptions

The calls count towards your model quota. Making an outline takes one call per topic, plus one or two. A chapter, or a part of a presentation, takes two to four. Fact sheets are reused if you pick the same topics again with the same model.

You can close LearnHarness at any point. The export reopens as **Paused** and continues from the last finished step.

## What it touches

It reads your lessons and never changes them. Its own files are in `<learning data>/plugins/lesson-export/data/`. Lesson text goes only to the models you choose. Questions to helper agents go to whatever those agents use.

Helper agents are subagents that your other plugins gave the teacher. The plugin finds them through an internal part of LearnHarness, so an update could break that. It then uses the lesson alone.

## Changing how it writes

The writing agent's instructions are [docs/writing-guide.md](docs/writing-guide.md), Parts 1 and 2, plus the task instructions in [src/prompts.cjs](src/prompts.cjs). Edit, rebuild, install and restart LearnHarness.

## Building and installing

```sh
npm install
npm test
npm run build
```

Quit LearnHarness and take a backup. Then:

```sh
node scripts/install-plugin-local.mjs "<learning data>/plugins"
```

Open LearnHarness and turn on Lesson Export in the plugin settings. Installing again replaces the code and keeps your exports.

## Code

| File | Job |
| --- | --- |
| `src/collect.cjs` | Groups a lesson's text by topic. No model involved. |
| `src/exports.cjs` | Runs the steps, saves each one, continues after a stop |
| `src/refresher.cjs`, `src/deck.cjs` | What differs between the two outputs: their tasks, checks and edits |
| `src/prompts.cjs`, `src/deck-prompts.cjs` | Instructions and prompts for the model tasks |
| `src/results.cjs`, `src/deck-results.cjs` | What each task must return, and the rules it has to meet |
| `src/lint.cjs` | Prose checks that code can make: lesson talk, stock phrases, length, invented file names, doubts stated as fact |
| `src/figures.cjs` | Draws step strips and timelines, and writes Mermaid for flow diagrams |
| `src/visuals.cjs`, `src/measure.cjs` | Draws everything on slides, and works out whether it can be read from the back of a room |
| `src/render.cjs` | Builds the HTML deck and the presenter pack |
| `src/powerpoint.cjs` | Places everything on the PowerPoint slides and packs the file |
| `src/shapes.cjs`, `src/charts.cjs`, `src/layouts.cjs` | PowerPoint's own markup for shapes, tables, charts, layouts and the theme |
| `src/type.cjs` | Works out how much room text takes, without a browser |
| `src/deck-page.js`, `src/sim-bridge.js` | Run inside the saved deck and its simulators |
| `src/helpers.cjs` | Finds and calls helper agents from other plugins |
| `src/picker.js`, `src/reader.js`, `src/deck-view.js`, `src/slide-frame.js` | The screens |
