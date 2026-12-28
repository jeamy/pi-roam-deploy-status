// The dashboard: how many apps are behind, then each server's apps with their image and their last commit.
import { Button } from "@earendil-works/elanor-react";
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import {
	BuildIcon,
	ErrorLine,
	type ThingViewProps,
	thingPage,
	useAction,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { useMemo } from "react";
import { type AppStatus, DashboardKind, DashboardView, readReport } from "./contract.ts";
import styles from "./dashboard.module.css";
import { messages } from "./messages.ts";

export default defineFacet((_host, self) => {
	thingPage(self, DashboardKind, {
		title: messages.message("kindTitle"),
		icon: BuildIcon,
		views: [{ id: DashboardView, title: messages.message("view"), area: "main", component: Screen, read: ["data"] }],
	});
	self.contribute(Translations, messages.translations);
});

const DAY_MS = 86_400_000;
const timeOf = (at: string) =>
	at === "" ? "–" : new Date(at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });

function Screen({ held }: ThingViewProps<typeof DashboardKind, ["data"]>) {
	const { t } = useMessages(messages);
	const action = useAction(held);
	const report = useMemo(() => readReport(held.data.data), [held.data.data]);
	const { write } = held.can;
	const apps = report?.apps ?? [];
	const count = (...states: readonly AppStatus["state"][]) =>
		apps.filter(({ state }) => states.includes(state)).length;
	return (
		<div className={styles.dashboard}>
			<div className={styles.bar}>
				{write !== undefined && (
					<Button
						hierarchy="secondary"
						onClick={() => action.run((ctx) => write.check(ctx))}
						pending={action.pending}
					>
						{t("check")}
					</Button>
				)}
				<span className={styles.quiet}>{report === undefined ? t("never") : t("asOf", timeOf(report.at))}</span>
			</div>
			<ErrorLine text={action.error} />
			{report !== undefined && report.error !== "" && (
				<p className={styles.problem} role="alert">
					{t("badSetup")} {report.error}. {t("howTo")}
				</p>
			)}
			{apps.length > 0 && (
				<div className={styles.cards}>
					<Card label={t("apps")} number={apps.length} />
					<Card label={t("current")} look={styles.current} number={count("current")} />
					<Card label={t("outdated")} look={styles.outdated} number={count("outdated")} />
					<Card label={t("unknown")} look={styles.unknown} number={count("unknown", "missing")} />
				</div>
			)}
			{[...new Set(apps.map(({ server }) => server))].map((server) => (
				<ServerApps apps={apps.filter((app) => app.server === server)} key={server} server={server} />
			))}
		</div>
	);
}

function Card({ label, number, look }: { label: string; number: number; look?: string | undefined }) {
	return (
		<div className={styles.card}>
			<b className={number > 0 ? look : undefined}>{number}</b>
			<span className={styles.quiet}>{label}</span>
		</div>
	);
}

function ServerApps({ server, apps }: { server: string; apps: readonly AppStatus[] }) {
	const { t } = useMessages(messages);
	const behind = ({ imageAt, commitAt }: AppStatus) =>
		t("days", Math.floor((Date.parse(commitAt) - Date.parse(imageAt)) / DAY_MS));
	return (
		<div className={styles.scroll}>
			<table>
				<caption>{server}</caption>
				<thead>
					<tr>
						{(["app", "state", "image", "commit", "behind"] as const).map((title) => (
							<th key={title} scope="col">
								{t(title)}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{apps.map((app) => (
						<tr key={app.name}>
							<td>{app.name}</td>
							<td>
								<span className={styles[app.state]}>{t(app.state)}</span>
								{app.error !== "" && <div className={styles.quiet}>{app.error}</div>}
							</td>
							<td>{timeOf(app.imageAt)}</td>
							<td>{timeOf(app.commitAt)}</td>
							<td>{app.state === "outdated" ? behind(app) : ""}</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}
