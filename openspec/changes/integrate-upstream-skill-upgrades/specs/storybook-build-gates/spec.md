## ADDED Requirements

### Requirement: Completion audit
`audit_storybook_gates.mjs` SHALL report each component marked `done` that lacks its state coverage, parity report, documentation or story.

#### Scenario: Strict mode
- **WHEN** the audit runs with `--strict` and a `done` component has a visual source but no parity report
- **THEN** it names the component and exits with a non-zero code

### Requirement: Queue records survive replanning
`plan_component_batches.mjs` SHALL keep State Coverage, filled Context values and custom sections when it rewrites the queue.

#### Scenario: Replan
- **WHEN** the planner runs with `--write --queue` on a queue that has a State Coverage section
- **THEN** the section remains in the rewritten file

### Requirement: Tables are read by header name
The planning and tracing scripts SHALL locate extractor table columns by header name.

#### Scenario: Reordered columns
- **WHEN** a table lists its columns in another order
- **THEN** the scripts return the same values as for the default order
