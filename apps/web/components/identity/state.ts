"use client";
import { IDENTITY_SYSTEMS } from "@twinme/shared";
import { useCallback, useEffect, useState } from "react";
import { useI18n } from "@/components/i18n-provider";
import { ApiError, api } from "@/components/onboarding/client";
import type { IdentityState } from "@/lib/identity";

export type { IdentityState };
export type SectionProps = { state: IdentityState; set: (s: IdentityState) => void };

export const identityApi = (path = "", method = "GET", body?: object) =>
  api<IdentityState>(`/api/creator/identity${path}`, { method, body: body && JSON.stringify(body) });

/** The creator's identity, looked at again while something is being built on the server. */
export function useIdentity(active = true) {
  const [state, setState] = useState<IdentityState>();
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => identityApi().then((s) => { setState(s); setFailed(false); }, () => setFailed(true)), []);
  useEffect(() => {
    if (active) void load();
  }, [active, load]);
  const building = IDENTITY_SYSTEMS.some((x) => state?.systems[x].state === "processing");
  useEffect(() => {
    if (!building) return;
    const timer = setInterval(() => void load(), 4000);
    return () => clearInterval(timer);
  }, [building, load]);
  return { state, set: setState, failed };
}

/** What went wrong, in the creator's words. */
export function useIdentityError() {
  const { t } = useI18n();
  const E = t.identity.errors;
  return (e: unknown) => {
    const code = typeof e === "string" ? e : e instanceof ApiError ? e.code : "";
    return E[(code in E ? code : "other") as keyof typeof E];
  };
}
