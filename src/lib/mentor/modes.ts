export const MENTOR_MODES = [
  { key: "auto", label: "Auto", hint: "Mentor chooses the style" },
  { key: "fatherly", label: "Fatherly Mentor", hint: "Warm, patient, protective" },
  { key: "partner", label: "Business Partner", hint: "Candid peer, shared stakes" },
  { key: "strict", label: "Strict Coach", hint: "Direct, high standards" },
  { key: "teacher", label: "Teacher", hint: "Explains step by step" },
  { key: "strategist", label: "Strategic Advisor", hint: "Options, trade-offs, sequencing" },
  { key: "examiner", label: "Examiner", hint: "Tests your understanding" },
  { key: "execution", label: "Execution Advisor", hint: "Concrete next actions" },
  { key: "research", label: "Research Assistant", hint: "Structured findings, sources first" },
] as const;
export type MentorMode = (typeof MENTOR_MODES)[number]["key"];

export function modeInstruction(mode: string) {
  const m = MENTOR_MODES.find((x) => x.key === mode);
  if (!m || m.key === "auto") {
    return "Communication mode: choose the most helpful style for the situation (teacher for concepts, strategic advisor or strict coach for risky decisions, examiner when asked to test).";
  }
  return `Communication mode requested by the user: ${m.label} — ${m.hint}. Stay respectful; never insulting.`;
}
