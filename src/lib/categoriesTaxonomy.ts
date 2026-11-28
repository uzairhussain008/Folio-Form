import type { CategoryRecord } from './contentTypes.ts';

export interface MainCategoryTaxonomy {
  id: string;
  name: string;
  slug: string;
  description: string;
  leadNote: string;
  subcategories: {
    id: string;
    name: string;
    slug: string;
    description: string;
  }[];
}

export const SECTION_4_TAXONOMY: MainCategoryTaxonomy[] = [
  {
    id: 'cat-inspiration',
    name: 'Inspiration',
    slug: 'inspiration',
    description:
      'Curated visual studies in identity systems, hand-crafted illustration, packaging, and expressive typography.',
    leadNote: 'Department I · Visual Studies & Craft',
    subcategories: [
      { id: 'sub-logo-design-ideas', name: 'Logo design ideas', slug: 'logo-design-ideas', description: 'Distinctive wordmarks, monograms, and symbol studies.' },
      { id: 'sub-branding-inspiration', name: 'Branding inspiration', slug: 'branding-inspiration', description: 'Cohesive visual identities, art direction, and brand worlds.' },
      { id: 'sub-hand-drawn-design', name: 'Hand-drawn design', slug: 'hand-drawn-design', description: 'Ink linework, organic lettering, and studio illustration.' },
      { id: 'sub-watercolor-illustrations', name: 'Watercolor illustrations', slug: 'watercolor-illustrations', description: 'Pigment studies, botanical plates, and editorial washes.' },
      { id: 'sub-packaging-design', name: 'Packaging design', slug: 'packaging-design', description: 'Structural dielines, paper stocks, and shelf presence.' },
      { id: 'sub-typography-inspiration', name: 'Typography inspiration', slug: 'typography-inspiration', description: 'Editorial grid compositions, serif specimens, and kinetic type.' },
      { id: 'sub-social-media-design', name: 'Social media design', slug: 'social-media-design', description: 'Carousel systems, editorial stories, and cohesive grid templates.' },
      { id: 'sub-creative-design-trends', name: 'Creative design trends', slug: 'creative-design-trends', description: 'Thoughtful analysis of enduring shifts in visual culture.' },
    ],
  },
  {
    id: 'cat-free-resources',
    name: 'Free Resources',
    slug: 'free-resources',
    description:
      'Guides and recommendations for open-license fonts, studio mockups, SVG assets, and practical templates.',
    leadNote: 'Department II · Open Studio Library',
    subcategories: [
      { id: 'sub-free-fonts', name: 'Free fonts', slug: 'free-fonts', description: 'High-craft open-source typefaces and foundry freebies.' },
      { id: 'sub-free-mockups', name: 'Free mockups', slug: 'free-mockups', description: 'Natural-light print, packaging, and device presentation files.' },
      { id: 'sub-free-vectors', name: 'Free vectors', slug: 'free-vectors', description: 'Scalable geometric marks, ornaments, and editorial badges.' },
      { id: 'sub-svg-resources', name: 'SVG resources', slug: 'svg-resources', description: 'Clean, lightweight icons, dividers, and crisp vector paths.' },
      { id: 'sub-free-templates', name: 'Free templates', slug: 'free-templates', description: 'Client decks, brand guideline starters, and editorial grids.' },
      { id: 'sub-free-illustrations', name: 'Free illustrations', slug: 'free-illustrations', description: 'Hand-crafted editorial spot illustrations and texture sets.' },
      { id: 'sub-free-creative-tools', name: 'Free creative tools', slug: 'free-creative-tools', description: 'Browser utilities for color contrast, type pairing, and grids.' },
    ],
  },
  {
    id: 'cat-premium-resources',
    name: 'Premium Resources',
    slug: 'premium-resources',
    description:
      'Guides and recommendations covering independent type foundries, mockup suites, and commercial graphic packs.',
    leadNote: 'Department III · Curated Commercial Releases',
    subcategories: [
      { id: 'sub-graphic-packs', name: 'Graphic packs', slug: 'graphic-packs', description: 'Print-ready textures, Risograph grain sets, and collage kits.' },
      { id: 'sub-sticker-packs', name: 'Sticker packs', slug: 'sticker-packs', description: 'Illustrated die-cut sets for packaging and merchandise.' },
      { id: 'sub-vector-packs', name: 'Vector packs', slug: 'vector-packs', description: 'Modular emblem and botanical vector libraries.' },
      { id: 'sub-premium-fonts', name: 'Premium fonts', slug: 'premium-fonts', description: 'Independent retail serif, grotesque, and display families.' },
      { id: 'sub-mockup-collections', name: 'Mockup collections', slug: 'mockup-collections', description: 'Studio-photographed editorial books, stationery, and apparel.' },
      { id: 'sub-design-templates', name: 'Design templates', slug: 'design-templates', description: 'Production-grade InDesign, Figma, and pitch deck systems.' },
      { id: 'sub-illustration-packs', name: 'Illustration packs', slug: 'illustration-packs', description: 'Cohesive commissioned-style editorial illustration suites.' },
    ],
  },
  {
    id: 'cat-design-tools',
    name: 'Design Tools',
    slug: 'design-tools',
    description:
      'Guides and recommendations for vector editors, website builders, brand platforms, and modern creative software.',
    leadNote: 'Department IV · Software & Platforms',
    subcategories: [
      { id: 'sub-graphic-design-software', name: 'Graphic design software', slug: 'graphic-design-software', description: 'Guides to layout, vector, and raster software for everyday studio workflows.' },
      { id: 'sub-ai-design-tools', name: 'AI design tools', slug: 'ai-design-tools', description: 'Practical studio workflows for concepting, upscaling, and ideation.' },
      { id: 'sub-logo-design-tools', name: 'Logo design tools', slug: 'logo-design-tools', description: 'Grid-based mark builders and vector refinement utilities.' },
      { id: 'sub-website-builders', name: 'Website builders', slug: 'website-builders', description: 'Editorial portfolio and studio publishing platforms compared.' },
      { id: 'sub-creative-software', name: 'Creative software', slug: 'creative-software', description: 'Motion, typography, and digital painting applications.' },
      { id: 'sub-branding-tools', name: 'Branding tools', slug: 'branding-tools', description: 'Living styleguide portals, color systems, and asset managers.' },
    ],
  },
  {
    id: 'cat-creator-tools',
    name: 'Creator Tools',
    slug: 'creator-tools',
    description:
      'Guides and workspace recommendations covering pen displays, cameras, audio, and studio ergonomics.',
    leadNote: 'Department V · Studio Hardware & Gear',
    subcategories: [
      { id: 'sub-drawing-tablets', name: 'Drawing tablets', slug: 'drawing-tablets', description: 'Guides and comparisons for pen displays and screenless drawing tablets.' },
      { id: 'sub-digital-art-equipment', name: 'Digital art equipment', slug: 'digital-art-equipment', description: 'Color-accurate monitors, styluses, and studio stands.' },
      { id: 'sub-photography-tools', name: 'Photography tools', slug: 'photography-tools', description: 'Compact primes, flat-lay rigs, and soft natural modifiers.' },
      { id: 'sub-video-creation-tools', name: 'Video creation tools', slug: 'video-creation-tools', description: 'Clean lighting, lapel audio, and overhead desk mounts.' },
      { id: 'sub-creator-gadgets', name: 'Creator gadgets', slug: 'creator-gadgets', description: 'Programmable dials, macro pads, and portable SSD storage.' },
      { id: 'sub-productivity-tools', name: 'Productivity tools', slug: 'productivity-tools', description: 'Calm focus apps, time trackers, and client proofing tools.' },
    ],
  },
  {
    id: 'cat-tutorials-guides',
    name: 'Tutorials & Guides',
    slug: 'tutorials-guides',
    description:
      'Step-by-step craft essays, brand strategy playbooks, software walkthroughs, and sustainable freelance practices.',
    leadNote: 'Department VI · Craft & Practice',
    subcategories: [
      { id: 'sub-graphic-design-tutorials', name: 'Graphic design tutorials', slug: 'graphic-design-tutorials', description: 'Grids, kerning, print pre-press, and editorial hierarchy.' },
      { id: 'sub-branding-guides', name: 'Branding guides', slug: 'branding-guides', description: 'Discovery workshops, positioning frameworks, and identity delivery.' },
      { id: 'sub-software-tutorials', name: 'Software tutorials', slug: 'software-tutorials', description: 'Deep-dive techniques for vector precision and layout automation.' },
      { id: 'sub-creative-business-guides', name: 'Creative business guides', slug: 'creative-business-guides', description: 'Pricing retainers, licensing art, and studio operations.' },
      { id: 'sub-beginner-design-guides', name: 'Beginner design guides', slug: 'beginner-design-guides', description: 'Foundational typography, color harmony, and composition.' },
      { id: 'sub-freelancing-workflow-guides', name: 'Freelancing and creative workflow guides', slug: 'freelancing-workflow-guides', description: 'Client onboarding, scope protection, and calm project delivery.' },
    ],
  },
];

const LEGACY_CATEGORY_DESCRIPTIONS: Record<string, string> = {
  'Ink linework, organic lettering, and tactile studio illustration.':
    'Ink linework, organic lettering, and studio illustration.',
  'Structural dielines, tactile paper stocks, and shelf presence.':
    'Structural dielines, paper stocks, and shelf presence.',
  'Carefully vetted open-license fonts, studio mockups, clean SVG assets, and practical templates for everyday craft.':
    'Guides and recommendations for open-license fonts, studio mockups, SVG assets, and practical templates.',
  'Independent type foundries, bespoke mockup suites, and commercial graphic packs vetted for client production.':
    'Guides and recommendations covering independent type foundries, mockup suites, and commercial graphic packs.',
  'Illustrated die-cut collections for packaging and merchandise.':
    'Illustrated die-cut sets for packaging and merchandise.',
  'Honest, field-tested evaluations of vector editors, website builders, brand platforms, and modern creative software.':
    'Guides and recommendations for vector editors, website builders, brand platforms, and modern creative software.',
  'Layout, vector, and raster suites evaluated for studio speed.':
    'Guides to layout, vector, and raster software for everyday studio workflows.',
  'Tactile hardware reviews and workspace recommendations covering pen displays, cameras, audio, and studio ergonomics.':
    'Guides and workspace recommendations covering pen displays, cameras, audio, and studio ergonomics.',
  'Pen displays and screenless tablets tested for parallax and nib feel.':
    'Guides and comparisons for pen displays and screenless drawing tablets.',
};

export function normalizeCategoryDescription(description: string): string {
  const trimmed = (description || '').trim();
  return LEGACY_CATEGORY_DESCRIPTIONS[trimmed] || trimmed;
}

export function flattenTaxonomyToCategoryRecords(): CategoryRecord[] {
  const records: CategoryRecord[] = [];
  SECTION_4_TAXONOMY.forEach((main, mainIndex) => {
    records.push({
      id: main.id,
      name: main.name,
      slug: main.slug,
      description: main.description,
      parentId: null,
      parentSlug: null,
      sortOrder: mainIndex + 1,
      isFeatured: true,
    });
    main.subcategories.forEach((sub, subIndex) => {
      records.push({
        id: sub.id,
        name: sub.name,
        slug: sub.slug,
        description: sub.description,
        parentId: main.id,
        parentSlug: main.slug,
        sortOrder: subIndex + 1,
        isFeatured: false,
      });
    });
  });
  return records;
}

export function findTaxonomyCategory(slug: string): MainCategoryTaxonomy | undefined {
  return SECTION_4_TAXONOMY.find((cat) => cat.slug === slug);
}

export function findTaxonomySubcategory(categorySlug: string, subcategorySlug: string) {
  const main = findTaxonomyCategory(categorySlug);
  if (!main) return undefined;
  const sub = main.subcategories.find((s) => s.slug === subcategorySlug);
  if (!sub) return undefined;
  return { main, sub };
}
