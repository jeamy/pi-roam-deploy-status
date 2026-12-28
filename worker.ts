import { agentTool, arr, defineFacet, obj, opt, str, Workspace, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import {
	answered,
	defineTool,
	getThingWith,
	MAKER_NOTE,
	makeAsAgents,
	type SessionObjects,
	thingTools,
	WORKSPACE_FROM,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { DashboardId, DashboardKind, type Deploys, readReport } from "./contract.ts";

export default defineFacet((_host, self) => {
	thingTools(self, DashboardKind, {
		description:
			"Deploy Status: which of the owner's apps run an older Docker image than the last commit of their repository.",
		tools: ({ here }) => [make(here), check()],
	});
});

function make(here: SessionObjects["here"]) {
	return defineTool({
		name: "make",
		description: `Makes a deploy status dashboard in your session, or in a place (${WORKSPACE_FROM}). Answers \`{ dashboard }\`. ${MAKER_NOTE}`,
		parameters: obj({ workspace: opt(WorkspaceId), name: str({ min: 1, max: 200 }) }),
		structuredOutputSchema: obj({ dashboard: DashboardId }),
		execute: async ({ workspace, name }, _api, context) =>
			answered({
				dashboard: await chord(
					(ctx) => makeAsAgents(here, workspace, DashboardKind, { name, input: {} }, ctx),
					context,
				),
			}),
	});
}

function check() {
	return defineTool({
		name: "check",
		description:
			`Checks every app now, shows it on the dashboard (\`dashboard\` from ${agentTool(Workspace.name, "things")} or a ` +
			"make's answer) and answers it. It only reads. `state`: current, outdated, missing (no such image), untracked (no " +
			"repository to compare with) or unknown (`error` says why). `folder` and `command`: how the owner deploys the app; " +
			"run that only when the user asks you to deploy that app.",
		parameters: obj({ dashboard: DashboardId }),
		structuredOutputSchema: obj({
			error: str(),
			apps: arr(
				obj({
					...{ server: str(), name: str(), state: str(), imageAt: str(), commitAt: str(), error: str() },
					...{ folder: str(), command: str() },
				}),
			),
		}),
		execute: async ({ dashboard }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const writing = await getThingWith(DashboardKind, dashboard, "write", ctx);
					await writing.check(ctx);
					const report = readReport(writing.data.value);
					if (report === undefined || report.error !== "") return { error: report?.error ?? "", apps: [] };
					const deploys = JSON.parse(await writing.deploys("", ctx)) as Deploys;
					const apps = report.apps.map((app) => {
						const deploy = deploys.find(({ server, name }) => server === app.server && name === app.name);
						return { ...app, folder: deploy?.folder ?? "", command: deploy?.command ?? "" };
					});
					return { error: "", apps };
				}, context),
			),
	});
}
