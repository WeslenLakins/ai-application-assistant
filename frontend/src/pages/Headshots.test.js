import React from "react";
import "@testing-library/jest-dom";
import { render, screen, waitFor, act } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import Headshots from "./Headshots";
import { getDocs, where } from "firebase/firestore";

let mockAuthCallback;
let mockUnsubscribe;
const mockAuth = { currentUser: null };
let mockAccess;
const mockState = { auth: { user: { token: "test-token" } } };

jest.mock("firebase/auth", () => ({
	getAuth: () => mockAuth,
	onAuthStateChanged: (auth, callback) => {
		mockAuthCallback = callback;
		return mockUnsubscribe;
	},
}));
jest.mock("firebase/firestore", () => ({
	collection: jest.fn(),
	query: jest.fn(),
	where: jest.fn(),
	getDocs: jest.fn(),
}));
jest.mock("../firebase.config", () => ({ db: {} }));
jest.mock("react-redux", () => ({ useSelector: (select) => select(mockState) }));
jest.mock("react-toastify", () => ({ toast: { error: jest.fn() } }));
jest.mock("../components/Spinner", () => () => <div>Loading</div>);
jest.mock("../components/HeadshotUpgrade", () => () => <div>Upgrade required</div>);
jest.mock("../hooks/useHeadshotAccess", () => () => mockAccess);

function renderPage() {
	return render(
		<MemoryRouter initialEntries={["/headshots"]}>
			<Routes>
				<Route path="/headshots" element={<Headshots />} />
				<Route path="/login" element={<div>Login page</div>} />
			</Routes>
		</MemoryRouter>
	);
}

beforeEach(() => {
	jest.clearAllMocks();
	mockAuthCallback = null;
	mockUnsubscribe = jest.fn();
	mockAccess = { checking: false, allowed: true, accessError: null };
	getDocs.mockResolvedValue({
		docs: [{
			id: "run-1",
			data: () => ({
				workflowRunId: "rpl-aaaaaaaaaa",
				status: "succeeded",
				requestedCount: 1,
				outputUrls: ["https://example.com/headshot.jpg"],
			}),
		}],
	});
});

test("waits for Firebase auth on a direct visit and loads the user's headshots", async () => {
	const { unmount } = renderPage();
	expect(screen.getByText("Loading")).toBeInTheDocument();
	expect(screen.queryByText("Login page")).toBeNull();
	expect(getDocs).not.toHaveBeenCalled();

	await act(async () => {
		mockAuthCallback({ uid: "user-1" });
	});

	expect(await screen.findByRole("button", { name: "View Set" })).toBeInTheDocument();
	expect(where).toHaveBeenCalledWith("userId", "==", "user-1");
	expect(screen.queryByText("Login page")).toBeNull();
	unmount();
	expect(mockUnsubscribe).toHaveBeenCalled();
});

test("redirects to login when Firebase restores no signed-in user", async () => {
	renderPage();
	expect(screen.queryByText("Login page")).toBeNull();
	await act(async () => {
		mockAuthCallback(null);
	});
	expect(await screen.findByText("Login page")).toBeInTheDocument();
	expect(getDocs).not.toHaveBeenCalled();
});

test("shows the upgrade option without loading headshots when access is denied", async () => {
	mockAccess = { checking: false, allowed: false, accessError: null };
	renderPage();
	await waitFor(() => expect(screen.getByText("Upgrade required")).toBeInTheDocument());
	expect(getDocs).not.toHaveBeenCalled();
	expect(mockAuthCallback).toBeNull();
});
