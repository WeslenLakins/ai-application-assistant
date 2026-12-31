import { useEffect, useState } from "react";

// Asks the backend whether the signed-in user may use headshots (active
// subscription, or admin). The backend enforces the same rule on the
// headshot endpoints.
function useHeadshotAccess(user) {
	const [checking, setChecking] = useState(true);
	const [allowed, setAllowed] = useState(false);
	const [accessError, setAccessError] = useState(null);

	useEffect(() => {
		let cancelled = false;
		const checkAccess = async () => {
			if (!user?.token) {
				if (!cancelled) setChecking(false);
				return;
			}
			try {
				const response = await fetch("/api/leap-ai/access", {
					headers: { Authorization: `Bearer ${user.token}` },
				});
				const data = await response.json().catch(() => ({}));
				if (!cancelled) setAllowed(Boolean(response.ok && data && data.allowed));
			} catch (err) {
				if (!cancelled) {
					setAllowed(false);
					setAccessError(
						"We couldn't check your subscription. Please refresh the page and try again."
					);
				}
			} finally {
				if (!cancelled) setChecking(false);
			}
		};
		checkAccess();
		return () => {
			cancelled = true;
		};
	}, [user]);

	return { checking, allowed, accessError, setAllowed };
}

export default useHeadshotAccess;
