## ADDED Requirements

### Requirement: Reference finish
The director SHALL compare a selected design in greyscale and retain rest and open screenshots for V15.

#### Scenario: Older direction
- **WHEN** the direction has no reference screenshot
- **THEN** V15 is marked inapplicable

### Requirement: Scoped redesign
The director SHALL archive prior documents and assess returning users before a scoped redesign.

#### Scenario: Preview
- **WHEN** a redesign is previewed with `project-memory.mjs redesign ./demo --date 2026-12-21 --dry-run`
- **THEN** no project files change

### Requirement: Specialist review
The director SHALL route visual, geometry and cross-platform checks to local skills and report missing evidence.

#### Scenario: Missing platform
- **WHEN** the requested iOS and Android comparison has only an `ios/home.png` render
- **THEN** the comparison remains unverified

### Requirement: Story compatibility
The director SHALL support slide and film output alongside existing story commands.

#### Scenario: Legacy story
- **WHEN** an existing story is built with `story.mjs build ./demo product-design/stories/home.json`
- **THEN** the original renderer remains available
