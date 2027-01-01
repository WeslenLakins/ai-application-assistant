// Replicate removes prediction output about an hour after creation.
export const TEMPORARY_IMAGE_LIFETIME_MS = 60 * 60 * 1000;

export const isReplicateUrl = (url) => {
	try {
		const host = new URL(url).hostname.toLowerCase();
		return host === "replicate.delivery" || host.endsWith(".replicate.delivery");
	} catch {
		return false;
	}
};

export const isFirebaseImageUrl = (url) => {
	try {
		const parsed = new URL(url);
		const host = parsed.hostname.toLowerCase();
		return parsed.protocol === "https:" &&
			(host === "firebasestorage.googleapis.com" || host === "storage.googleapis.com");
	} catch {
		return false;
	}
};

export const imageList = (urls) =>
	Array.isArray(urls) ? urls.filter((url) => typeof url === "string" && url.length > 0) : [];

export const temporaryImagesExpired = (created) => {
	if (!created) return false;
	const time = new Date(created).getTime();
	return Number.isFinite(time) && Date.now() - time >= TEMPORARY_IMAGE_LIFETIME_MS;
};

// Drop temporary images that have expired. Permanent copies are kept.
export const availableImages = (urls, created) => {
	const expired = temporaryImagesExpired(created);
	return imageList(urls).filter((url) => !isReplicateUrl(url) || !expired);
};
