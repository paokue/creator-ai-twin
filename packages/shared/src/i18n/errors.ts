import type { Dictionary } from "./index";

type Issue = { path: PropertyKey[]; code: string };

/** Turn sign-up / age-check validation issues into localized messages. */
export function localizeIssues(issues: readonly Issue[], t: Dictionary): string {
  const e = t.auth.errors;
  const msgs = issues.map((i) => {
    switch (i.path[0]) {
      case "email":
        return e.email;
      case "password":
        return e.password;
      case "displayName":
        return e.displayName;
      case "dateOfBirth":
        return i.code === "custom" ? e.underAge : e.dob;
      case "acceptedTerms":
        return e.acceptTerms;
      default:
        return e.generic;
    }
  });
  return [...new Set(msgs)].join("\n");
}

/** Same messages, keyed by field, for showing each error under its input. */
export function localizeFieldErrors(issues: readonly Issue[], t: Dictionary): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of issues) out[String(issue.path[0])] ??= localizeIssues([issue], t);
  return out;
}

/** Network and wrong-login failures, in the user's language. Other messages pass through. */
export function localizeError(message: string, t: Dictionary): string {
  if (/invalid login credentials/i.test(message)) return t.auth.errors.wrongLogin;
  return /fetch|network/i.test(message) ? t.auth.errors.network : message;
}
