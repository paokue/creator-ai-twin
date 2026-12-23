import { fmt } from "@twinme/shared";
import { NewChat } from "@/components/new-chat";
import { Receipt } from "@/components/receipt";
import { PageHeader, Pager, Person, SearchBox, Status, Table, Tabs, TextLink, Toolbar } from "@/components/ui";
import { requireAdmin } from "@/lib/admin";
import { PAGE_SIZE, listParams } from "@/lib/list";
import { must, pageRows } from "@/lib/query";

export default async function ChatsPage({ searchParams }: PageProps<"/chats">) {
  const { db, t, f } = await requireAdmin();
  const p = await listParams(searchParams, ["all", "waiting"]);
  const [chats, live, fans] = await Promise.all([
    db.rpc("admin_list_chats", { p_q: p.q.replace(/^@/, ""), p_limit: PAGE_SIZE, p_offset: p.from, p_waiting: p.status === "waiting" }),
    db.from("public_creators").select("creator_id, display_name, handle").order("display_name").limit(200),
    db.rpc("admin_list_users", { p_role: "fan", p_limit: 50 }),
  ]);
  const rows = pageRows(chats, p, "/chats");
  return (
    <>
      <PageHeader title={t.chats.title} subtitle={t.chats.subtitle}>
        <NewChat emails={must(fans).map((u) => u.email)} creators={must(live).map((c) => ({ id: c.creator_id!, name: `${c.display_name} (@${c.handle})` }))} />
      </PageHeader>
      <Toolbar>
        <SearchBox path="/chats" q={p.q} placeholder={t.chats.searchPh} />
        <Tabs path="/chats" current={p.status} q={p.q} options={[{ value: "all", label: t.common.all }, { value: "waiting", label: t.chats.waiting }]} />
      </Toolbar>
      <Table caption={t.chats.title} rows={rows} filtered={Boolean(p.q) || p.status !== "all"} cols={[
        { head: t.cols.fan, cell: (c) => <Person href={`/chats/${c.id}`} name={c.fan_name} sub={c.fan_email} /> },
        { head: t.cols.creator, cell: (c) => <span className="whitespace-nowrap">{c.creator_name} <span className="text-ink-soft">@{c.creator_handle}</span></span> },
        { head: t.cols.ai, cell: (c) => <Status value={c.ai_status} /> },
        { head: t.cols.messages, right: true, cell: (c) => f.number(c.messages) },
        { head: t.cols.lastMessage, cell: (c) => <span className="whitespace-nowrap">{f.dateTime(c.last_message_at)}</span> },
        { head: t.cols.status, cell: (c) => (
          <span className="inline-flex flex-col items-start gap-1">
            {c.unread > 0 && <span className="whitespace-nowrap rounded-full bg-coral-deep px-2 text-[13px] font-bold tabular-nums text-white">{fmt(t.chats.fresh, { n: c.unread })}</span>}
            {c.waiting ? <Status value="waiting" /> : c.last_sent_read == null ? "—" : <Receipt read={c.last_sent_read} text />}
          </span>
        ) },
        { head: "", right: true, cell: (c) => <span className="whitespace-nowrap"><TextLink to={`/chats/${c.id}`}>{t.chats.open}</TextLink></span> },
      ]} />
      <p className="mt-3 text-sm text-ink-soft">{t.chats.private}</p>
      <Pager path="/chats" page={p.page} total={rows[0]?.total ?? 0} params={{ q: p.q, status: p.status }} />
    </>
  );
}
