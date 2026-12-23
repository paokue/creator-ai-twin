"use client";
import { LIVENESS_POSES, type LivenessPose } from "@twinme/shared";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/components/i18n-provider";

const POSE_MS = 1600;
const TICKS = 60;
const PER_POSE = TICKS / LIVENESS_POSES.length;

export type ScanFrames = Record<LivenessPose, Blob>;

/**
 * Live face scan in the browser, styled like setting up Face ID: a round camera view inside a
 * ring of ticks that fills as the user follows each head-pose prompt. One frame per pose.
 * In test mode the poses are timed; with AWS Rekognition this is replaced by the Amplify
 * FaceLivenessDetector, which detects the movement for real.
 */
export function FaceScan({ onDone, onCancel }: { onDone: (frames: ScanFrames) => void; onCancel: () => void }) {
  const { t } = useI18n();
  const T = t.onboarding.identity;
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const cancelled = useRef(false);
  const [error, setError] = useState(false);
  const [phase, setPhase] = useState<"ready" | "scanning" | "done">("ready");
  const [poseIndex, setPoseIndex] = useState(0);
  const [lit, setLit] = useState(0);

  useEffect(() => {
    let stop = false;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "user", width: { ideal: 960 }, height: { ideal: 960 } } })
      .then((s) => {
        if (stop) return s.getTracks().forEach((tr) => tr.stop());
        stream.current = s;
        if (video.current) video.current.srcObject = s;
      })
      .catch(() => setError(true));
    return () => {
      stop = true;
      cancelled.current = true;
      stream.current?.getTracks().forEach((tr) => tr.stop());
    };
  }, []);

  function grab(): Promise<Blob | null> {
    const v = video.current;
    if (!v || !v.videoWidth) return Promise.resolve(null);
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    const ctx = canvas.getContext("2d")!;
    ctx.translate(canvas.width, 0); // mirror, matching what the user saw
    ctx.scale(-1, 1);
    ctx.drawImage(v, 0, 0);
    return new Promise((r) => canvas.toBlob((b) => r(b), "image/jpeg", 0.85));
  }

  async function run() {
    cancelled.current = false;
    setPhase("scanning");
    setLit(0);
    const frames: Partial<ScanFrames> = {};
    for (let i = 0; i < LIVENESS_POSES.length; i++) {
      setPoseIndex(i);
      for (let k = 1; k <= PER_POSE; k++) {
        await new Promise((r) => setTimeout(r, POSE_MS / PER_POSE));
        if (cancelled.current) return;
        setLit(i * PER_POSE + k);
      }
      const frame = await grab();
      if (!frame) return setPhase("ready");
      frames[LIVENESS_POSES[i]!] = frame;
    }
    setPhase("done");
    setTimeout(() => !cancelled.current && onDone(frames as ScanFrames), 700);
  }

  const pose = LIVENESS_POSES[poseIndex]!;
  const prompt = error ? T.cameraError : phase === "done" ? T.complete : phase === "scanning" ? T.prompts[pose] : T.positionHint;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f0b14]/90 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={T.title}>
      <div className="flex w-full max-w-md flex-col items-center gap-7 rounded-3xl bg-[#0f0b14] px-6 py-8 text-white">
        <h2 className="text-xl font-bold">{T.title}</h2>

        <div className="relative flex h-[320px] w-[320px] items-center justify-center" aria-live="polite" aria-label={prompt}>
          {Array.from({ length: TICKS }, (_, i) => (
            <span
              key={i}
              className="absolute h-3.5 w-[3px] rounded-full transition-colors duration-150"
              style={{
                background: i < lit ? (phase === "done" ? "#2fb985" : "#7ee2b8") : "rgba(255,255,255,0.2)",
                transform: `rotate(${(360 / TICKS) * i}deg) translateY(-147px)`,
              }}
            />
          ))}
          <div className="relative h-[250px] w-[250px] overflow-hidden rounded-full bg-[#221a2b]">
            {!error && <video ref={video} autoPlay playsInline muted className="h-full w-full -scale-x-100 object-cover" />}
            {phase === "done" && (
              <div className="absolute inset-0 flex items-center justify-center bg-[#0f0b14]/55 text-6xl text-mint">✓</div>
            )}
          </div>
        </div>

        <div className="min-h-[56px] text-center">
          <p className="text-lg font-semibold">{prompt}</p>
          {phase === "scanning" && (
            <p className="mt-1 text-xs font-semibold text-white/50">
              {poseIndex + 1} / {LIVENESS_POSES.length}
            </p>
          )}
        </div>

        {phase === "ready" && (
          <div className="flex w-full flex-col gap-4">
            <ul className="space-y-1.5 text-sm text-white/75">
              {T.tips.map((tip) => (
                <li key={tip}>✓ {tip}</li>
              ))}
            </ul>
            <div className="flex gap-3">
              <button type="button" onClick={onCancel} className="rounded-full px-5 py-3 text-sm font-semibold text-white/70 hover:bg-white/10">
                {t.common.close}
              </button>
              <button
                type="button"
                disabled={error}
                onClick={run}
                className="bg-sunrise flex-1 rounded-full px-6 py-3 font-bold text-white disabled:opacity-50">
                {T.start}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
