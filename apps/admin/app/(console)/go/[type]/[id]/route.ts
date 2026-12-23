import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { isUuid } from "@/lib/query";

/** Links from reports and the audit log: turns "twin <id>" or "creator <id>" into that person's account page. */
export async function GET(_req: Request, ctx: RouteContext<"/go/[type]/[id]">) {
  const { type, id } = await ctx.params;
  const { db } = await requireAdmin();
  if (isUuid(id)) {
    if (type === "user") redirect(`/users/${id}`);
    if (type === "conversation") redirect(`/chats/${id}`);
    if (type === "report") redirect(`/reports/${id}`);
    let creatorId: string | undefined = type === "creator" ? id : undefined;
    if (type === "twin") creatorId = (await db.from("twins").select("creator_id").eq("id", id).maybeSingle()).data?.creator_id;
    if (creatorId) {
      const { data } = await db.from("creators").select("profile_id").eq("id", creatorId).maybeSingle();
      if (data) redirect(`/users/${data.profile_id}`);
    }
  }
  redirect("/users/not-found");
}
