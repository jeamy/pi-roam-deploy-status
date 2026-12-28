// The kind on the server: a Viewer reads and can't check; without a settings file a check says so.
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, until } from "@earendil-works/pi-roam/v1";
import { type KindServer, kindServer, within } from "@earendil-works/pi-roam/v1/testing";

// Before the settings' path is read: never this machine's own file.
const empty = await mkdtemp(join(tmpdir(), "deploy-status-"));
process.env.XDG_CONFIG_HOME = empty;
const { DashboardKind, readReport } = await import("../contract.ts");
const { deployStatusPlugin } = await import("../plugin.ts");
const { default: dashboardServer } = await import("../server.ts");

const ROOT = fileURLToPath(new URL("../", import.meta.url));

let k: KindServer<typeof DashboardKind>;
beforeEach(async () => {
	k = await kindServer({ name: deployStatusPlugin.name, root: ROOT, server: dashboardServer }, DashboardKind, context);
});
afterEach(async () => {
	await k.close();
	await rm(empty, { recursive: true, force: true });
});

it("lets a Viewer read, not check; an Editor's check says why nothing could be read", async () => {
	const dashboard = await k.thingIn(k.pi);
	const [vi, ed] = [await k.person("Vi"), await k.person("Ed")];
	await k.role(k.pi, dashboard, { kind: "person", person: vi.person }, "viewer");
	await k.role(k.pi, dashboard, { kind: "person", person: ed.person }, "editor");
	await k.holding(vi, k.pi, dashboard, async (ref) => {
		assert.equal(ref.check, undefined);
		assert.equal(ref.deploys, undefined);
	});
	await k.holding(ed, k.pi, dashboard, async (ref, ctx) => {
		await ref.check!(ctx);
		const data = await until(ref.data!, (text) => text !== "", within("the report", ctx));
		assert.match(readReport(data)?.error ?? "", /deploy-status\.json is not there yet/);
	});
});
