import type { Dictionary } from '@twinme/shared';
import type { ImageSource } from 'expo-image';
import { supabase } from './supabase';

/**
 * Bundled art for the sample creators (supabase/seeds/demo_creators.sql) and guest previews.
 * PLACEHOLDERS, must not ship: covers, avatars and banners are Unsplash stock photos of real models
 * (credits in assets/images/PLACEHOLDERS.md). Replace with `pnpm assets:generate` or creators' own uploads.
 * Order matches `home.creators` in the i18n dictionaries.
 */
export const PREVIEW_ART: { avatar: ImageSource; cover: ImageSource }[] = [
  { avatar: require('@/assets/images/creators/mina-avatar.png'), cover: require('@/assets/images/creators/mina-cover.jpg') },
  { avatar: require('@/assets/images/creators/jun-avatar.png'), cover: require('@/assets/images/creators/jun-cover.jpg') },
  { avatar: require('@/assets/images/creators/ara-avatar.png'), cover: require('@/assets/images/creators/ara-cover.jpg') },
  { avatar: require('@/assets/images/creators/sora-avatar.png'), cover: require('@/assets/images/creators/sora-cover.jpg') },
  { avatar: require('@/assets/images/creators/hana-avatar.png'), cover: require('@/assets/images/creators/hana-cover.jpg') },
  { avatar: require('@/assets/images/creators/min-avatar.png'), cover: require('@/assets/images/creators/min-cover.jpg') },
  { avatar: require('@/assets/images/creators/yuna-avatar.png'), cover: require('@/assets/images/creators/yuna-cover.jpg') },
  { avatar: require('@/assets/images/creators/tae-avatar.png'), cover: require('@/assets/images/creators/tae-cover.jpg') },
  { avatar: require('@/assets/images/creators/eun-avatar.png'), cover: require('@/assets/images/creators/eun-cover.jpg') },
  { avatar: require('@/assets/images/creators/rio-avatar.png'), cover: require('@/assets/images/creators/rio-cover.jpg') },
  { avatar: require('@/assets/images/creators/jin-avatar.png'), cover: require('@/assets/images/creators/jin-cover.jpg') },
  { avatar: require('@/assets/images/creators/bomi-avatar.png'), cover: require('@/assets/images/creators/bomi-cover.jpg') },
];

/** Lifestyle photos (no people) for the "Moments" grid, so a creator never shows someone else's portrait. */
export const PREVIEW_MOMENTS: ImageSource[] = [
  require('@/assets/images/moments/mina.jpg'),
  require('@/assets/images/moments/jun.jpg'),
  require('@/assets/images/moments/ara.jpg'),
  require('@/assets/images/moments/sora.jpg'),
  require('@/assets/images/moments/hana.jpg'),
  require('@/assets/images/moments/min.jpg'),
  require('@/assets/images/moments/yuna.jpg'),
  require('@/assets/images/moments/tae.jpg'),
  require('@/assets/images/moments/eun.jpg'),
  require('@/assets/images/moments/rio.jpg'),
  require('@/assets/images/moments/jin.jpg'),
  require('@/assets/images/moments/bomi.jpg'),
];

/** Creators shown in "Online now" (indexes into the preview pool). */
export const ONLINE_PREVIEW = [0, 1, 2, 3, 4, 5];

/** Database ids of the sample creators, in pool order. Same ids as supabase/seeds/demo_creators.sql. */
export const DEMO_CREATOR_IDS = PREVIEW_ART.map((_, i) =>
  // Yuna comes with the admin sample data.
  i === 6 ? 'd2000000-0000-0000-0000-000000000001' : `d2000000-0000-0000-0000-${String(100 + i).padStart(12, '0')}`,
);

type Row = { creator_id: string | null; handle: string | null; followers: number | null; likes: number | null; display_name: string | null; bio: string | null; avatar_url: string | null; languages: string[] | null; image_ready: boolean | null; voice_ready: boolean | null };

export type Creator = {
  id: string;
  handle: string;
  followers: number;
  likes: number;
  name: string;
  tagline: string;
  avatar?: ImageSource | string;
  cover?: ImageSource | string;
  languages: string[];
  online: boolean;
  photos: boolean;
  voice: boolean;
  /** Place in the sample pool; undefined for a real creator. */
  demo?: number;
};

/** Name and photos of a creator. Samples use the bundled art and a translated name; everyone else their own. */
export function creatorLook(t: Dictionary, id: string, name: string, avatarUrl?: string | null) {
  const demo = DEMO_CREATOR_IDS.indexOf(id);
  const art = PREVIEW_ART[demo];
  return {
    name: t.home.creators[demo]?.name ?? name,
    avatar: art?.avatar ?? avatarUrl ?? undefined,
    cover: art?.cover ?? avatarUrl ?? undefined,
    demo: demo < 0 ? undefined : demo,
  };
}

export function toCreator(t: Dictionary, r: Row): Creator {
  const look = creatorLook(t, r.creator_id!, r.display_name ?? '', r.avatar_url);
  return {
    ...look,
    id: r.creator_id!,
    handle: r.handle ?? '',
    followers: r.followers ?? 0,
    likes: r.likes ?? 0,
    tagline: (look.demo !== undefined && t.home.creators[look.demo]?.tagline) || (r.bio ?? ''),
    languages: r.languages ?? [],
    photos: Boolean(r.image_ready),
    voice: Boolean(r.voice_ready),
    online: look.demo !== undefined && ONLINE_PREVIEW.includes(look.demo),
  };
}

export type CreatorRow = Row;
const FIELDS = 'creator_id, handle, followers, likes, display_name, bio, avatar_url, languages, image_ready, voice_ready';
const PAGE_SIZE = 6;

/** `any`: a PostgREST "or" condition, built in creator-search.ts. Empty lists don't filter. */
export type CreatorQuery = { any?: string; categories: string[]; languages: string[] };

/** Live creators, newest first, one page at a time. Open to guests. */
export async function fetchCreators(from: number, find: CreatorQuery): Promise<{ items: Row[]; next: number | null }> {
  // One more than a page tells whether there is another.
  let query = supabase.from('public_creators').select(FIELDS);
  if (find.any) query = query.or(find.any);
  if (find.categories.length) query = query.in('category', find.categories);
  if (find.languages.length) query = query.overlaps('languages', find.languages);
  const { data, error } = await query
    .order('published_at', { ascending: false })
    .order('creator_id')
    .range(from, from + PAGE_SIZE);
  if (error) throw error;
  return { items: (data as Row[]).slice(0, PAGE_SIZE), next: data.length > PAGE_SIZE ? from + PAGE_SIZE : null };
}

/** "Online now" is a preview until there is real presence: it only lists sample creators. */
export async function fetchOnline(): Promise<Row[]> {
  const ids = ONLINE_PREVIEW.map((i) => DEMO_CREATOR_IDS[i]!);
  const { data } = await supabase.from('public_creators').select(FIELDS).in('creator_id', ids);
  return ((data as Row[] | null) ?? []).sort((a, b) => ids.indexOf(a.creator_id!) - ids.indexOf(b.creator_id!));
}

/** null: not live (any more). */
export async function fetchCreator(id: string): Promise<Row | null> {
  const { data, error } = await supabase.from('public_creators').select(FIELDS).eq('creator_id', id).maybeSingle();
  if (error) throw error;
  return data as Row | null;
}

/** Opens the fan's chat with a live creator, or creates it. Returns the chat's id. */
export async function startChat(creatorId: string): Promise<string> {
  const { data, error } = await supabase.rpc('start_chat', { p_creator: creatorId });
  if (error) throw error;
  return data as string;
}
