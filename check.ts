// Compares each app's newest image on its server with the last commit of its repository. Both are only read.
import { spawn } from "node:child_process";
import type { App, Server } from "./config.ts";
import type { AppStatus, Report } from "./contract.ts";

export type Run = (command: string, args: readonly string[]) => Promise<string>;

/** Runs a program without a shell; its output, or its last words as an error. */
export const run: Run = (command, args) =>
	new Promise((resolve, reject) => {
		const child = spawn(command, args, { timeout: 60_000, stdio: ["ignore", "pipe", "pipe"] });
		let out = "";
		let err = "";
		child.stdout.setEncoding("utf8").on("data", (text: string) => {
			out += text;
		});
		child.stderr.setEncoding("utf8").on("data", (text: string) => {
			err = (err + text).slice(-2_000);
		});
		child.on("error", reject);
		child.on("close", (code) =>
			code === 0
				? resolve(out)
				: reject(new Error(err.trim().split("\n").at(-1) || `${command} ended with ${code}`)),
		);
	});

const wordsOf = (error: unknown) => (error instanceof Error ? error.message : String(error)).slice(0, 500);

/** When each image was built, by name with and without its tag; the newest where a name has several. */
export function parseImages(output: string): ReadonlyMap<string, string> {
	const newest = new Map<string, string>();
	for (const line of output.split("\n")) {
		const [name, tag, created] = line.split("\t");
		// As Docker writes it: 2026-12-28 14:00:00 +0100 CET
		const time = /^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d) ([+-]\d\d)(\d\d)/.exec(created ?? "");
		if (name === undefined || time === null) continue;
		const at = new Date(`${time[1]}T${time[2]}${time[3]}:${time[4]}`).toISOString();
		for (const key of [name, `${name}:${tag}`]) if (at > (newest.get(key) ?? "")) newest.set(key, at);
	}
	return newest;
}

// One word for ssh, which hands it to the server's shell; the tab is Docker's own to write.
const FORMAT = "{{.Repository}}\\t{{.Tag}}\\t{{.CreatedAt}}";

function imagesOn(server: Server, runs: Run): Promise<string> {
	const at = server.docker === undefined ? [] : ["-H", server.docker];
	if (server.ssh === undefined) return runs("docker", [...at, "images", "--format", FORMAT]);
	const options = ["-T", "-o", "BatchMode=yes", "-o", "ConnectTimeout=10"];
	return runs("ssh", [...options, server.ssh, ["docker", ...at, `images --format '${FORMAT}'`].join(" ")]);
}

async function statusOf(
	server: Server,
	app: App,
	images: ReadonlyMap<string, string> | Error,
	runs: Run,
): Promise<AppStatus> {
	const status = { server: server.name, name: app.name, imageAt: "", commitAt: "", error: "" };
	if (images instanceof Error) return { ...status, state: "unknown", error: images.message };
	const imageAt = images.get(app.image) ?? "";
	if (app.repo === undefined) return { ...status, imageAt, state: imageAt === "" ? "missing" : "untracked" };
	try {
		const commit = (await runs("git", ["-C", app.repo, "log", "-1", "--format=%cI"])).trim();
		const commitAt = new Date(commit).toISOString();
		const state = imageAt === "" ? "missing" : imageAt >= commitAt ? "current" : "outdated";
		return { ...status, imageAt, commitAt, state };
	} catch (error) {
		return { ...status, imageAt, state: "unknown", error: wordsOf(error) };
	}
}

/** How every app stands now; one server or repository that can't be read leaves the others as they are. */
export async function check(servers: readonly Server[], runs: Run = run, now = new Date()): Promise<Report> {
	const found = await Promise.all(
		servers.map(async (server) => {
			const images = await imagesOn(server, runs).then(parseImages, (error) => new Error(wordsOf(error)));
			return Promise.all(server.apps.map((app) => statusOf(server, app, images, runs)));
		}),
	);
	return { at: now.toISOString(), error: "", apps: found.flat() };
}
