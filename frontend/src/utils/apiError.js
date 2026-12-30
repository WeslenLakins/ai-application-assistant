export function getApiErrorMessage(error) {
	const data = error?.response?.data;
	if (typeof data?.message === "string" && data.message) return data.message;
	if (typeof data?.error === "string" && data.error) return data.error;
	return error?.message || "Something went wrong. Please try again.";
}
