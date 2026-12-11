export const MAX_PROMPT_LENGTH = 500;

export function isPromptLengthValid(prompt: string): boolean {
  return Array.from(prompt).length <= MAX_PROMPT_LENGTH;
}
