// PptxGenJS puts multi-line notes in one run, so PowerPoint shows one run-on
// paragraph. This rewrites each slide's notes as real paragraphs, with the
// section names (Say, Ask, ...) in bold.
// notes: one entry per slide, each a list of { heading, text } or null.
const NS = "http://schemas.openxmlformats.org/drawingml/2006/main";

async function formatNotes(zip, notes, { parse, serialize }) {
	for (let i = 0; i < notes.length; i++) {
		const name = `ppt/notesSlides/notesSlide${i + 1}.xml`;
		const file = zip.file(name);
		if (!file || !notes[i]) continue;
		const doc = parse(await file.async("string"));
		const body = Array.from(doc.getElementsByTagName("p:sp")).find((sp) =>
			Array.from(sp.getElementsByTagName("p:ph")).some((ph) => ph.getAttribute("type") === "body"));
		const text = body && body.getElementsByTagName("p:txBody")[0];
		if (!text) throw new Error(`${name} has no notes body`);
		for (const p of Array.from(text.getElementsByTagName("a:p"))) text.removeChild(p);
		const paragraph = (value, bold) => {
			const p = doc.createElementNS(NS, "a:p");
			if (value) {
				const r = doc.createElementNS(NS, "a:r"), pr = doc.createElementNS(NS, "a:rPr"), t = doc.createElementNS(NS, "a:t");
				pr.setAttribute("lang", "en-US");
				if (bold) pr.setAttribute("b", "1");
				t.appendChild(doc.createTextNode(value));
				r.appendChild(pr); r.appendChild(t); p.appendChild(r);
			}
			text.appendChild(p);
		};
		notes[i].forEach((section, n) => {
			if (n) paragraph("");
			paragraph(section.heading, true);
			// Control characters are not allowed in XML and would corrupt the file.
			for (const line of section.text.split(/\r?\n/)) paragraph(line.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ""));
		});
		zip.file(name, serialize(doc));
	}
}
// PptxGenJS also writes folder entries into the ZIP. Files with them have failed
// to open from cloud storage. zip.remove() would delete the contents as well.
function dropFolderEntries(zip) {
	for (const name of Object.keys(zip.files)) if (zip.files[name].dir) delete zip.files[name];
}

module.exports = { formatNotes, dropFolderEntries };
