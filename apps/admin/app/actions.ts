"use server";
import { SignInInput } from "@twinme/shared";
import { isAdminLocale } from "@twinme/shared/admin";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LOCALE_COOKIE, getI18n, requireAdmin } from "@/lib/admin";
import { CHAT_FILE_MAX, sniffChatFile } from "@/lib/chat-file";
import { isUuid } from "@/lib/query";
import { adminDb, signPrivateFile } from "@/lib/supabase";

export type ActionResult = { error?: string };
type DbError = { code?: string; message: string } | null;

/** Database errors carry a key (see the admin_console migration); turn it into the admin's language. */
async function result(error: DbError): Promise<ActionResult> {
  if (!error) {
    revalidatePath("/", "layout");
    return {};
  }
  const { errors } = (await getI18n()).t;
  if (error.message in errors) return { error: errors[error.message as keyof typeof errors] };
  if (error.code === "23514") return { error: errors.blocked_by_rules };
  if (error.code === "42501") return { error: errors.not_admin };
  console.error("admin action failed", error.code, error.message);
  return { error: errors.generic };
}

// ---------- session ----------
export async function signIn(input: { email: string; password: string }): Promise<ActionResult> {
  const { t, base } = await getI18n();
  const parsed = SignInInput.safeParse(input);
  if (!parsed.success) return { error: base.auth.errors.wrongLogin };
  const db = await adminDb();
  const { error } = await db.auth.signInWithPassword(parsed.data);
  if (error) return { error: error.status && error.status < 500 && error.status !== 429 ? base.auth.errors.wrongLogin : base.auth.errors.network };
  // Also the admin check: the function refuses anyone who isn't an active admin.
  const { error: denied } = await db.rpc("admin_record_sign_in");
  if (denied) {
    await db.auth.signOut({ scope: "local" });
    return { error: t.login.notAdmin };
  }
  redirect("/");
}

export async function signOut(): Promise<ActionResult> {
  // "local": ends only this console session, not the same person's app sessions.
  await (await adminDb()).auth.signOut({ scope: "local" });
  redirect("/login");
}

export async function setLanguage(lang: string) {
  if (isAdminLocale(lang)) (await cookies()).set(LOCALE_COOKIE, lang, { path: "/", maxAge: 31_536_000, sameSite: "lax" });
  revalidatePath("/", "layout");
}

// ---------- actions: each runs one audited database function ----------
export async function setSuspended(userId: string, suspend: boolean, reason: string) {
  const { db } = await requireAdmin();
  return result((await db.rpc("admin_set_suspended", { p_user: userId, p_suspend: suspend, p_reason: reason })).error);
}
export async function pauseAi(id: string, reason: string) {
  const { db } = await requireAdmin();
  return result((await db.rpc("admin_pause_twin", { p_twin: id, p_reason: reason })).error);
}
export async function resumeAi(id: string, reason: string) {
  const { db } = await requireAdmin();
  return result((await db.rpc("admin_resume_twin", { p_twin: id, p_reason: reason })).error);
}
export async function reviewVerification(creatorId: string, decision: "retry" | "reject", reason: string) {
  const { db } = await requireAdmin();
  return result((await db.rpc("admin_review_verification", { p_creator: creatorId, p_decision: decision, p_reason: reason })).error);
}
export async function reviewPublish(id: string, decision: "approve" | "reject", reason: string) {
  const { db } = await requireAdmin();
  return result((await db.rpc("admin_review_publish", { p_request: id, p_decision: decision, p_reason: reason })).error);
}
export async function updateReport(id: string, status: "open" | "reviewing" | "actioned" | "dismissed", note: string) {
  const { db } = await requireAdmin();
  return result((await db.rpc("admin_update_report", { p_report: id, p_status: status, p_note: note })).error);
}
export async function reviewModeration(id: string, note: string) {
  const { db } = await requireAdmin();
  return result((await db.rpc("admin_review_moderation", { p_event: id, p_note: note })).error);
}
export async function setSceneActive(id: string, active: boolean) {
  const { db } = await requireAdmin();
  return result((await db.rpc("admin_set_scene_active", { p_scene: id, p_active: active })).error);
}

// ---------- chat ----------
export async function startChat(email: string, creatorId: string): Promise<ActionResult> {
  const { db } = await requireAdmin();
  const { data, error } = await db.rpc("admin_start_chat", { p_email: email, p_creator: creatorId });
  if (error) return result(error);
  redirect(`/chats/${data}`);
}

export async function setChatAi(conversationId: string, on: boolean): Promise<ActionResult> {
  const { db } = await requireAdmin();
  return result((await db.rpc("admin_set_chat_ai", { p_conversation: conversationId, p_on: on })).error);
}

/** Text, or one photo / audio file with an optional caption. Sent as the TwinMe team. */
export async function sendChatMessage(conversationId: string, form: FormData): Promise<ActionResult> {
  const { db, t } = await requireAdmin();
  const text = String(form.get("text") ?? "");
  const file = form.get("file");
  let path: string | undefined, mime: string | undefined;
  if (file instanceof File && file.size > 0) {
    if (!isUuid(conversationId)) return { error: t.errors.not_found };
    if (file.size > CHAT_FILE_MAX) return { error: t.errors.file_too_big };
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = sniffChatFile(bytes);
    if (!type) return { error: t.errors.file_type };
    mime = type.mime;
    path = `${conversationId}/${crypto.randomUUID()}.${type.ext}`;
    // The admin's own session: the storage policy is what allows the upload.
    const { error } = await db.storage.from("team-media").upload(path, bytes, { contentType: mime });
    if (error) {
      console.error("chat upload failed", error.message);
      return { error: t.errors.upload_failed };
    }
  }
  return result((await db.rpc("admin_send_message", { p_conversation: conversationId, p_content: text, p_path: path, p_mime: mime })).error);
}

// ---------- sensitive reads: logged by the database before anything comes back ----------
export type Revealed = { error?: string; text?: string; url?: string; media?: "image" | "audio" };

export async function revealMessage(id: string): Promise<Revealed> {
  const { db, t } = await requireAdmin();
  const { data, error } = await db.rpc("admin_reveal_message", { p_message: id });
  if (error) return result(error);
  return data[0] ? { text: data[0].content ?? `(${data[0].kind})` } : { error: t.errors.not_found };
}

export async function openFile(kind: "reference_face" | "creator_asset" | "generated_media" | "id_document" | "authorization_document", id: string): Promise<Revealed> {
  const { db, t } = await requireAdmin();
  const { data, error } = await db.rpc("admin_open_file", { p_kind: kind, p_id: id });
  if (error) return result(error);
  const url = data[0] ? await signPrivateFile(data[0].bucket, data[0].path) : null;
  if (!url) return { error: t.errors.file_missing };
  return { url, media: /\.(webm|m4a|mp4|mp3|wav|ogg|aac)$/i.test(data[0]!.path) ? "audio" : "image" };
}
