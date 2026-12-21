# director-lifecycle Specification

## Purpose

Define how uiux-director preserves approved visual references, manages redesigns, routes evidence-based reviews, and renders design stories while supporting earlier projects.

## Requirements

### Requirement: Reference finish
The director SHALL compare a selected design in greyscale and retain rest and open screenshots for V15.

#### Scenario: Older direction
- **WHEN** the direction has no reference screenshot
- **THEN** V15 is marked inapplicable


<!-- @trace
source: integrate-uiux-director-upgrades
updated: 2026-12-21
code:
  - uiux-director/assets/story-slides.template.html
  - uiux-director/assets/story-film.template.html
  - uiux-director/references/story-film.md
  - uiux-director/assets/direction-comparison.template.html
  - uiux-director/references/review-report-template.md
  - uiux-director/references/project-memory.md
  - uiux-director/assets/decision-board.template.html
  - uiux-director/README.md
  - uiux-director/scripts/story-slides.mjs
  - uiux-director/assets/DESIGN_DIRECTION.template.md
  - uiux-director/SKILL.md
  - uiux-director/references/reading-list.md
  - uiux-director/scripts/story-film.mjs
  - uiux-director/assets/color-system.template.html
  - uiux-director/references/redesign.md
  - uiux-director/scripts/story-style.mjs
  - uiux-director/assets/DECISION_LOG.template.md
  - uiux-director/scripts/story.mjs
  - uiux-director/references/story-legacy.md
  - uiux-director/references/visual-craft.md
  - uiux-director/assets/review-report.template.html
  - uiux-director/references/story.md
  - uiux-director/references/acceptance.md
  - uiux-director/references/design-direction.md
  - uiux-director/assets/EXPERIENCE_MAP.template.md
  - uiux-director/scripts/project-memory.mjs
  - uiux-director/assets/DESIGN_CONVENTIONS.template.md
tests:
  - uiux-director/scripts/test_story_style.test.mjs
  - uiux-director/scripts/test_project_memory.test.mjs
  - uiux-director/scripts/test_reading_list.test.mjs
  - uiux-director/scripts/test_lifecycle.test.mjs
  - uiux-director/scripts/test_skill_consistency.test.mjs
  - uiux-director/scripts/test_story_film.test.mjs
  - uiux-director/scripts/test_story_slides.test.mjs
-->

---
### Requirement: Scoped redesign
The director SHALL archive prior documents and assess returning users before a scoped redesign.

#### Scenario: Preview
- **WHEN** a redesign is previewed with `project-memory.mjs redesign ./demo --date 2026-12-21 --dry-run`
- **THEN** no project files change


<!-- @trace
source: integrate-uiux-director-upgrades
updated: 2026-12-21
code:
  - uiux-director/assets/story-slides.template.html
  - uiux-director/assets/story-film.template.html
  - uiux-director/references/story-film.md
  - uiux-director/assets/direction-comparison.template.html
  - uiux-director/references/review-report-template.md
  - uiux-director/references/project-memory.md
  - uiux-director/assets/decision-board.template.html
  - uiux-director/README.md
  - uiux-director/scripts/story-slides.mjs
  - uiux-director/assets/DESIGN_DIRECTION.template.md
  - uiux-director/SKILL.md
  - uiux-director/references/reading-list.md
  - uiux-director/scripts/story-film.mjs
  - uiux-director/assets/color-system.template.html
  - uiux-director/references/redesign.md
  - uiux-director/scripts/story-style.mjs
  - uiux-director/assets/DECISION_LOG.template.md
  - uiux-director/scripts/story.mjs
  - uiux-director/references/story-legacy.md
  - uiux-director/references/visual-craft.md
  - uiux-director/assets/review-report.template.html
  - uiux-director/references/story.md
  - uiux-director/references/acceptance.md
  - uiux-director/references/design-direction.md
  - uiux-director/assets/EXPERIENCE_MAP.template.md
  - uiux-director/scripts/project-memory.mjs
  - uiux-director/assets/DESIGN_CONVENTIONS.template.md
tests:
  - uiux-director/scripts/test_story_style.test.mjs
  - uiux-director/scripts/test_project_memory.test.mjs
  - uiux-director/scripts/test_reading_list.test.mjs
  - uiux-director/scripts/test_lifecycle.test.mjs
  - uiux-director/scripts/test_skill_consistency.test.mjs
  - uiux-director/scripts/test_story_film.test.mjs
  - uiux-director/scripts/test_story_slides.test.mjs
-->

---
### Requirement: Specialist review
The director SHALL route visual, geometry and cross-platform checks to local skills and report missing evidence.

#### Scenario: Missing platform
- **WHEN** the requested iOS and Android comparison has only an `ios/home.png` render
- **THEN** the comparison remains unverified


<!-- @trace
source: integrate-uiux-director-upgrades
updated: 2026-12-21
code:
  - uiux-director/assets/story-slides.template.html
  - uiux-director/assets/story-film.template.html
  - uiux-director/references/story-film.md
  - uiux-director/assets/direction-comparison.template.html
  - uiux-director/references/review-report-template.md
  - uiux-director/references/project-memory.md
  - uiux-director/assets/decision-board.template.html
  - uiux-director/README.md
  - uiux-director/scripts/story-slides.mjs
  - uiux-director/assets/DESIGN_DIRECTION.template.md
  - uiux-director/SKILL.md
  - uiux-director/references/reading-list.md
  - uiux-director/scripts/story-film.mjs
  - uiux-director/assets/color-system.template.html
  - uiux-director/references/redesign.md
  - uiux-director/scripts/story-style.mjs
  - uiux-director/assets/DECISION_LOG.template.md
  - uiux-director/scripts/story.mjs
  - uiux-director/references/story-legacy.md
  - uiux-director/references/visual-craft.md
  - uiux-director/assets/review-report.template.html
  - uiux-director/references/story.md
  - uiux-director/references/acceptance.md
  - uiux-director/references/design-direction.md
  - uiux-director/assets/EXPERIENCE_MAP.template.md
  - uiux-director/scripts/project-memory.mjs
  - uiux-director/assets/DESIGN_CONVENTIONS.template.md
tests:
  - uiux-director/scripts/test_story_style.test.mjs
  - uiux-director/scripts/test_project_memory.test.mjs
  - uiux-director/scripts/test_reading_list.test.mjs
  - uiux-director/scripts/test_lifecycle.test.mjs
  - uiux-director/scripts/test_skill_consistency.test.mjs
  - uiux-director/scripts/test_story_film.test.mjs
  - uiux-director/scripts/test_story_slides.test.mjs
-->

---
### Requirement: Story compatibility
The director SHALL support slide and film output alongside existing story commands.

#### Scenario: Legacy story
- **WHEN** an existing story is built with `story.mjs build ./demo product-design/stories/home.json`
- **THEN** the original renderer remains available

<!-- @trace
source: integrate-uiux-director-upgrades
updated: 2026-12-21
code:
  - uiux-director/assets/story-slides.template.html
  - uiux-director/assets/story-film.template.html
  - uiux-director/references/story-film.md
  - uiux-director/assets/direction-comparison.template.html
  - uiux-director/references/review-report-template.md
  - uiux-director/references/project-memory.md
  - uiux-director/assets/decision-board.template.html
  - uiux-director/README.md
  - uiux-director/scripts/story-slides.mjs
  - uiux-director/assets/DESIGN_DIRECTION.template.md
  - uiux-director/SKILL.md
  - uiux-director/references/reading-list.md
  - uiux-director/scripts/story-film.mjs
  - uiux-director/assets/color-system.template.html
  - uiux-director/references/redesign.md
  - uiux-director/scripts/story-style.mjs
  - uiux-director/assets/DECISION_LOG.template.md
  - uiux-director/scripts/story.mjs
  - uiux-director/references/story-legacy.md
  - uiux-director/references/visual-craft.md
  - uiux-director/assets/review-report.template.html
  - uiux-director/references/story.md
  - uiux-director/references/acceptance.md
  - uiux-director/references/design-direction.md
  - uiux-director/assets/EXPERIENCE_MAP.template.md
  - uiux-director/scripts/project-memory.mjs
  - uiux-director/assets/DESIGN_CONVENTIONS.template.md
tests:
  - uiux-director/scripts/test_story_style.test.mjs
  - uiux-director/scripts/test_project_memory.test.mjs
  - uiux-director/scripts/test_reading_list.test.mjs
  - uiux-director/scripts/test_lifecycle.test.mjs
  - uiux-director/scripts/test_skill_consistency.test.mjs
  - uiux-director/scripts/test_story_film.test.mjs
  - uiux-director/scripts/test_story_slides.test.mjs
-->