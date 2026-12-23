## ADDED Requirements

### Requirement: Standing rules come first
The `SKILL.md` of design-system-extractor and ds-to-storybook SHALL place every gate before the `standing-rules-end` marker, within the first 19,000 characters of the body.

#### Scenario: A gate is moved after the marker
- **WHEN** a heading ending in "Gate" appears after the marker
- **THEN** `test_skill_layout.test.mjs` fails

### Requirement: Rules are re-read after compaction
Both skills SHALL instruct the agent to re-read `SKILL.md` from disk after a compaction or in a new session.

#### Scenario: Resumed run
- **WHEN** a session continues after its conversation was compacted
- **THEN** the standing rules direct the agent to re-read the file before editing
