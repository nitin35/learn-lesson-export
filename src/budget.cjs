'use strict';

/** What fits in a talk: a fifth is kept for questions and two minutes for the first and last slide. */
function budget(minutes) {
	const teaching = Math.max(4, Math.floor(minutes * 0.8) - 2);
	return { teaching, slides: Math.max(2, Math.floor(teaching / 2)) };
}

module.exports = { budget };
