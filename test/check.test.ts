// The comparison with stand-ins for ssh, docker and git, and the settings it refuses.
import assert from "node:assert/strict";
import { it } from "node:test";
import { check, parseImages, type Run } from "../check.ts";
import { parseConfig } from "../config.ts";

const APPS = [
	{ name: "shop", image: "reg.example/shop", repo: "/work/shop" },
	{ name: "blog", image: "reg.example/blog:live", repo: "/work/blog" },
	{ name: "db", image: "postgres" },
	{ name: "gone", image: "reg.example/gone", repo: "/work/shop" },
	{ name: "lost", image: "reg.example/shop", repo: "/work/lost" },
];
const parse = (servers: unknown) => parseConfig(JSON.stringify({ servers }), "file");
const IMAGES = [
	"reg.example/shop\told\t2026-01-01 10:00:00 +0100 CET",
	"reg.example/shop\tlatest\t2026-03-01 10:00:00 +0100 CET",
	"reg.example/blog\tlive\t2026-01-01 10:00:00 +0000 UTC",
	"reg.example/blog\ttest\t2026-12-01 10:00:00 +0000 UTC",
	"postgres\t17\t2025-01-01 10:00:00 +0000 UTC",
].join("\n");

const runs: Run = async (command, args) => {
	if (command === "git") {
		if (args.includes("/work/lost")) throw new Error("not a git repository");
		return "2026-02-01T00:00:00+01:00\n";
	}
	if (args.includes("down")) throw new Error("no route to host");
	return IMAGES;
};

it("compares each app's newest image with its last commit", async () => {
	const { apps } = await check(parse([{ name: "one", ssh: "one", apps: APPS }]), runs);
	assert.deepEqual(
		apps.map(({ name, state, error }) => [name, state, error]),
		[
			["shop", "current", ""],
			["blog", "outdated", ""],
			["db", "untracked", ""],
			["gone", "missing", ""],
			["lost", "unknown", "not a git repository"],
		],
	);
	assert.equal(apps[0]?.imageAt, "2026-03-01T09:00:00.000Z");
});

it("leaves the other servers as they are where one can't be reached", async () => {
	const app = APPS.slice(0, 1);
	const servers = parse([
		{ name: "a", ssh: "down", apps: app },
		{ name: "b", apps: app },
	]);
	const { apps } = await check(servers, runs);
	assert.deepEqual(
		apps.map(({ server, state, error }) => [server, state, error]),
		[
			["a", "unknown", "no route to host"],
			["b", "current", ""],
		],
	);
});

it("passes over lines that are no image", () => {
	assert.equal(parseImages("\nWARNING: something\n<none>\t<none>\tnever").size, 0);
});

it("refuses settings it can't use, naming what is wrong", () => {
	assert.throws(() => parseConfig("{", "file"), /file: no valid JSON/);
	assert.throws(() => parse([]), /servers/);
	assert.throws(() => parse([{ name: "a", ssh: "-oProxyCommand=x", apps: [] }]), /ssh is no host/);
	assert.throws(() => parse([{ name: "a", docker: "unix:///x; reboot", apps: [] }]), /docker is no address/);
	assert.throws(() => parse([{ name: "a", apps: [{ name: "x" }] }]), /apps\[0\]\.image is missing/);
	assert.throws(() => parse([{ name: "a", apps: [{ name: "x", image: "x", repo: "x" }] }]), /full path/);
});
