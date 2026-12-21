// Which of the four a provider belongs to.
export type Family = 'claude' | 'chatgpt' | 'gemini' | 'local';
export const PROVIDERS: Record<Exclude<Family, 'local'>, string[]> = { claude: ['anthropic'], chatgpt: ['openai-codex', 'openai'], gemini: ['google-ai-ultra', 'google'] };
export function familyOf(provider: string): Family | undefined {
  if (provider.startsWith('local-')) return 'local';
  for (const [family, ids] of Object.entries(PROVIDERS)) if (ids.includes(provider)) return family as Family;
}
/** The model pi itself starts with, for each provider. */
export const PREFERRED: Record<string, string> = { anthropic: 'claude-opus-5-5', 'openai-codex': 'gpt-6.2-sol', openai: 'gpt-6.2-sol' };
