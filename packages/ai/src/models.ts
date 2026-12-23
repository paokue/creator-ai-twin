/**
 * Model IDs always come from env (spec 18.7). Defaults live in .env.example, not here.
 */
export type ModelRole = "chat" | "persona" | "fast";

const ENV_KEYS: Record<ModelRole, string> = {
  chat: "CLAUDE_CHAT_MODEL",
  persona: "CLAUDE_PERSONA_MODEL",
  fast: "CLAUDE_FAST_MODEL",
};

export function model(role: ModelRole): string {
  const key = ENV_KEYS[role];
  const value = process.env[key];
  if (!value) throw new Error(`${key} is not set (see .env.example)`);
  return value;
}
