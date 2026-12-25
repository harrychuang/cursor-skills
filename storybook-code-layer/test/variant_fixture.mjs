// A small React project for the component-variant tests: two components in the shape of the Mini Shop ones, a
// dialog that uses them, their stories, and just enough of React's types to check them (no packages needed).
import fs from "node:fs";
import http from "node:http";

import { addon, loadPostcss, makeWorkspace, testProject } from "./helpers.mjs";

const REACT_TYPES = `export type ReactNode = string | number | boolean | null | undefined | object;
export interface ButtonHTMLAttributes { disabled?: boolean; hidden?: boolean; draggable?: boolean; title?: string; type?: "submit" | "reset" | "button"; onClick?: () => void }
export function memo<T>(component: T): T;
export function forwardRef<P>(render: (props: P, ref: unknown) => ReactNode): (props: P & { ref?: unknown }) => ReactNode;
`;
const JSX_TYPES = `export namespace JSX { type Element = object; interface ElementChildrenAttribute { children: {} } interface IntrinsicElements { [name: string]: any } }
export function jsx(...args: unknown[]): JSX.Element;
export function jsxs(...args: unknown[]): JSX.Element;
export const Fragment: unknown;
`;

export const BUTTON = `import { type ButtonHTMLAttributes, type ReactNode } from "react";

export type ButtonVariant = "with-icons" | "text-only";

type ButtonProps = Omit<ButtonHTMLAttributes, "children"> & {
  label: string;
  count?: number;
  icon?: ReactNode;
  onPick?: () => void;
  tone?: "plain";
  loading?: boolean;
  showLeadingIcon?: boolean;
  variant?: ButtonVariant;
};

export function Button({ label, variant = "with-icons", loading = false, showLeadingIcon, disabled, ...rest }: ButtonProps) {
  return <button {...rest} data-component="button" data-variant={variant} disabled={disabled || loading}>{showLeadingIcon ? "+" : ""}{label}</button>;
}
`;
export const QUANTITY = `import { memo, type ButtonHTMLAttributes } from "react";
type Props = Pick<ButtonHTMLAttributes, "disabled" | "onClick"> & { variant: "minus" | "plus" };
export const QuantityButton = memo(({ variant, disabled }: Props) => <button data-component="quantity-button" data-variant={variant} disabled={disabled}>{variant}</button>);
`;
export const DIALOG = `import { Button } from "../button/Button";
import { QuantityButton } from "../quantity-button/QuantityButton";

export function Dialog({ quantity, minQuantity, rest }: { quantity: number; minQuantity: number; rest: object }) {
  return (
    <div data-component="dialog">
      <QuantityButton disabled={quantity <= minQuantity} variant="minus" />
      <QuantityButton variant="plus" />
      <Button label="Add" variant="text-only" />
      <Button label="Braces" variant={'text-only'} />
      <Button label="Bare" />
      <Button label="Off" disabled />
      <Button label="On" disabled={false} />
      <Button label="Spread" variant="text-only" {...rest} />
      <Button {...rest} label="Maybe" />
      <Button
        label="Lines"
        loading
      />
    </div>
  );
}
`;
export const STORIES = `import { Button } from "./Button";

const meta = {
  title: "Components/Button",
  component: Button,
  args: { label: "Add", variant: "with-icons" },
};
export default meta;
type Story = { args?: object; render?: (args: any) => unknown };

export const WithIcons: Story = {
  args: { label: "Icons" },
};

export const TextOnly: Story = {
  args: {
    label: "Text",
    variant: "text-only", // the quiet one
  },
};

export const Bare: Story = {};

export const Rendered: Story = {
  args: { label: "Framed" },
  render: (args) => (
    <div>
      <Button {...args} />
      <Button {...args} variant="text-only" />
    </div>
  ),
};

const shared = "text-only";
export const Computed: Story = { args: { label: "C", variant: shared } };
`;
export const FACTORY = `import preview from "../../../.storybook/preview";
import { Button } from "./Button";

const meta = preview.meta({ component: Button });

export const Plain = meta.story();
export const Dense = meta.story({ args: { label: 'D', variant: 'text-only' } });
`;

export const FILES = {
  "sb/tsconfig.json": `${JSON.stringify({ compilerOptions: { jsx: "react-jsx", module: "ESNext", moduleResolution: "bundler", target: "ES2022", strict: true, skipLibCheck: true, types: [] } })}\n`,
  "sb/node_modules/react/package.json": '{ "name": "react", "version": "19.2.6", "types": "index.d.ts" }\n',
  "sb/node_modules/react/index.d.ts": REACT_TYPES,
  "sb/node_modules/react/jsx-runtime.d.ts": JSX_TYPES,
  "sb/src/components/button/Button.tsx": BUTTON,
  "sb/src/components/quantity-button/QuantityButton.tsx": QUANTITY,
  "sb/src/components/dialog/Dialog.tsx": DIALOG,
  "sb/src/components/button/Button.stories.tsx": STORIES,
  "sb/src/components/button/Factory.stories.tsx": FACTORY,
};

export const variantConfig = (overrides = {}) => ({ components: { roots: ["src/components"], classPrefixes: ["t-"], variants: { files: ["src/**/*.{ts,tsx}"] } }, ...overrides });

export const quiet = { info() {}, warn() {}, error() {} };

/** The app over the fixture, with a dev-server graph whose modules are their own sources (a position is the source's). */
export async function startVariants({ files = {}, config = variantConfig() } = {}) {
  const made = await makeWorkspace({ files: { ...FILES, ...files }, config });
  const { createApp } = await addon("server/app.mjs");
  const { extendWithWrites } = await addon("server/write-routes.mjs");
  const { API_BASE, SESSION_HEADER } = await addon("shared/api-contract.mjs");
  // The fixture has no typescript of its own: the test project's is linked in.
  const linked = `${made.projectRoot}/node_modules/typescript`;
  if (files["sb/node_modules/typescript"] !== null) fs.symlinkSync(fs.realpathSync(`${testProject()}/node_modules/typescript`), linked, "dir");
  const running = new Map();
  const graph = {
    imports: () => null,
    async locate({ url, line, column }) {
      const file = `${made.projectRoot}${url.split("?")[0]}`;
      if (!fs.existsSync(file)) return null;
      if (!running.has(file)) running.set(file, fs.readFileSync(file, "utf8"));
      return { file, line, column: column - 1, source: running.get(file) };
    },
  };
  const app = await createApp({ projectRoot: made.projectRoot, configFile: made.configFile, servedRoots: [made.projectRoot], log: quiet, postcss: await loadPostcss(), graph, extend: extendWithWrites });
  const server = http.createServer((req, res) => {
    req.url = req.url.slice(API_BASE.length) || "/";
    void app.handle(req, res);
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address();
  const post = async (route, body) => {
    const response = await fetch(`http://127.0.0.1:${port}${API_BASE}${route}`, {
      method: "POST",
      headers: { origin: `http://127.0.0.1:${port}`, "content-type": "application/json", [SESSION_HEADER]: app.session },
      body: JSON.stringify(body),
    });
    return { status: response.status, json: await response.json() };
  };
  /** Where `needle` stands in a source file, as the browser would report it. */
  const frame = (file, needle, nth = 0) => {
    const lines = fs.readFileSync(`${made.projectRoot}${file}`, "utf8").split("\n");
    const at = lines.flatMap((text, i) => (text.includes(needle) ? [[i, text.indexOf(needle)]] : []))[nth];
    return { url: file, line: at[0] + 1, column: at[1] + 1 };
  };
  const read = (file) => fs.readFileSync(`${made.projectRoot}${file}`, "utf8");
  return { ...made, app, base: `http://127.0.0.1:${port}${API_BASE}`, post, frame, read, running, close: () => new Promise((done) => server.close(done)) };
}
