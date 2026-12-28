// The dashboard on page stand-ins: what a report shows, and Check for those who may.
import assert from "node:assert/strict";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { ids } from "@earendil-works/pi-roam/v1/testing";
import { pageStandIns, standIn, standInValue } from "@earendil-works/pi-roam/v1/testing/page";
import { PageView, usePageView } from "@earendil-works/pi-roam/v1/web";
import { DashboardKind, DashboardView, type Report } from "../contract.ts";
import dashboardWeb from "../web.tsx";

const pi = ids.workspace("pi");
const thing = ids.thing("d1", DashboardKind);
const REPORT: Report = {
	at: "2026-03-05T12:00:00Z",
	error: "",
	apps: [
		{
			server: "web-1",
			name: "shop",
			state: "outdated",
			imageAt: "2026-03-01T00:00:00Z",
			commitAt: "2026-03-04T01:00:00Z",
			error: "",
		},
		{ server: "web-2", name: "blog", state: "unknown", imageAt: "", commitAt: "", error: "no route to host" },
	],
};

function Page() {
	return <PageView current page={usePageView()} />;
}

it("shows how far an app is behind and why one can't be read, and checks on a press", async () => {
	const data = standInValue<string>("");
	let checks = 0;
	const page = await pageStandIns(
		{
			tree: {
				...{ workspace: pi, kind: ids.kind("pi.things.pi"), name: "Root" },
				things: [{ thing, kind: DashboardKind.name, name: "Apps", ticks: ["read", "write"] }],
			},
			serve: [
				standIn(DashboardKind, ({ self }) => ({
					data: () => data.watch(self),
					check: async () => {
						checks++;
						data.set(JSON.stringify(REPORT));
						return null;
					},
					deploys: async () => "[]",
				})),
			],
			builtIns: ["things", "transcript", "mentions", "preferences"],
			facets: [{ name: "jeamy.deploy-status", facet: dashboardWeb }],
			address: `/w/${pi}/t/${thing}?view=${DashboardView}`,
		},
		context,
	);
	try {
		page.render(<Page />);
		await page.user.click(await page.screen.findByRole("button", { name: "Check now" }));
		await page.screen.findByText("3 days");
		await page.screen.findByText("no route to host");
		assert.equal(checks, 1);
		assert.deepEqual(page.errors, []);
	} finally {
		await page.close(context);
	}
});
