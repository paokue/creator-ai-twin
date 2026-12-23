import type Anthropic from "@anthropic-ai/sdk";

/** Chat tools the twin may call (spec 9.2). Kept in a fixed order for prompt caching. */
export const TWIN_TOOLS: Anthropic.Tool[] = [
  {
    name: "send_scene_photo",
    description:
      "Send an AI-generated everyday photo of the creator, e.g. at a cafe. Use sparingly, only when it fits the conversation. Prefer a scene_slug from the catalog.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        scene_slug: { type: ["string", "null"], description: "Catalog scene slug, or null to use description" },
        description: { type: ["string", "null"], description: "Short, everyday, solo scene if no slug fits" },
      },
      required: ["scene_slug", "description"],
      additionalProperties: false,
    },
  },
  {
    name: "send_voice_note",
    description: "Send this reply as a short voice note in the creator's cloned voice.",
    strict: true,
    input_schema: {
      type: "object",
      properties: { text: { type: "string" } },
      required: ["text"],
      additionalProperties: false,
    },
  },
  {
    name: "suggest_live_call",
    description: "Show the booking card when the fan wants to talk to the real creator.",
    strict: true,
    input_schema: { type: "object", properties: {}, required: [], additionalProperties: false },
  },
  {
    name: "save_memory",
    description: "Remember a fact the fan shared about themselves.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        category: {
          type: "string",
          enum: ["name", "birthday", "work", "study", "family", "pet", "preference", "event", "other"],
        },
        content: { type: "string" },
        importance: { type: "integer", enum: [1, 2, 3, 4, 5] },
      },
      required: ["category", "content", "importance"],
      additionalProperties: false,
    },
  },
];
