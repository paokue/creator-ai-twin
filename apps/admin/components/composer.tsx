"use client";
import { fmt } from "@twinme/shared";
import { LoaderCircle, Mic, Paperclip, SendHorizontal, Square, X } from "lucide-react";
import { unstable_rethrow } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { sendChatMessage } from "@/app/actions";
import { CHAT_FILE_MAX } from "@/lib/chat-file";
import { useAdminI18n } from "./i18n";

const MAX_SECONDS = 180;
// iPhones can't play WebM, so only record where the browser can write AAC.
const RECORD_AS = ["audio/mp4;codecs=mp4a.40.2", "audio/mp4"];
const recordType = () => (typeof MediaRecorder === "undefined" ? undefined : RECORD_AS.find((m) => MediaRecorder.isTypeSupported(m)));
const never = () => () => {};
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Shrinks a photo to 2048 px and drops its metadata (phone photos carry the location they were taken at). */
async function cleanPhoto(file: File): Promise<File> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 2048 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * k);
  canvas.height = Math.round(bmp.height * k);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.88));
  if (!blob) throw new Error("encode failed");
  return new File([blob], "photo.jpg", { type: "image/jpeg" });
}

/** Text, a photo or audio to the customer, as the TwinMe team. */
export function Composer({ conversationId, note }: { conversationId: string; note: string }) {
  const { t } = useAdminI18n();
  const C = t.chats;
  const [text, setText] = useState("");
  const [file, setFile] = useState<{ file: File; url: string }>();
  const [error, setError] = useState<string>();
  const [seconds, setSeconds] = useState<number>();
  const [pending, start] = useTransition();
  const picker = useRef<HTMLInputElement>(null);
  const recorder = useRef<MediaRecorder>(null);
  const canRecord = useSyncExternalStore(never, () => Boolean(recordType()), () => false);
  const recording = seconds !== undefined;
  const ready = Boolean(text.trim() || file) && !pending && !recording;

  // Leaving the page turns the microphone off.
  useEffect(() => () => recorder.current?.stream.getTracks().forEach((track) => track.stop()), []);
  useEffect(() => {
    if (!recording) return;
    const timer = setInterval(() => setSeconds((s) => (s === undefined ? s : s + 1)), 1000);
    const limit = setTimeout(() => recorder.current?.stop(), MAX_SECONDS * 1000);
    return () => { clearInterval(timer); clearTimeout(limit); };
  }, [recording]);

  function replace(next?: File) {
    if (file) URL.revokeObjectURL(file.url);
    setFile(next && { file: next, url: URL.createObjectURL(next) });
  }

  async function pick(f: File) {
    setError(undefined);
    try {
      const next = f.type.startsWith("image/") ? await cleanPhoto(f) : f;
      if (next.size > CHAT_FILE_MAX) return setError(t.errors.file_too_big);
      if (!/^(image|audio)\//.test(next.type)) return setError(t.errors.file_type);
      replace(next);
    } catch {
      setError(t.errors.file_type); // not a photo this browser can read
    }
  }

  async function record() {
    setError(undefined);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return setError(C.micBlocked);
    }
    const rec = new MediaRecorder(stream, { mimeType: recordType() });
    const parts: Blob[] = [];
    rec.ondataavailable = (e) => parts.push(e.data);
    rec.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      setSeconds(undefined);
      const f = new File(parts, "recording.m4a", { type: "audio/mp4" });
      if (f.size) replace(f);
    };
    recorder.current = rec;
    rec.start();
    setSeconds(0);
  }

  function send() {
    if (!ready) return;
    const form = new FormData();
    form.set("text", text);
    if (file) form.set("file", file.file);
    setError(undefined);
    start(async () => {
      try {
        const r = await sendChatMessage(conversationId, form);
        if (r.error) return setError(r.error);
        setText("");
        replace();
      } catch (e) {
        unstable_rethrow(e);
        setError(t.errors.generic);
      }
    });
  }

  const round = "flex size-10 shrink-0 items-center justify-center rounded-xl text-ink-soft hover:bg-sand hover:text-ink disabled:opacity-40";
  return (
    <form onSubmit={(e) => { e.preventDefault(); send(); }} className="border-t border-line px-3 pb-3 pt-2.5 sm:px-4">
      {error && <p role="alert" className="mb-2 px-1 text-sm text-danger">{error}</p>}
      {file && (
        <div className="mb-2 flex items-center gap-2">
          {file.file.type.startsWith("image/")
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={file.url} alt="" className="size-20 rounded-xl object-cover" />
            : <audio controls src={file.url} className="h-10 w-72 max-w-full" />}
          <button type="button" disabled={pending} onClick={() => replace()} aria-label={C.remove} title={C.remove} className={round}><X size={18} /></button>
        </div>
      )}
      <div className="flex items-end gap-1.5">
        <input ref={picker} type="file" hidden accept="image/jpeg,image/png,image/webp,audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,.mp3,.m4a,.wav"
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void pick(f); }} />
        <button type="button" disabled={pending || recording} onClick={() => picker.current?.click()} aria-label={C.attach} title={C.attach} className={round}><Paperclip size={20} /></button>
        {canRecord && (recording
          ? <button type="button" onClick={() => recorder.current?.stop()} aria-label={C.stop} title={C.stop} className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-danger text-white"><Square size={16} fill="currentColor" /></button>
          : <button type="button" disabled={pending} onClick={() => void record()} aria-label={C.record} title={C.record} className={round}><Mic size={20} /></button>)}
        {recording ? <p role="timer" className="flex-1 px-3 py-2.5 font-semibold tabular-nums text-danger">{fmt(C.recording, { time: clock(seconds) })}</p> : (
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={2000} placeholder={C.placeholder} aria-label={C.placeholder} readOnly={pending}
            // isComposing: in Korean, the first Enter only finishes the syllable.
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
            className="field-sizing-content max-h-40 min-h-10 flex-1 resize-none rounded-xl bg-canvas px-3.5 py-2.5" />
        )}
        <button disabled={!ready} aria-label={pending ? C.sending : C.send} title={C.send} className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-coral-deep text-white disabled:opacity-40">
          {pending ? <LoaderCircle size={18} className="animate-spin" /> : <SendHorizontal size={18} />}
        </button>
      </div>
      <p className="mt-2 px-1 text-[13px] text-ink-soft">{note}</p>
    </form>
  );
}
