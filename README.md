# Lesson Export

A LearnHarness plugin that turns topics from past lessons into a refresher: a short piece of technical writing that gives you the same knowledge back in a new form.

Version 0.1 covers the writing. You pick topics, approve an outline, and read the chapters inside LearnHarness. Saving to files, simulators inside chapters, and presentations come later. [docs/spec.md](docs/spec.md) has the full plan.

## Using it

1. Open **Lesson Export** in the sidebar and tick topics from one or more lessons.
2. Choose the models. Writing deserves your best one. Reading the lesson can use a cheaper one.
3. Press **Make the outline**. Rename, move or remove chapters, or ask for a different angle.
4. Approve it. The first chapter is written, checked and fixed. Ask for the next ones when you want them.
5. Under a chapter, **Show sources** opens the facts behind each paragraph and the lesson text they came from. **Ask for a change** rewrites one chapter and keeps the version before it.

The calls count towards your model quota. Making an outline takes one call per topic, plus one or two. A chapter takes two to four. Fact sheets are reused if you pick the same topics again with the same model.

You can close LearnHarness at any point. The refresher reopens as **Paused** and continues from the last finished step.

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

Open LearnHarness and turn on Lesson Export in the plugin settings. Installing again replaces the code and keeps your refreshers.

## Code

| File | Job |
| --- | --- |
| `src/collect.cjs` | Groups a lesson's text by topic. No model involved. |
| `src/exports.cjs` | Runs the steps, saves each one, continues after a stop |
| `src/prompts.cjs` | Instructions and prompts for the five model tasks |
| `src/results.cjs` | What each task must return, and the rules it has to meet |
| `src/lint.cjs` | Prose checks that code can make: lesson talk, stock phrases, length, invented file names, doubts stated as fact |
| `src/figures.cjs` | Draws step strips and timelines, and writes Mermaid for flow diagrams |
| `src/helpers.cjs` | Finds and calls helper agents from other plugins |
| `src/picker.js`, `src/reader.js` | The two screens |
