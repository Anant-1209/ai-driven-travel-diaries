const CATEGORY_VALUES = new Set(['adventure', 'culture', 'heritage', 'historical', 'nature', 'spiritual']);

const DESTINATION_CATEGORY_OVERRIDES = {
  agra: 'historical',
  amritsar: 'spiritual',
  ayodhya: 'spiritual',
  badrinath: 'spiritual',
  bangalore: 'culture',
  bhimashankar: 'spiritual',
  bengaluru: 'culture',
  chitrakoot: 'spiritual',
  dwarka: 'spiritual',
  gangtok: 'spiritual',
  haridwar: 'spiritual',
  kedarnath: 'spiritual',
  madurai: 'spiritual',
  mumbai: 'heritage',
  omkareshwar: 'spiritual',
  pune: 'historical',
  prayagraj: 'spiritual',
  rameshwaram: 'spiritual',
  rishikesh: 'spiritual',
  sabarimala: 'spiritual',
  shirdi: 'spiritual',
  somnath: 'spiritual',
  tawang: 'spiritual',
  tirupati: 'spiritual',
  ujjain: 'spiritual',
  varanasi: 'spiritual',
  'vaishno devi': 'spiritual',
  jhansi: 'historical',
};
const CURATED_CATEGORY_OVERRIDES = {
  agra: 'historical',
  amritsar: 'spiritual',
  bangalore: 'culture',
  chitrakoot: 'spiritual',
  jhansi: 'historical',
  mumbai: 'heritage',
  omkareshwar: 'spiritual',
  pune: 'historical',
  tawang: 'spiritual',
};
const CURATED_TITLE_CATEGORY_OVERRIDES = {
  bhimashankar: 'spiritual',
};

const normalize = (value) =>
  value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export const getDestinationCategory = (placeName, suggestedCategory) => {
  const normalizedName = normalize(placeName);
  const override = Object.entries(DESTINATION_CATEGORY_OVERRIDES).find(
    ([alias]) => normalizedName === alias || normalizedName.startsWith(`${alias} `)
  )?.[1];
  if (override) return override;

  const normalizedCategory = typeof suggestedCategory === 'string' ? suggestedCategory.trim().toLowerCase() : '';
  return CATEGORY_VALUES.has(normalizedCategory) ? normalizedCategory : 'culture';
};

export const migrateDestinationCategories = async (Post) => {
  const updates = { curatedGuidesUpdated: 0, generatedGuidesUpdated: 0 };

  for (const [slug, category] of Object.entries(CURATED_CATEGORY_OVERRIDES)) {
    const curatedResult = await Post.updateMany(
      { slug, category: { $ne: category } },
      { $set: { category } }
    );
    updates.curatedGuidesUpdated += curatedResult.modifiedCount || curatedResult.nModified || 0;
  }

  for (const [alias, category] of Object.entries(CURATED_TITLE_CATEGORY_OVERRIDES)) {
    const escapedAlias = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const curatedResult = await Post.updateMany(
      {
        source: 'curated',
        title: new RegExp(`^${escapedAlias}\\s*:`, 'i'),
        category: { $ne: category },
      },
      { $set: { category } }
    );
    updates.curatedGuidesUpdated += curatedResult.modifiedCount || curatedResult.nModified || 0;
  }

  for (const [alias, category] of Object.entries(DESTINATION_CATEGORY_OVERRIDES)) {
    const escapedAlias = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const generatedDestination = {
      source: { $ne: 'curated' },
      category: { $ne: category },
      $or: [
        { slug: new RegExp(`^${escapedAlias}(?:-|$)`, 'i') },
        { title: new RegExp(`^${escapedAlias}(?:\\b|\\s|:)`, 'i') },
      ],
    };
    const generatedResult = await Post.updateMany(generatedDestination, { $set: { category } });
    updates.generatedGuidesUpdated += generatedResult.modifiedCount || generatedResult.nModified || 0;
  }

  return updates;
};
