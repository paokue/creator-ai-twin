-- A fourth honest sender: TwinMe staff. Not 'twin' (that means AI) and not 'creator' (that means the real person).
-- On its own because a new enum value can't be used in the transaction that adds it.
alter type public.message_sender add value if not exists 'team';
