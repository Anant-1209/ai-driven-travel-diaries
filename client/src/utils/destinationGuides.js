const isBengaluruGuide = (post) => {
  const slug = (post.slug || '').toLowerCase();
  const title = (post.title || '').trim().toLowerCase();
  return /^(bengaluru|bangalore)(?:-|$)/.test(slug) ||
    /^(bengaluru|bangalore)(?:\s|:|\(|-|$)/.test(title);
};

export const deduplicateDestinationGuides = (posts) => {
  const hasCanonicalBengaluruGuide = posts.some((post) => post.slug === 'bangalore');
  let keptBengaluruGuide = false;

  return posts.filter((post) => {
    if (!isBengaluruGuide(post)) return true;
    if (hasCanonicalBengaluruGuide) return post.slug === 'bangalore';
    if (keptBengaluruGuide) return false;
    keptBengaluruGuide = true;
    return true;
  });
};
