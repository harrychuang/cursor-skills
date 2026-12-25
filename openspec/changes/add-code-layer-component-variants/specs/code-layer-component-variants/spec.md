## Purpose

Lets a person select a rendered React component in Code Layer, see its variant properties, preview another option, and write the choice back to the source code as one undoable apply. It exists so that switching a component's variant works like switching a component property in a design tool, without editing code by hand.

## ADDED Requirements

### Requirement: Variant switching is opt-in
The system SHALL offer variant switching only when the project binding contains `components.variants.files`, a list of 1 to 20 file patterns inside the project. The system SHALL reject a binding that has `components.variants` without `tokens`. The binding proposal tool SHALL propose the setting and SHALL NOT write it without the person's confirmation.

#### Scenario: Binding without the setting
- **WHEN** Storybook starts with a binding that has no `components.variants`
- **THEN** the inspector shows no variant section, the variant routes answer not-found, and the preview page contains no variant hook script

#### Scenario: Binding without tokens
- **WHEN** Storybook starts with a binding that has `components.variants` and no `tokens`
- **THEN** the system reports a configuration error that names `components.variants`

#### Scenario: Eligible project
- **WHEN** the binding proposal tool runs on a project with React 19, `typescript`, a token system, and a component that has a string-option property
- **THEN** the proposal lists `components.variants` as an item to confirm, and the binding file is unchanged

### Requirement: Variant properties are listed for the selected component
The system SHALL resolve a selected element to its nearest rendered component whose source is inside the configured component roots. The system SHALL list that component's own properties whose type is a union of string literals or a boolean, plus the native `disabled` property when the component accepts it. The system SHALL show each property's current rendered value and mark a value that comes from the component's default.

#### Scenario: Component with options and switches
- **WHEN** a person selects an element rendered by a component with listable properties
- **THEN** the inspector lists string options as a choice control and booleans as a switch, each with its current value

##### Example: Mini Shop components

| Component | Listed properties |
| --------- | ----------------- |
| Button | variant (with-icons, text-only), showLeadingIcon, showTrailingIcon, loading, disabled |
| QuantityButton | variant (minus, plus), disabled |

#### Scenario: Component without listable properties
- **WHEN** the selected component has only text, number, node, or function properties
- **THEN** the inspector shows no variant section

#### Scenario: Unsupported renderer
- **WHEN** the rendered component does not expose the development data that locating and previewing need
- **THEN** the variant section states that this React version is not supported, and every other Code Layer feature keeps working

### Requirement: Choosing an option previews without writing
The system SHALL render the chosen value on the canvas before anything is written. The system SHALL keep the preview when a parent component renders again. The system SHALL restore the original values when the person cancels, selects another component, or leaves Code Layer.

#### Scenario: Preview an option
- **WHEN** a person chooses `with-icons` for a Button rendered with `text-only`
- **THEN** the canvas shows the Button with its icons, and no project file changes

#### Scenario: Parent renders during a preview
- **WHEN** a previewed component's parent renders again
- **THEN** the canvas shows the previewed value

#### Scenario: Cancel a preview
- **WHEN** a person cancels the preview
- **THEN** the canvas shows the values that the source code gives

### Requirement: The source place is identified exactly
The system SHALL locate the one JSX element that rendered the selected component, or the current story's `args` when the story's arguments supply the property. The server SHALL accept a place only when the file matches `components.variants.files`, the element name equals the component name, and the literal in the source equals the rendered value or both leave the property unset. The system SHALL refuse the write when no single place meets these conditions.

#### Scenario: Several uses in one file
- **WHEN** a file contains two QuantityButton elements and the person selects the one rendered with `plus`
- **THEN** the shown place is the element whose source has `variant="plus"`

#### Scenario: Story rendered from arguments
- **WHEN** the selected component is rendered from the story's arguments
- **THEN** the shown place is the `args` of the current story

#### Scenario: Place does not match
- **WHEN** the element found at the reported position has another component name or another value
- **THEN** the server answers `variant-not-found` and writes nothing

#### Scenario: Argument changed in Controls
- **WHEN** Storybook Controls hold a different value for the same argument than the story's source
- **THEN** Apply is disabled and the section asks the person to reset Controls

### Requirement: Values that cannot be edited state a reason
The system SHALL list a property whose value is set by an expression, can come from a spread that is not the story's arguments, or lies outside the configured files. The system SHALL disable its control and state the reason in the interface language.

#### Scenario: Value from an expression
- **WHEN** the source has `disabled={quantity <= minQuantity}`
- **THEN** the `disabled` switch shows the current value, is disabled, and states that the code decides the value

#### Scenario: Value from a spread
- **WHEN** an object that is not the story's arguments is spread after the property, or is spread on an element that does not set the property
- **THEN** the control is disabled and states that the spread can decide the value

### Requirement: Apply changes exactly one value
The system SHALL write one property of one source place per apply and SHALL leave every other byte of the file unchanged. The server SHALL accept only a property and value that the component's type allows. The server SHALL refuse the write when the file changed after it was inspected or when the result has more syntax errors than before. For a story's arguments, the system SHALL write only to the current story and SHALL NOT change shared `meta` arguments.

#### Scenario: Apply a JSX value
- **WHEN** a person applies a previewed value to a JSX element
- **THEN** only that attribute changes

##### Example: source forms

| Source before | Choice | Source after |
| ------------- | ------ | ------------ |
| `<Button variant="text-only" />` | with-icons | `<Button variant="with-icons" />` |
| `<Button variant={'text-only'} />` | with-icons | `<Button variant={'with-icons'} />` |
| `<Button label="Add" />` | text-only | `<Button label="Add" variant="text-only" />` |
| `<Button label="Add" />` | disabled on | `<Button label="Add" disabled />` |
| `<Button disabled />` | disabled off | `<Button disabled={false} />` |
| `<Button disabled={false} />` | disabled on | `<Button disabled />` |

#### Scenario: Story inherits the value from meta
- **WHEN** the current story has no own value and a person applies `text-only`
- **THEN** `variant: "text-only"` is added to the current story's `args`, and the `meta` arguments are unchanged

#### Scenario: File changed after inspection
- **WHEN** the source file changes between inspection and apply
- **THEN** the server answers `stale-file` and writes nothing

#### Scenario: Value outside the type
- **WHEN** a request asks for an option that the component's type does not contain
- **THEN** the server answers `variant-target-invalid` and writes nothing

### Requirement: The person sees the effect before applying
The system SHALL show the file, the line, the text before and after, and the number of components on the canvas rendered from the same source place before Apply is available.

#### Scenario: One place renders several components
- **WHEN** a list renders three Buttons from one JSX element and the person chooses another option for one of them
- **THEN** the section states that three components on the canvas change together

### Requirement: Applied variants are verified and undoable
The system SHALL record each variant apply in the shared undo history. After the canvas updates, the system SHALL compare the rendered value with the applied value and report the result. Undo SHALL restore the file byte for byte. The system SHALL refuse a variant apply while an AI run is active or Code Layer is read-only.

#### Scenario: Successful apply
- **WHEN** the canvas renders the applied value after the write
- **THEN** the report states that the change is applied and offers undo

#### Scenario: Canvas does not update
- **WHEN** the applied value is not rendered within 15 seconds
- **THEN** the report states that the file was written, that the canvas does not show the value, and offers undo

#### Scenario: Undo
- **WHEN** a person undoes the latest variant apply
- **THEN** the file's bytes equal the bytes before the apply

#### Scenario: AI run in progress
- **WHEN** a variant apply arrives while an AI run is active
- **THEN** the server refuses it and writes nothing
