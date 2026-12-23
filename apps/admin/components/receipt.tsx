import { Check, CheckCheck } from "lucide-react";
import { getI18n } from "@/lib/admin";

/** One tick: sent. Two coloured ticks: the customer has read it. */
export async function Receipt({ read, text }: { read: boolean; text?: boolean }) {
  const { t } = await getI18n();
  const name = read ? t.chats.read : t.chats.sent;
  const Icon = read ? CheckCheck : Check;
  return (
    <span title={name} className={`inline-flex items-center gap-1 whitespace-nowrap ${read ? "font-semibold text-coral-deep" : "text-ink-soft"}`}>
      <Icon size={16} aria-hidden />{text ? name : <span className="sr-only">{name}</span>}
    </span>
  );
}
