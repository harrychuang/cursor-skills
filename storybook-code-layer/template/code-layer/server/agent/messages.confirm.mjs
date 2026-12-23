// Text of the approval dialog and of the terminal code, in both interface
// languages. The dev server shows it outside the page, so it cannot come from
// the page's message catalogs; the two languages must keep the same keys.

export const SUMMARY_TEXT_LIMIT = 600;
/** The earlier request and the agent's question, shown as context above a follow-up's answer. */
export const SUMMARY_CONTEXT_LIMIT = 200;

export const CONFIRM_TEXT = {
  "zh-Hant": {
    title: "Code Layer：允許 AI 修改？",
    colon: "：",
    allow: "允許",
    deny: "拒絕",
    intro: "Storybook 裡有人請 AI 修改這個專案。只有你在這裡按「允許」，AI 才會開始。",
    project: "專案",
    element: "元件",
    runner: "使用",
    allowed: "AI 只能修改",
    request: "需求",
    answer: "你的回答",
    question: "AI 的問題",
    original: "原本的需求",
    truncated: (n, limit = SUMMARY_TEXT_LIMIT) => `（只顯示前 ${limit} 字，全文 ${n} 字）`,
    cost: "每次請求會使用你自己帳號的額度。AI 在專案的複本上工作，結果通過檢查才會寫入，而且可以還原。",
    sceneAllowed: (file) => [`${file}（只改既有色票的色碼）`, "部件改用哪個既有色票"],
    sceneNote: "AI 改完並通過檢查後，Code Layer 會在複本裡用 Blender 更新受影響的模型（不執行 .blend 內嵌的腳本），再執行專案自己的匯出。",
    swapNote: "這次 AI 要把場景上的物件換成另一個物件，會修改上面列出的程式檔。通過檢查後不會直接寫入：Storybook 的面板會先顯示改了哪幾行，你按「套用」才寫入，也可以捨棄。",
    code: (code) => `在 Storybook 的對話框輸入這個代碼以允許：${code}`,
  },
  en: {
    title: "Code Layer: allow an AI edit?",
    colon: ": ",
    allow: "Allow",
    deny: "Deny",
    intro: "Someone in Storybook asked an AI agent to change this project. Nothing starts unless you allow it here.",
    project: "Project",
    element: "Element",
    runner: "Runner",
    allowed: "The agent may only change",
    request: "Request",
    answer: "Your answer",
    question: "The agent's question",
    original: "Original request",
    truncated: (n, limit = SUMMARY_TEXT_LIMIT) => `(first ${limit} of ${n} characters shown)`,
    cost: "Each request uses your own account's quota. The agent works on a copy of the project; its result is written only after it passes the checks, and it can be undone.",
    sceneAllowed: (file) => [`${file} (colors of existing palette entries only)`, "which existing palette token a part uses"],
    sceneNote: "Once the agent's change passes the checks, Code Layer updates the affected models with Blender in the copy (scripts embedded in .blend files do not run), then runs the project's own export.",
    swapNote: "The agent will swap a placed object for another one by changing the source files listed above. Nothing is written when the checks pass: the Storybook panel first shows the changed lines, and only Apply writes them; you can also discard them.",
    code: (code) => `To allow it, type this code in the Storybook dialog: ${code}`,
  },
};
