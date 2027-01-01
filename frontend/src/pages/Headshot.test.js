import React from "react";
import "@testing-library/jest-dom";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import Headshot from "./Headshot";
import { getDocs, updateDoc } from "firebase/firestore";
import { uploadBytes } from "firebase/storage";

let authCallback;
const mockState = { auth: { user: { token: "test-token" } } };

jest.mock("firebase/auth", () => ({
	getAuth: () => ({ currentUser: null }),
	onAuthStateChanged: (auth, callback) => {
		authCallback = callback;
		return () => {};
	},
}));
jest.mock("firebase/firestore", () => ({
	collection: jest.fn(),
	query: jest.fn(),
	where: jest.fn(),
	getDocs: jest.fn(),
	updateDoc: jest.fn(),
}));
jest.mock("firebase/storage", () => ({
	getStorage: jest.fn(),
	ref: jest.fn(),
	uploadBytes: jest.fn(),
	getDownloadURL: jest.fn(),
}));
jest.mock("../firebase.config", () => ({ db: {} }));
jest.mock("react-redux", () => ({ useSelector: (select) => select(mockState) }));
jest.mock("react-toastify", () => ({ toast: { error: jest.fn() } }));
jest.mock("../components/Spinner", () => () => <div>Loading</div>);
jest.mock("../components/HeadshotUpgrade", () => () => <div>Upgrade required</div>);

const runId = "rpl-aaaaaaaaaa";
const permanent = "https://firebasestorage.googleapis.com/v0/b/headshot-generator.appspot.com/o/headshots%2Fout.jpg?alt=media";
const inputUrl = "https://firebasestorage.googleapis.com/v0/b/headshot-generator.appspot.com/o/images%2Fin.jpg?alt=media";
const temporary = "https://replicate.delivery/xezq/out.jpg";

function setSaved(outputUrls, ageMs = 2 * 60 * 60 * 1000) {
	const created = new Date(Date.now() - ageMs);
	getDocs.mockResolvedValue({
		docs: [{
			ref: {},
			data: () => ({
				workflowRunId: runId,
				status: "succeeded",
				requestedCount: outputUrls.length,
				outputUrls,
				imageUrls: [inputUrl],
				createdAt: { toDate: () => created },
			}),
		}],
	});
}

function renderPage() {
	return render(
		<MemoryRouter initialEntries={["/headshot/" + runId]}>
			<Routes>
				<Route path="/headshot/:id" element={<Headshot />} />
			</Routes>
		</MemoryRouter>
	);
}

beforeEach(() => {
	jest.clearAllMocks();
	authCallback = null;
	global.fetch = jest.fn();
});

test("waits for Firebase auth and shows permanent output and input images", async () => {
	setSaved([permanent]);
	renderPage();
	expect(getDocs).not.toHaveBeenCalled();
	expect(global.fetch).not.toHaveBeenCalled();

	authCallback({ uid: "user-1" });
	const image = await screen.findByAltText("Generated headshot 1");
	expect(image).toHaveAttribute("src", permanent);
	expect(screen.getByAltText("Sample")).toHaveAttribute("src", inputUrl);
	expect(global.fetch).not.toHaveBeenCalled();
});

test("shows saved images and a notice when another old image has no Firebase copy", async () => {
	setSaved([permanent, temporary]);
	renderPage();
	authCallback({ uid: "user-1" });
	const image = await screen.findByAltText("Generated headshot 1");
	expect(image).toHaveAttribute("src", permanent);
	expect(screen.queryByAltText("Generated headshot 2")).toBeNull();
	expect(screen.getByText(/One image from this set is no longer available/)).toBeInTheDocument();
	expect(global.fetch).not.toHaveBeenCalled();
});

test("older record without saved images shows a fallback and keeps input images", async () => {
	setSaved([temporary]);
	renderPage();
	authCallback({ uid: "user-1" });
	expect(await screen.findByText(/These headshots are no longer available/)).toBeInTheDocument();
	expect(screen.getByAltText("Sample")).toHaveAttribute("src", inputUrl);
	expect(screen.queryByAltText("Generated headshot 1")).toBeNull();
	expect(global.fetch).not.toHaveBeenCalled();
});

test("older record with no outputs shows a fallback when the service returns 410", async () => {
	setSaved([]);
	global.fetch.mockResolvedValue({ ok: false, status: 410, json: async () => ({ message: "Gone" }) });
	renderPage();
	authCallback({ uid: "user-1" });
	expect(await screen.findByText(/These headshots are no longer available/)).toBeInTheDocument();
	expect(screen.getByAltText("Sample")).toHaveAttribute("src", inputUrl);
});

test("recent temporary image shows a fallback if the image fails to load", async () => {
	setSaved([temporary], 60 * 1000);
	global.fetch.mockResolvedValue({ ok: false, status: 404 });
	renderPage();
	authCallback({ uid: "user-1" });
	const image = await screen.findByAltText("Generated headshot 1");
	fireEvent.error(image);
	expect(await screen.findByText("This image is no longer available.")).toBeInTheDocument();
	expect(uploadBytes).not.toHaveBeenCalled();
	expect(updateDoc).not.toHaveBeenCalled();
});

test("signed-out Firebase user does not load temporary images", async () => {
	renderPage();
	authCallback(null);
	expect(await screen.findByText(/Please sign in again/)).toBeInTheDocument();
	expect(getDocs).not.toHaveBeenCalled();
	expect(global.fetch).not.toHaveBeenCalled();
});
