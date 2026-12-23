## ADDED Requirements

### Requirement: Short reading list for small edits
The director SHALL provide a `build-small` reading list for wording, one size, one spacing or one existing color token.

#### Scenario: The edit grows
- **WHEN** a small edit turns out to need more and `reading-list.mjs build --after build-small` runs
- **THEN** only the sections not yet read are printed

### Requirement: Project skill registry
The director SHALL read `product-design/SKILLS.md` and use a registered skill only at its slot and when its condition holds.

#### Scenario: Invalid entry
- **WHEN** one entry has an unknown slot and another is valid
- **THEN** the first is reported and not used, and the second is used

#### Scenario: No registry
- **WHEN** the project has no `product-design/SKILLS.md`
- **THEN** the director works as before

### Requirement: Instruction files need consent
The director SHALL NOT create or add a block to a project's `AGENTS.md` or `CLAUDE.md` without the person's agreement.

#### Scenario: Block missing
- **WHEN** the status check finds no block in `CLAUDE.md`
- **THEN** no due item asks the agent to write one without asking
