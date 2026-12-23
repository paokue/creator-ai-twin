import Anthropic from "@anthropic-ai/sdk";

let client: Anthropic | undefined;

/** Server-only. Never import from client components or the mobile app. */
export function claude(): Anthropic {
  client ??= new Anthropic(); // reads ANTHROPIC_API_KEY
  return client;
}
