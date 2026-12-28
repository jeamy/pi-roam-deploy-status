// The servers and apps to compare, from a file only the owner of this Pi can write.
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

export type App = {
	readonly name: string;
	/** The image's name as `docker images` shows it, with or without a tag. */
	readonly image: string;
	/** The folder of its git repository on Pi's machine; none: nothing to compare with. */
	readonly repo?: string;
	/** How it is deployed: told to an agent asked to do it, never run by this plugin. */
	readonly deploy?: { readonly folder: string; readonly command: string };
};
export type Server = {
	readonly name: string;
	/** The host in the server user's `~/.ssh/config`; none: Pi's own machine. */
	readonly ssh?: string;
	/** Docker's address there where it isn't the usual one, as of rootless Docker: `unix:///run/user/1000/docker.sock`. */
	readonly docker?: string;
	readonly apps: readonly App[];
};

export const CONFIG_FILE = join(
	process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config"),
	"pi-roam-plugins",
	"deploy-status.json",
);

export async function readConfig(file = CONFIG_FILE): Promise<readonly Server[]> {
	try {
		return parseConfig(await readFile(file, "utf8"), file);
	} catch (error) {
		if ((error as { code?: string }).code === "ENOENT") throw new Error(`${file} is not there yet`);
		throw error;
	}
}

export function parseConfig(text: string, file: string): readonly Server[] {
	const wrong = (why: string) => new Error(`${file}: ${why}`);
	let read: { servers?: unknown };
	try {
		read = JSON.parse(text) ?? {};
	} catch {
		throw wrong("no valid JSON");
	}
	if (!Array.isArray(read.servers) || read.servers.length === 0) throw wrong('"servers" must be a list with an entry');
	const textOf = (from: Record<string, unknown> | undefined, name: string, where: string) => {
		const value = from?.[name];
		if (typeof value !== "string" || value === "") throw wrong(`${where}.${name} is missing`);
		return value;
	};
	const folderOf = (from: Record<string, unknown>, name: string, where: string) => {
		const path = textOf(from, name, where);
		if (!/^(~\/|\/)/.test(path)) throw wrong(`${where}.${name} must be a full path or one from ~/`);
		return path.replace(/^~(?=\/)/, homedir());
	};
	return read.servers.map((server: Record<string, unknown>, at): Server => {
		const where = `servers[${at}]`;
		const { ssh, docker, apps } = server ?? {};
		// It is handed to ssh as an argument: never an option.
		if (ssh !== undefined && (typeof ssh !== "string" || !/^[\w.][\w.@:-]*$/.test(ssh)))
			throw wrong(`${where}.ssh is no host`);
		// It is part of a command for the server's shell.
		if (docker !== undefined && (typeof docker !== "string" || !/^(unix|tcp):\/\/[\w./:-]+$/.test(docker)))
			throw wrong(`${where}.docker is no address`);
		if (!Array.isArray(apps)) throw wrong(`${where}.apps must be a list`);
		return {
			name: textOf(server, "name", where),
			...(ssh === undefined ? {} : { ssh }),
			...(docker === undefined ? {} : { docker }),
			apps: apps.map((app: Record<string, unknown>, index): App => {
				const here = `${where}.apps[${index}]`;
				const deploy = app?.deploy as Record<string, unknown> | undefined;
				return {
					name: textOf(app, "name", here),
					image: textOf(app, "image", here),
					...(app.repo === undefined ? {} : { repo: folderOf(app, "repo", here) }),
					...(deploy === undefined
						? {}
						: {
								deploy: {
									folder: folderOf(deploy, "folder", `${here}.deploy`),
									command: textOf(deploy, "command", `${here}.deploy`),
								},
							}),
				};
			}),
		};
	});
}
