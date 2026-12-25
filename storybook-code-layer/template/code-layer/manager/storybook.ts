// The Storybook manager API, kept from the addon's register callback: it knows
// which file each story comes from, which swaps need to find the story's code.
type StoryEntry = { importPath?: unknown; args?: Record<string, unknown>; initialArgs?: Record<string, unknown> } | undefined;
type StorybookApi = { getData?: (storyId: string) => StoryEntry; getCurrentStoryData?: () => StoryEntry };

let api: StorybookApi | null = null;

export function keepStorybookApi(value: unknown): void {
  api = value && typeof value === "object" ? (value as StorybookApi) : null;
}

/** The story's file as Storybook indexed it (`./src/Page.stories.tsx`), or null. */
export function storyFileOf(storyId: string | null): string | null {
  if (!api) return null;
  let entry: StoryEntry;
  try {
    entry = storyId && api.getData ? api.getData(storyId) : api.getCurrentStoryData?.();
  } catch {
    entry = undefined;
  }
  const path = entry?.importPath;
  return typeof path === "string" && path !== "" ? path : null;
}

/** Whether Controls hold another value for this argument than the story's source gives. */
export function argChangedInControls(storyId: string | null, name: string): boolean {
  if (!api?.getData || !storyId) return false;
  let entry: StoryEntry;
  try {
    entry = api.getData(storyId);
  } catch {
    return false;
  }
  return Boolean(entry?.args && entry.initialArgs) && entry!.args![name] !== entry!.initialArgs![name];
}
