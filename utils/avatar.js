export const LEGACY_DEFAULT_PROFILE_PICTURE =
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=200';

export const DEFAULT_PROFILE_PICTURE =
  'https://api.dicebear.com/9.x/adventurer/svg?seed=travel-diaries-default&backgroundColor=b6e3f4,c0aede,d1d4f9';

export const createAvatarUrl = (seed) =>
  `https://api.dicebear.com/9.x/adventurer/svg?seed=${encodeURIComponent(String(seed))}&backgroundColor=b6e3f4,c0aede,d1d4f9`;
