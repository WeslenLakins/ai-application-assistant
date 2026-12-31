export const getRequestedCount = (saved, data, runId) => {
	const suffix = typeof runId === "string" && runId.startsWith("rpl-") ? runId.match(/-of([1-8])$/) : null;
	const candidates = [
		suffix ? Number(suffix[1]) : null,
		data && data.requested_count,
		saved && saved.requestedCount,
	];
	const valid = candidates.filter((n) => Number.isInteger(n) && n > 0);
	return valid.length ? Math.max(...valid) : null;
};

export const isPartialHeadshots = (status, requestedCount, generatedCount) =>
	status === "partial" ||
	(["succeeded", "failed"].includes(status) &&
		generatedCount > 0 &&
		Number.isInteger(requestedCount) &&
		generatedCount < requestedCount);

export const partialHeadshotMessage = (generatedCount, requestedCount) => {
	const count = requestedCount
		? generatedCount + " of " + requestedCount
		: String(generatedCount);
	const noun = (requestedCount || generatedCount) === 1 ? "headshot" : "headshots";
	return "Only " + count + " " + noun + " could be generated. You can view the available " +
		(generatedCount === 1 ? "headshot" : "headshots") +
		" in My Headshots or try creating a new set.";
};
