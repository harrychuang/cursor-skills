# Node Setup

Read this when `scripts/check_node.sh` reports anything other than `Node status: ok`.

Every script in this skill, npm, and Storybook need Node. Without it nothing here can run, so fix it first. Do not write the trace, plan, or queue by hand to get around it: the work would look finished and Storybook would still not open.

The required version is 22.18. Storybook 11 itself needs 22.12; the bundled template's checks need 22.18. If the Storybook CLI asks for something newer, follow the CLI.

## What To Do

`check_node.sh` prints the commands for this computer. It never installs anything.

| It prints | Do this |
|---|---|
| `Already installed` | No install and no question needed. Put the printed `export PATH=...` in front of every command of this run, because each command may start in a fresh shell. Tell the user which version you are using. |
| `Install (ask first)` | Ask once, then run the printed command. |
| `Install: no version manager found` | Ask which of the two ways below they prefer. |
| `Project pin ... is too old` | The project asks for an older Node than Storybook supports. Use a newer one for this run and ask before changing the pin; CI or the product build may depend on it. |

After an install, run `check_node.sh` again. It ends in `ok`, or in `Already installed` with the path to use when the current shell still finds the old Node.

Changing the computer's default Node affects the user's other projects, so ask before running the printed `Make it the default` command. If they decline, tell them which command to run before starting Storybook themselves.

## No Version Manager

- **Installer from nodejs.org.** The simplest way for someone who does not use a terminal. The user downloads the LTS installer, runs it, and reopens the terminal or editor so it finds Node. You cannot do this step for them, because it asks for their computer password.
- **nvm (macOS, Linux).** Needs no password, so you can run it once they agree. Take the current install command from the README at `https://github.com/nvm-sh/nvm`, run it, then run `check_node.sh` again for the next command.

## Windows

`check_node.sh` runs in Git Bash or WSL. In PowerShell, run `node -v`; if it is missing or older than 22.18, ask, then run:

```powershell
winget install OpenJS.NodeJS.LTS
```

Open a new terminal afterwards and check `node -v` again.

## Asking

Say it in the user's language and in plain words: what is missing, what you will install, and that nothing else on the computer changes. For example:

```text
Storybook needs Node.js 22.18 or later, and this computer has 18.17. I can install the current LTS version with nvm; your existing version stays. Go ahead?
```
