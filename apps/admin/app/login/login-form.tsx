"use client";
import { SignInInput } from "@twinme/shared";
import { LoaderCircle } from "lucide-react";
import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";
import { signIn } from "@/app/actions";

// Seeded local admin (supabase/seed.sql), filled in for quick testing. Removed from production builds.
const TEST = process.env.NODE_ENV === "development" ? { email: "admin@example.com", password: "password123" } : { email: "", password: "" };

type Text = Record<"email" | "emailPh" | "password" | "passwordPh" | "submit" | "busy" | "emailError" | "passwordError" | "network", string>;

export function LoginForm({ text }: { text: Text }) {
  const [email, setEmail] = useState(TEST.email);
  const [password, setPassword] = useState(TEST.password);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition(); // stays true until the console has loaded

  const parsed = SignInInput.safeParse({ email, password });
  // Errors appear after the first try, then update live.
  const bad = (field: string) => submitted && !parsed.success && parsed.error.issues.some((i) => i.path[0] === field);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    setError(undefined);
    if (!parsed.success || pending) return;
    start(async () => {
      try {
        const r = await signIn(parsed.data);
        if (r?.error) setError(r.error);
      } catch (e) {
        unstable_rethrow(e); // the redirect after signing in
        setError(text.network);
      }
    });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4" aria-busy={pending}>
      <Field id="email" type="email" autoComplete="username" label={text.email} placeholder={text.emailPh} value={email} onChange={setEmail} error={bad("email") ? text.emailError : undefined} readOnly={pending} />
      <Field id="password" type="password" autoComplete="current-password" label={text.password} placeholder={text.passwordPh} value={password} onChange={setPassword} error={bad("password") ? text.passwordError : undefined} readOnly={pending} />
      {error && <p role="alert" className="rounded-xl bg-[#fde7e4] px-4 py-3 text-sm text-[#a3231a]">{error}</p>}
      <button disabled={pending} className="mt-1 inline-flex items-center justify-center gap-2 rounded-xl bg-ink py-3 font-semibold text-white hover:bg-ink/85 disabled:opacity-80">
        {pending && <LoaderCircle size={18} className="animate-spin" aria-hidden />}
        {pending ? text.busy : text.submit}
      </button>
    </form>
  );
}

type FieldProps = { id: string; type: string; autoComplete: string; label: string; placeholder: string; value: string; onChange: (v: string) => void; error?: string; readOnly: boolean };
function Field({ id, label, onChange, error, ...props }: FieldProps) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold">{label}<span className="text-danger"> *</span></label>
      <input id={id} {...props} onChange={(e) => onChange(e.target.value)} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-e` : undefined}
        className={`mt-1.5 w-full rounded-xl border bg-white px-4 py-3 ${error ? "border-danger" : "border-line"}`} />
      {error && <p id={`${id}-e`} className="mt-1 text-sm text-danger">{error}</p>}
    </div>
  );
}
