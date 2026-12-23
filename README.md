<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/01-arch/assets/wordmark-transparent-dark.svg">
    <img src="brand/01-arch/assets/wordmark-transparent-light.svg" width="260" alt="Waddle">
  </picture>
</p>

<p align="center">A coding harness for the Mac. Claude, ChatGPT and Gemini on your own accounts, or a model on your Mac.<br>Personal data is masked before it leaves.</p>

<p align="center">
  <a href="https://github.com/Kungie/waddle/releases/latest/download/Waddle-arm64.dmg"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/download-dark.png"><img src="docs/images/download-light.png" height="44" alt="Download for Mac"></picture></a>
</p>

<p align="center"><a href="https://waddle.erenkahraman.dev">Website</a> · <a href="https://github.com/Kungie/waddle/releases">Releases</a></p>

![A session: Gentoo has found the callers, Rockhopper and Macaroni work at the same time](brand/01-arch/screens/session.png)

## What it does

- **Five agents.** Emperor leads and reviews, Macaroni builds, Rockhopper tests, Gentoo searches, Little does small jobs. Each has its own craft and can have its own model, and gains levels with the work it does.
- **Your accounts.** When one reaches its limit, the next takes over with the whole conversation.
- **Mask.** Emails, cards, phone numbers, IDs, keys and hosts become stand-ins before a cloud model sees them, and turn back on your Mac.
- **Context you can see.** Old turns fold into notes that stay in your project as Markdown.
- **Together.** Give a friend your invite code and write in the same session, encrypted, on the same network or VPN.
- **Extensions.** MCP servers, hooks and plugins, from a list or your own.
- **Yours.** Dark or light, in ten languages besides English.
- **Side by side.** A session on its own Git branch, two sessions next to each other, a terminal, files, a browser and your simulator in one window.
- **Commit to pull request.** Read the changes, comment on lines, commit, push and open the pull request.
- **Local models.** Ollama, llama.cpp and LM Studio are found on their own.

![The composer names what stays on the Mac: email, phone, card](brand/01-arch/screens/mask.png)

## Install

1. Download the [disk image](https://github.com/Kungie/waddle/releases/latest) and drag Waddle to Applications. It needs a Mac with Apple Silicon and macOS 14 or newer, and nothing else.
2. Open it. macOS stops it the first time, because Apple has not notarized it yet.
3. Open System Settings, Privacy & Security, and choose Open Anyway.

Once a day Waddle asks GitHub for a new version and puts it in place when you quit. It sends nothing about you or your Mac. Switch it off in Settings, App.

## What the mask covers

Email addresses, IBANs, national ID numbers of 23 countries, cards, phone numbers, IP addresses, internal host names, keys, tokens, assigned passwords and your user name.

It finds patterns, not meaning. Names, street addresses and free text are sent as written. For those, use Local: nothing goes to a cloud model.

Every model call passes one guard in [`src/membrane/`](src/membrane). If the guard cannot run, the request is blocked. The ledger keeps types and counts, never values.

## From the terminal

While the app is open, `waddle do` starts, reads and schedules sessions. The agents in it know the command; in your own terminal it is here:

```bash
~/.waddle/bin/waddle do help
```

## Plugins

A plugin is a folder with a `plugin.json`. It can bring commands, panels, hooks and MCP servers. Add one in Extensions. It stays off until you switch it on.

```json
{
  "name": "tides",
  "about": "Release notes from the last commits",
  "commands": [{ "name": "notes", "about": "Write release notes", "prompt": "Write release notes from the last ten commits." }],
  "panels": [{ "name": "Release", "file": "release.html" }]
}
```

## Build

Needs Node 22.19 or newer and the Xcode command line tools.

```bash
npm install --ignore-scripts
npm test
npm run mac      # builds Waddle.app into ~/Applications
npm start        # or in the terminal
```

Waddle runs inside [pi](https://github.com/earendil-works/pi), it is not a fork. Everything a user sees follows [`docs/design/ARCH.md`](docs/design/ARCH.md).

## Contributing

Pull requests are welcome, and a Windows port is under way. [CONTRIBUTING.md](CONTRIBUTING.md) says how to start, which checks must pass and what has to stay true.

## License

[Apache 2.0](LICENSE). The fonts are under the SIL Open Font License. Names and logos of the model providers belong to their owners.
