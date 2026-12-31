// Separate clock so tests can exercise delays and deadlines without waiting.
module.exports = {
	now: () => Date.now(),
	sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};
