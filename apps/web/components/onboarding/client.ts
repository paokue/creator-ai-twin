"use client";
import { useEffect, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/browser";

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

/** JSON call to our own API; throws ApiError with the server's `{ error: { code, message } }`. */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "content-type": "application/json", ...init.headers },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(body?.error?.code ?? "error", body?.error?.message ?? "Request failed", res.status);
  return body as T;
}

/** Upload straight to private storage with a one-time token from our API. */
export async function uploadSigned(bucket: string, path: string, token: string, file: Blob, contentType: string) {
  const { error } = await supabaseBrowser().storage.from(bucket).uploadToSignedUrl(path, token, file, { contentType });
  if (error) throw new ApiError("upload_failed", error.message, 500);
}

/** Microphone recorder. Picks a format the browser supports (WebM on Chrome, MP4 on Safari). */
export function useRecorder() {
  const [state, setState] = useState<"idle" | "recording" | "recorded">("idle");
  const [seconds, setSeconds] = useState(0);
  const [result, setResult] = useState<{ blob: Blob; contentType: string; url: string; seconds: number } | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const startedAt = useRef(0);

  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
      recorder.current?.stream.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  async function start() {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mimeType = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((m) => MediaRecorder.isTypeSupported(m));
    const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const contentType = (rec.mimeType || "audio/webm").split(";")[0]!;
      const blob = new Blob(chunks, { type: contentType });
      const secs = Math.round((Date.now() - startedAt.current) / 1000);
      setResult({ blob, contentType, url: URL.createObjectURL(blob), seconds: secs });
      setState("recorded");
    };
    recorder.current = rec;
    startedAt.current = Date.now();
    setSeconds(0);
    setResult(null);
    rec.start();
    setState("recording");
    timer.current = setInterval(() => setSeconds(Math.round((Date.now() - startedAt.current) / 1000)), 250);
  }

  function stop() {
    if (timer.current) clearInterval(timer.current);
    recorder.current?.stop();
  }

  function reset() {
    setResult(null);
    setSeconds(0);
    setState("idle");
  }

  return { state, seconds, result, start, stop, reset };
}
