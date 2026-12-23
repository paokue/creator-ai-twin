"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Reloads the page's data when a chat message arrives anywhere (at most every 1.5 s). Pauses in hidden tabs. */
export function Live() {
  const router = useRouter();
  useEffect(() => {
    let source: EventSource | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let last = 0;
    let connectedBefore = false;
    const reload = () => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = undefined;
        last = Date.now();
        router.refresh();
      }, Math.max(0, last + 1500 - Date.now()));
    };
    const sync = () => {
      if (document.hidden) {
        source?.close();
        source = undefined;
      } else if (!source) {
        source = new EventSource("/live");
        source.addEventListener("news", reload);
        // Anything said while disconnected.
        source.addEventListener("ready", () => {
          if (connectedBefore) reload();
          connectedBefore = true;
        });
      }
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      source?.close();
      clearTimeout(timer);
    };
  }, [router]);
  return null;
}
