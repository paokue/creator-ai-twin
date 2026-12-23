"use client";
import { useState } from "react";

/** Keeps its first private link when the chat reloads, so live updates don't restart audio or flash photos. */
export function ChatMedia({ kind, src, alt }: { kind: "image" | "audio"; src: string; alt: string }) {
  const [url, setUrl] = useState(src);
  const renew = () => { if (url !== src) setUrl(src); }; // the old link has expired
  if (kind === "audio") return <audio controls preload="metadata" src={url} onError={renew} className="m-2 h-10 w-72 max-w-[calc(100%-16px)]" />;
  // Private, expiring link: next/image would cache it.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={alt} onError={renew} className="max-h-80 w-auto max-w-full" />;
}
