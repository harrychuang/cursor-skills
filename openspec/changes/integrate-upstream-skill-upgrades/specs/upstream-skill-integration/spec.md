## ADDED Requirements

### Requirement: Neutral public content
Integrated files SHALL use this repository's skill names and SHALL NOT contain the upstream repository name, company names or investment examples.

#### Scenario: Scan
- **WHEN** the integrated skill folders are searched for the upstream repository's name
- **THEN** there are zero matches

### Requirement: Neutral Storybook template
The bundled Storybook template SHALL declare every token it references and SHALL install without template development records.

#### Scenario: Fresh install
- **WHEN** `install_storybook_template.mjs` installs the template into an empty folder
- **THEN** the target has no `openspec` folder and no undeclared token reference

### Requirement: One Prototype Inspector
The Prototype Inspector in storybook-product-prototype and in the bundled template SHALL be byte-identical.

#### Scenario: Copies differ
- **WHEN** one copy is edited alone
- **THEN** `test_template_content.test.mjs` fails

### Requirement: Local behaviour is preserved
The integration SHALL keep the extractor naming order, the existing story commands and the Code Layer billing explanation based on the sign-in.

#### Scenario: Naming order
- **WHEN** `test_naming_order.test.mjs` runs after the integration
- **THEN** every test passes
