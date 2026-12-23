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
- **On another machine.** Run a session over your own SSH connection. It goes on while your Mac sleeps, behind the same mask.
- **Context you can see.** Old turns fold into notes that stay in your project as Markdown.
- **Together.** Give a friend your invite code and work on the same project at the same time, each with a context of your own, encrypted, on the same network or VPN.
- **Web search.** Claude, ChatGPT and Gemini search with their own service, so no other company learns what you look for.
- **Extensions.** MCP servers, hooks and plugins, from a list or your own, and the skills of your project after you say yes.
- **Yours.** Dark or light, in ten languages besides English.
- **Side by side.** A session on its own Git branch, two sessions next to each other, a terminal, files, a browser and your simulator in one window.
- **Commit to pull request.** Read the changes, comment on lines, commit, push and open the pull request.
- **Local models.** Ollama, LM Studio, llama.cpp and vLLM are found on their own, on your Mac or on a server of yours over SSH.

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

## Local models

Start Ollama, LM Studio, llama.cpp or vLLM, and its models are in the list. Waddle asks the server what each model can do: tools, pictures, thinking.

- **Context.** Ollama loads a few thousand tokens by default and drops the start of the conversation without a word. Waddle has it load what fits into your memory, up to 64k, and compacts before that is full. Choose another size in Settings, Models.
- **Small models.** Below about 9 billion parameters a model gets fewer tools and shorter rules, so it starts sooner.
- **A server of yours.** Add it in Settings, Models, by its name in your SSH settings. It needs no open port. What you write leaves your Mac, so Mask masks it and Local refuses it.

A model needs to be able to call tools. On a computer without a graphics chip the first answer takes minutes; the working line says whether the model loads or reads.

## From the terminal

While the app is open, `waddle do` starts, reads and schedules sessions. The agents in it know the command; in your own terminal it is here:

```bash
~/.waddle/bin/waddle do help
```

## On another machine

Add it under Another machine in the left side, by the name it has in your SSH settings. Waddle uses your key, never a password. It puts itself into `~/.waddle-there` on that machine, with Node from nodejs.org if there is none, and listens on no network port. You sign in to your models there once; the sign-ins of your Mac are not copied.

Work goes on when your Mac sleeps or the connection ends. When there is nothing left to do, it ends by itself after ten minutes. After a restart of that machine it starts again when your Mac connects.

On Linux commands run in a sandbox when [bubblewrap](https://github.com/containers/bubblewrap) is installed. Without it, Waddle asks before each command.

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
npm start        # or in the terminal, with /sessions, /settings, /extensions and /machine
```

Waddle runs inside [pi](https://github.com/earendil-works/pi), it is not a fork. Everything a user sees follows [`docs/design/ARCH.md`](docs/design/ARCH.md).

## Contributing

Pull requests are welcome, and a Windows port is under way. [CONTRIBUTING.md](CONTRIBUTING.md) says how to start, which checks must pass and what has to stay true.

## License

[Apache 2.0](LICENSE). The fonts are under the SIL Open Font License. Names and logos of the model providers belong to their owners.
