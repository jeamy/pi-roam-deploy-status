# Deploy Status

Shows which of your apps run an old Docker image: the newest image on each server against the last commit of the app's
repository. A plugin for Pi Roam, in English and German.

## Install

In Pi Roam on the Plugins page › **Add plugin**, or in a terminal:

```sh
pi-roam plugin install git:github.com/jeamy/pi-roam-deploy-status
```

A plugin's server part runs with access to all data of your Pi: only install what you trust.

Then write the settings below and make a dashboard with **+ New** › Deploy Status.

## What it shows

**Check now** asks every server for its images (`docker images`, over SSH) and every repository on Pi's machine for its
last commit. It only reads.

- **Up to date**: the image was built after the last commit.
- **Outdated**: there is a newer commit, with how far the image is behind.
- **No image**, **Not compared** (an app without a repository) and **Could not be read**, with why.

It compares times, not contents: a commit that changes only a README makes an app outdated, and an image that was built
but not started counts as up to date. The commit is the last one checked out in that folder, pushed or not.

## Settings

The owner of the Pi writes `~/.config/pi-roam-plugins/deploy-status.json` on the machine Pi runs on:

```json
{
	"servers": [
		{
			"name": "web-1",
			"ssh": "web-1",
			"apps": [
				{
					"name": "shop",
					"image": "registry.example.com/shop",
					"repo": "~/code/shop",
					"deploy": { "folder": "~/code/shop", "command": "npm run deploy" }
				},
				{ "name": "database", "image": "postgres:17" }
			]
		}
	]
}
```

> **Tip: ask your agent.** You don't have to write this by hand. In a session on that machine, say for example:
> *"Set up the Deploy Status plugin for my servers web-1 and web-2. Read its README first, look at which images run there, and show me the file before you write it."*
> The agent can also explain each setting. Read the file before you rely on it.

- `ssh`: a host in the `~/.ssh/config` of the user Pi runs as, without a password prompt; left out for Pi's own machine.
- `docker`: Docker's address on the server where it isn't the usual one, as of rootless Docker:
  `"unix:///run/user/1000/docker.sock"`.
- `image`: as `docker images` shows it; without a tag, the newest of any tag counts.
- `deploy`: how you deploy the app. The plugin never runs it.

## For agents

An agent makes a dashboard with `jeamy__deploy_status__dashboard__make` and checks with
`jeamy__deploy_status__dashboard__check`, which also tells it each app's `deploy`. So you can ask an agent to deploy what
is outdated: it runs the command itself, with its own rights, and is told to do that only when asked.

Every Editor of the place may check. The names of the servers and apps are shown to everyone who may see the dashboard.

## Develop

```sh
npm install --ignore-scripts
npm run check
npm test
npm run test:page
```

Run them with Node 26.15 or newer.

## License

[MIT](LICENSE)
