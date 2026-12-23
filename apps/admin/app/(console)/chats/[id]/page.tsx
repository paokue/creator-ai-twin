import { fmt } from "@twinme/shared";
import Link from "next/link";
import { notFound } from "next/navigation";
import { openFile, setChatAi } from "@/app/actions";
import { ActionButton } from "@/components/action-button";
import { ChatMedia } from "@/components/chat-media";
import { Composer } from "@/components/composer";
import { Receipt } from "@/components/receipt";
import { Reveal } from "@/components/reveal";
import { ScrollToEnd } from "@/components/scroll-to-end";
import { PageHeader, Status, TextLink } from "@/components/ui";
import { requireAdmin } from "@/lib/admin";
import { label } from "@/lib/format";
import { isUuid, must } from "@/lib/query";

const STEP = 100;
const MAX = 1000;

export default async function ChatPage({ params, searchParams }: PageProps<"/chats/[id]">) {
  const { id } = await params;
  const show = Math.min(MAX, Math.max(STEP, Number((await searchParams).show) || STEP));
  const { db, t, f } = await requireAdmin();
  if (!isUuid(id)) notFound();
  const [chat] = must(await db.rpc("admin_list_chats", { p_id: id }));
  if (!chat) notFound();
  const messages = must(await db.rpc("admin_open_chat", { p_conversation: id, p_limit: show }));
  const paths = messages.flatMap((m) => m.attachment_path ?? []);
  const { data: signed } = paths.length ? await db.storage.from("team-media").createSignedUrls(paths, 3600) : { data: [] };
  const urls = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  const C = t.chats;
  const readAt = chat.fan_last_read_at ? Date.parse(chat.fan_last_read_at) : 0;
  const names: Record<string, string> = { fan: chat.fan_name, twin: fmt(C.ai, { creator: chat.creator_name }), team: C.team, creator: chat.creator_name, system: t.terms.system };

  return (
    <>
      <PageHeader title={fmt(C.with, { fan: chat.fan_name, creator: chat.creator_name })} subtitle={C.private}>
        <span className="flex gap-4 self-center">
          <TextLink to={`/users/${chat.fan_id}`}>{t.cols.fan}</TextLink>
          <TextLink to={`/users/${chat.creator_profile_id}`}>{t.cols.creator}</TextLink>
        </span>
      </PageHeader>
      <section className="flex h-[calc(100dvh-230px)] min-h-[420px] flex-col overflow-hidden rounded-2xl bg-white">
        <ScrollToEnd watch={messages.at(-1)?.id} label={C.title}>
          {chat.messages > messages.length && show < MAX && (
            <p className="pb-4 text-center text-sm"><Link className="font-semibold text-coral-deep" href={`/chats/${id}?show=${show + STEP}`}>{C.older}</Link></p>
          )}
          {messages.length === 0 && <p className="py-14 text-center text-ink-soft">{C.empty}</p>}
          <ol>
            {messages.map((m, i) => {
              const fan = m.sender === "fan";
              const first = messages[i - 1]?.sender !== m.sender;
              const url = m.attachment_path ? urls.get(m.attachment_path) : undefined;
              const tone = fan ? "bg-canvas" : m.sender === "team" ? "bg-[#ece7f5] text-[#36205c]" : "bg-[#ffeae5]";
              return (
                <li key={m.id} className={`flex flex-col ${fan ? "items-start" : "items-end"} ${first ? "mt-5 first:mt-0" : "mt-1.5"}`}>
                  {first && <p className="mb-1 px-1 text-[13px] font-semibold text-ink-soft">{names[m.sender] ?? m.sender}</p>}
                  <div className={`max-w-[min(80%,520px)] overflow-hidden rounded-2xl ${tone}`}>
                    {m.attachment_path && !url && <p className="px-4 py-2.5 text-danger">{t.errors.file_missing}</p>}
                    {url && <ChatMedia kind={m.kind === "image" ? "image" : "audio"} src={url} alt={m.content ?? t.terms.image} />}
                    {m.media_id && <div className="p-3"><Reveal label={t.common.view} action={openFile.bind(null, "generated_media", m.media_id)} /></div>}
                    {m.content ? <p className="whitespace-pre-wrap break-words px-4 py-2.5">{m.content}</p>
                      : !m.attachment_path && !m.media_id && <p className="px-4 py-2.5 text-ink-soft">{label(t.terms, m.kind)}</p>}
                  </div>
                  <p className="mt-1 flex items-center gap-2 px-1 text-xs text-ink-soft">
                    {f.dateTime(m.created_at)}
                    {!fan && m.sender !== "system" && m.moderation_status !== "blocked" && <Receipt read={Date.parse(m.created_at) <= readAt} />}
                    {m.moderation_status && m.moderation_status !== "ok" && <Status value={m.moderation_status} />}
                  </p>
                </li>
              );
            })}
          </ol>
        </ScrollToEnd>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3">
          <p className="flex items-center gap-2 text-sm font-medium">
            <span aria-hidden className={`size-2 shrink-0 rounded-full ${chat.ai_answers ? "bg-[#22a06b]" : chat.ai_paused_reason === "crisis" ? "bg-danger" : "bg-ink-soft"}`} />
            {chat.ai_answers ? fmt(C.aiOn, { creator: chat.creator_name }) : chat.ai_paused_reason === "crisis" ? C.aiCrisis : chat.ai_paused_reason ? C.aiOff : C.aiNotLive}
          </p>
          {chat.ai_paused_reason ? <ActionButton small reason="none" label={C.turnOn} body={C.turnOnBody} action={setChatAi.bind(null, id, true)} />
            : chat.ai_answers && <ActionButton small reason="none" label={C.turnOff} body={C.turnOffBody} action={setChatAi.bind(null, id, false)} />}
        </div>
        <Composer conversationId={id} note={fmt(C.composerNote, { creator: chat.creator_name })} />
      </section>
    </>
  );
}
