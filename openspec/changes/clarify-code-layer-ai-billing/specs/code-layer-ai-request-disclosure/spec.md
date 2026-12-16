## ADDED Requirements

### Requirement: Billing explanation follows the runner's sign-in

Before enabling AI requests, the agent following storybook-code-layer SHALL determine how the Claude Code command line tool selected by enable_agent.mjs is signed in. It SHALL run that tool's auth status command with text output in an environment that holds only the variables the runner passes; on macOS and Linux that environment SHALL contain only PATH, HOME, USER, SHELL, TMPDIR and LANG. The agent SHALL then tell the person, in plain language:

- each request runs that command line tool on this machine, with the account it is signed in to, and takes a while;
- which billing case applies:
  - A Claude plan sign-in (Pro, Max, Team) draws from the plan's five-hour and weekly usage limits, which the person's other Claude use shares, and is not billed separately. The exception is usage beyond those limits, which is charged at API rates when the person has turned on usage credits.
  - A Console account or API key sign-in is billed per token.
  - Codex, when the person adds it, uses their OpenAI account.
- changing tokens with the inspector, applying to files and undoing never start an agent.

The agent SHALL report only the sign-in method and the plan, and SHALL NOT read out the email address or the organization name.

#### Scenario: Pro plan sign-in

- **WHEN** the status, run with the runner's variables, reports a claude.ai sign-in on the Pro plan
- **THEN** the agent says each request draws from the Pro plan's five-hour and weekly limits and is not billed separately, and names usage credits as the only way requests would cost money beyond the plan

#### Scenario: API key exported only in the shell

- **WHEN** the person's shell exports ANTHROPIC_API_KEY and the status run with the runner's variables reports a claude.ai sign-in
- **THEN** the agent explains the Claude plan case and says AI requests do not use the API key from the shell

#### Scenario: Console sign-in

- **WHEN** the status reports a Console (API) sign-in
- **THEN** the agent says each request is billed per token to that Console organization

#### Scenario: Not signed in

- **WHEN** the status reports that the tool is not signed in
- **THEN** the agent asks the person to sign in with claude auth login, checks the status again, and does not write the runner file until a sign-in is reported

#### Scenario: Status command unavailable

- **WHEN** the auth status command fails or does not exist in the installed version
- **THEN** the agent explains all three billing cases and tells the person how to check which one applies to them

#### Scenario: Personal details stay out of the explanation

- **WHEN** the status output contains an email address and an organization name
- **THEN** the explanation mentions only the sign-in method and the plan

### Requirement: Billing rule carries its source and date

storybook-code-layer/SKILL.md SHALL state the date on which the plan-limit rule for claude -p was verified (2026-12-01) and SHALL name Anthropic's help article "Use the Claude Agent SDK with your Claude plan" as its source. It SHALL tell the agent to follow that article when it reads differently. storybook-code-layer/README.md and docs/code-layer-guide.html SHALL state the month in which the rule was verified (2026-12).

#### Scenario: Re-checking the rule

- **WHEN** a maintainer reads the AI requests section of SKILL.md
- **THEN** they find the verification date 2026-12-01 and the title of the help article to re-check

### Requirement: Missing Claude Code command line tool

When enable_agent.mjs reports runner-missing for Claude Code, the agent SHALL explain that the Claude Code extension for VS Code or Cursor keeps its own binary inside the extension folder. That binary is not on PATH and its path changes with every extension update, so AI requests do not use it. The agent SHALL NOT pass --claude with a path inside an editor extension folder. It SHALL offer to install the standalone Claude Code command line tool and to have the person sign in with claude auth login. After that, it SHALL run enable_agent.mjs again with a dry run first.

#### Scenario: Only the editor extension is installed

- **WHEN** the only claude binary on the machine is inside the Cursor extensions folder and enable_agent.mjs reports runner-missing
- **THEN** the agent explains why the extension's binary is not used, offers the standalone install, and writes no runner file that points into the extensions folder

#### Scenario: Standalone tool installed afterwards

- **WHEN** the person installs the standalone command line tool and signs in
- **THEN** the agent runs enable_agent.mjs with a dry run and then for real, and the runner file's Claude Code command is the standalone binary

### Requirement: Documentation describes usage, not a per-request charge

storybook-code-layer/README.md and docs/code-layer-guide.html SHALL describe the cost of an AI request as usage of the account the command line tool is signed in to. They SHALL use the same three billing cases as the explanation requirement.

- The README measurement table SHALL label the measured per-request US dollar figure as an API-price equivalent. It SHALL state that a Claude plan sign-in draws that amount from the plan's limits instead of paying it.
- The guide's FAQ entry "要花錢嗎？" SHALL NOT answer with an unconditional yes.
- Both documents SHALL state that AI requests need the standalone Claude Code command line tool, signed in, and that the editor extension's built-in binary is not used.

#### Scenario: Reading the cost FAQ

- **WHEN** a reader opens the guide's "要花錢嗎？" entry
- **THEN** the answer first names the account that is used and says a Claude plan sign-in is not billed separately

#### Scenario: Reading the measurement table

- **WHEN** a reader looks at the README measurement row for AI requests
- **THEN** the row reads as usage at API prices of about US$0.16 per request and notes that a plan sign-in draws it from the plan's limits

#### Scenario: Checking what enabling needs

- **WHEN** a reader checks what enabling AI requests requires in the README
- **THEN** the standalone Claude Code command line tool and its sign-in are listed, and the editor extension is named as not sufficient
