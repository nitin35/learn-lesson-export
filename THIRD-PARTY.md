# Third-party work in the built plugin

The build places these inside `backend.cjs`, and the first three also end up in the HTML presentations you save.

| Work | Version | Used for | Licence |
| --- | --- | --- | --- |
| [reveal.js](https://revealjs.com), Hakim El Hattab | 6.0.2 | Showing the deck and the presenter window | MIT |
| [KaTeX](https://katex.org), Khan Academy and other contributors | 0.19.1 | Equations and their fonts | MIT (fonts: SIL Open Font License 1.1) |
| [IBM Plex Sans and Mono](https://github.com/IBM/plex), IBM Corp. | Fontsource packages in `package.json` | Text on slides | SIL Open Font License 1.1 |
| [dagre](https://github.com/dagrejs/dagre), Chris Pettitt and contributors | 3.1.5 | Placing boxes and arrows | MIT |
| [PptxGenJS](https://github.com/gitbrent/PptxGenJS), Brent Ely | 4.0.1 | Packing PowerPoint files | MIT |
| [JSZip](https://stuk.github.io/jszip/), Stuart Knightley and contributors | 3.10.1 | Reading and writing the ZIP inside PowerPoint files | MIT (also offered under GPLv3) |

Full licence texts are in each package and at the links above.
