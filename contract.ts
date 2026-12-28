import { editor, type IdOf, method, nul, str, viewer } from "@earendil-works/pi-roam/v1";
import { messages } from "./messages.ts";
import { deployStatusPlugin } from "./plugin.ts";

export const DashboardView = deployStatusPlugin.view("dashboard");

export const DashboardKind = deployStatusPlugin.thing("dashboard", {
	version: 1,
	make: { atLeast: editor },
	/** How the apps stood when last checked, as JSON (`Report`); empty when new. */
	state: { data: str() },
	methods: {
		/** Asks every server for its images and every repository for its last commit. It only reads. */
		check: method(nul()),
		/** How each app is deployed, as the owner wrote it, as JSON (`Deploys`). */
		deploys: method(str({ max: 0 }), str({ max: 200_000 })),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["data"], atLeast: viewer },
		write: { label: messages.message("tickWrite"), gives: ["read", "check", "deploys"], atLeast: editor },
	},
});

/** `untracked`: an app with no repository to compare with; `missing`: no such image; `unknown`: it could not be read. */
export type AppState = "current" | "outdated" | "missing" | "untracked" | "unknown";
export type AppStatus = {
	readonly server: string;
	readonly name: string;
	readonly state: AppState;
	/** ISO times, empty where there is none. */
	readonly imageAt: string;
	readonly commitAt: string;
	/** Why it is `unknown`. */
	readonly error: string;
};
/** `error`: why nothing could be checked (the settings can't be used). */
export type Report = { readonly at: string; readonly error: string; readonly apps: readonly AppStatus[] };
export type Deploys = readonly {
	readonly server: string;
	readonly name: string;
	readonly folder: string;
	readonly command: string;
}[];

export const readReport = (text: string): Report | undefined =>
	text === "" ? undefined : (JSON.parse(text) as Report);
export type DashboardId = IdOf<typeof DashboardKind>;
export const DashboardId = str<DashboardId>();
