import { BuildError, describeSituation } from "@twinme/ai";
import { PhotoRequestInput } from "@twinme/shared";
import { apiError, parseBody, requireUser } from "@/lib/api";
import { makePhoto, photoOptions } from "@/lib/media";

export const maxDuration = 180;
const STATUS: Record<string, number> = { daily_limit: 429, chat_first: 409, scene_unavailable: 409, photos_unavailable: 409, unavailable: 409, unsafe_image: 422, not_the_creator: 422,
  not_both: 422, selfie_not_you: 422, selfie_needed: 409, together_unavailable: 409 };

/** GET /api/creators/:id/photos — what this fan can ask this creator for. */
export async function GET(req: Request, ctx: RouteContext<"/api/creators/[id]/photos">) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  return Response.json(await photoOptions(auth.user.id, (await ctx.params).id));
}

/** POST /api/creators/:id/photos — a fan asks for an AI photo: an approved scene or their own situation, alone or together. */
export async function POST(req: Request, ctx: RouteContext<"/api/creators/[id]/photos">) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, PhotoRequestInput);
  if ("error" in body) return body.error;
  const { sceneId, situation, together } = body.data, { id } = await ctx.params;
  try {
    // Before anything is paid for: the description is checked, and refused if it doesn't suit a photo of a real person.
    const o = await photoOptions(auth.user.id, id);
    if (!o.photos) return apiError(409, "photos_unavailable", "No photos from this creator");
    if (o.leftToday < 1) return apiError(429, "daily_limit", "Daily limit reached");
    const checked = situation && o.situations ? await describeSituation(situation) : undefined;
    if (checked === null) return apiError(422, "situation_refused", "Not a situation for a photo");
    return Response.json(await makePhoto(auth.user.id, id, sceneId ? { sceneId, together } : { situation: checked ?? "", together }), { status: 201 });
  } catch (e) {
    console.error("photo failed:", e instanceof Error ? e.message : e);
    const code = e instanceof BuildError && e.code in STATUS ? e.code : "failed";
    return apiError(STATUS[code] ?? 502, code, "The photo could not be made");
  }
}
