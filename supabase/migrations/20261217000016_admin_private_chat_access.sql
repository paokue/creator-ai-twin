-- Private chats are not browsable by admins. Reported or flagged messages are opened one at a time through
-- admin_reveal_message(), which writes the audit log first (spec 12.7: access logged).
drop policy "admin read" on public.messages;
drop policy "admin read" on public.conversations;
drop policy "admin read" on public.fan_memories;
