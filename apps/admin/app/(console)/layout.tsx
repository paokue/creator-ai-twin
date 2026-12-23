import { cookies } from "next/headers";
import { Live } from "@/components/live";
import { Shell } from "@/components/sidebar";
import { requireAdmin } from "@/lib/admin";
import { SIDEBAR_COOKIE } from "@/lib/sidebar-cookie";

export default async function ConsoleLayout({ children }: LayoutProps<"/">) {
  const { me, db } = await requireAdmin();
  const head = { count: "exact", head: true } as const;
  const [reports, moderation, verifications, publish, chats] = await Promise.all([
    db.from("reports").select("id", head).in("status", ["open", "reviewing"]),
    db.from("moderation_events").select("id", head).in("action", ["blocked", "escalated"]).is("reviewed_at", null),
    db.from("creators").select("id", head).eq("verification_status", "in_review"),
    db.from("publish_requests").select("id", head).eq("status", "pending"),
    db.rpc("admin_chats_waiting"),
  ]);
  return (
    <Shell name={me.name} email={me.email} startCollapsed={(await cookies()).get(SIDEBAR_COOKIE)?.value === "1"}
      counts={{ reports: reports.count ?? 0, moderation: moderation.count ?? 0, verifications: (verifications.count ?? 0) + (publish.count ?? 0), chats: chats.data ?? 0 }}>
      <Live />
      {children}
    </Shell>
  );
}
