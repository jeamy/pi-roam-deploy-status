import { defineFacet, str } from "@earendil-works/pi-roam/v1";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { check } from "./check.ts";
import { readConfig } from "./config.ts";
import { DashboardKind, type Deploys, type Report } from "./contract.ts";
import { deployStatusPlugin } from "./plugin.ts";

const Data = deployStatusPlugin.thingValue(DashboardKind, "data", { version: 1, schema: str(), empty: "" });

/** The check under way: a second page asking meanwhile gets the same one. */
let checking: Promise<Report> | undefined;
function checkAll(): Promise<Report> {
	checking ??= readConfig()
		.then((servers) => check(servers))
		.catch((error: unknown) => ({
			at: new Date().toISOString(),
			error: error instanceof Error ? error.message : String(error),
			apps: [],
		}))
		.finally(() => {
			checking = undefined;
		});
	return checking;
}

export default defineFacet((host) =>
	thingServer(host, DashboardKind, {
		values: [Data],
		implement: ({ thing, self }) => {
			const data = Data.at(self, thing);
			return {
				data: () => data.value,
				check: async (ctx) => {
					const report = JSON.stringify(await checkAll());
					return data.update(() => report, ctx);
				},
				deploys: async () => {
					const deploys: Deploys = (await readConfig()).flatMap((server) =>
						server.apps.flatMap(({ name, deploy }) =>
							deploy === undefined ? [] : [{ server: server.name, name, ...deploy }],
						),
					);
					return JSON.stringify(deploys);
				},
			};
		},
	}),
);
