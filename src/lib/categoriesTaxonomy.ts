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
      'Visual design ideas and editorial studies, starting with hand-drawn logo concepts and brand marks.',
    leadNote: 'Department I · Visual Studies & Craft',
    subcategories: [
      { id: 'sub-logo-design-ideas', name: 'Logo design ideas', slug: 'logo-design-ideas', description: 'Hand-drawn logo concepts, bespoke lettering, monograms, and illustrated brand marks.' },
      { id: 'sub-branding-inspiration', name: 'Branding inspiration', slug: 'branding-inspiration', description: 'Editorial directory for branding inspiration. Published entries will appear here once added.' },
      { id: 'sub-hand-drawn-design', name: 'Hand-drawn design', slug: 'hand-drawn-design', description: 'Editorial directory for hand-drawn design. Published entries will appear here once added.' },
      { id: 'sub-watercolor-illustrations', name: 'Watercolor illustrations', slug: 'watercolor-illustrations', description: 'Editorial directory for watercolor illustrations. Published entries will appear here once added.' },
      { id: 'sub-packaging-design', name: 'Packaging design', slug: 'packaging-design', description: 'Editorial directory for packaging design. Published entries will appear here once added.' },
      { id: 'sub-typography-inspiration', name: 'Typography inspiration', slug: 'typography-inspiration', description: 'Editorial directory for typography inspiration. Published entries will appear here once added.' },
      { id: 'sub-social-media-design', name: 'Social media design', slug: 'social-media-design', description: 'Editorial directory for social media design. Published entries will appear here once added.' },
      { id: 'sub-creative-design-trends', name: 'Creative design trends', slug: 'creative-design-trends', description: 'Editorial directory for creative design trends. Published entries will appear here once added.' },
    ],
  },
  {
    id: 'cat-free-resources',
    name: 'Free Resources',
    slug: 'free-resources',
    description:
      'Guides to open-license fonts and creative assets for personal and commercial design projects.',
    leadNote: 'Department II · Open Studio Library',
    subcategories: [
      { id: 'sub-free-fonts', name: 'Free fonts', slug: 'free-fonts', description: 'Curated guides to free, open-license fonts with pairing suggestions and licensing notes.' },
      { id: 'sub-free-mockups', name: 'Free mockups', slug: 'free-mockups', description: 'Editorial directory for free mockups. Published entries will appear here once added.' },
      { id: 'sub-free-vectors', name: 'Free vectors', slug: 'free-vectors', description: 'Editorial directory for free vectors. Published entries will appear here once added.' },
      { id: 'sub-svg-resources', name: 'SVG resources', slug: 'svg-resources', description: 'Editorial directory for SVG resources. Published entries will appear here once added.' },
      { id: 'sub-free-templates', name: 'Free templates', slug: 'free-templates', description: 'Editorial directory for free templates. Published entries will appear here once added.' },
      { id: 'sub-free-illustrations', name: 'Free illustrations', slug: 'free-illustrations', description: 'Editorial directory for free illustrations. Published entries will appear here once added.' },
      { id: 'sub-free-creative-tools', name: 'Free creative tools', slug: 'free-creative-tools', description: 'Editorial directory for free creative tools. Published entries will appear here once added.' },
    ],
  },
  {
    id: 'cat-premium-resources',
    name: 'Premium Resources',
    slug: 'premium-resources',
    description:
      'Editorial directory for commercial design resources. Published entries will appear here once added.',
    leadNote: 'Department III · Curated Commercial Releases',
    subcategories: [
      { id: 'sub-graphic-packs', name: 'Graphic packs', slug: 'graphic-packs', description: 'Editorial directory for graphic packs. Published entries will appear here once added.' },
      { id: 'sub-sticker-packs', name: 'Sticker packs', slug: 'sticker-packs', description: 'Editorial directory for sticker packs. Published entries will appear here once added.' },
      { id: 'sub-vector-packs', name: 'Vector packs', slug: 'vector-packs', description: 'Editorial directory for vector packs. Published entries will appear here once added.' },
      { id: 'sub-premium-fonts', name: 'Premium fonts', slug: 'premium-fonts', description: 'Editorial directory for premium fonts. Published entries will appear here once added.' },
      { id: 'sub-mockup-collections', name: 'Mockup collections', slug: 'mockup-collections', description: 'Editorial directory for mockup collections. Published entries will appear here once added.' },
      { id: 'sub-design-templates', name: 'Design templates', slug: 'design-templates', description: 'Editorial directory for design templates. Published entries will appear here once added.' },
      { id: 'sub-illustration-packs', name: 'Illustration packs', slug: 'illustration-packs', description: 'Editorial directory for illustration packs. Published entries will appear here once added.' },
    ],
  },
  {
    id: 'cat-design-tools',
    name: 'Design Tools',
    slug: 'design-tools',
    description:
      'Guides to free and accessible vector, raster, and layout design software for everyday creative projects.',
    leadNote: 'Department IV · Software & Platforms',
    subcategories: [
      { id: 'sub-graphic-design-software', name: 'Graphic design software', slug: 'graphic-design-software', description: 'Comparisons and practical guides to free vector, raster, and layout design software.' },
      { id: 'sub-ai-design-tools', name: 'AI design tools', slug: 'ai-design-tools', description: 'Editorial directory for AI design tools. Published entries will appear here once added.' },
      { id: 'sub-logo-design-tools', name: 'Logo design tools', slug: 'logo-design-tools', description: 'Editorial directory for logo design tools. Published entries will appear here once added.' },
      { id: 'sub-website-builders', name: 'Website builders', slug: 'website-builders', description: 'Editorial directory for website builders. Published entries will appear here once added.' },
      { id: 'sub-creative-software', name: 'Creative software', slug: 'creative-software', description: 'Editorial directory for creative software. Published entries will appear here once added.' },
      { id: 'sub-branding-tools', name: 'Branding tools', slug: 'branding-tools', description: 'Editorial directory for branding tools. Published entries will appear here once added.' },
    ],
  },
  {
    id: 'cat-creator-tools',
    name: 'Creator Tools',
    slug: 'creator-tools',
    description:
      'Editorial directory for creator workspace tools and equipment. Published entries will appear here once added.',
    leadNote: 'Department V · Studio Hardware & Gear',
    subcategories: [
      { id: 'sub-drawing-tablets', name: 'Drawing tablets', slug: 'drawing-tablets', description: 'Editorial directory for drawing tablets. Published entries will appear here once added.' },
      { id: 'sub-digital-art-equipment', name: 'Digital art equipment', slug: 'digital-art-equipment', description: 'Editorial directory for digital art equipment. Published entries will appear here once added.' },
      { id: 'sub-photography-tools', name: 'Photography tools', slug: 'photography-tools', description: 'Editorial directory for photography tools. Published entries will appear here once added.' },
      { id: 'sub-video-creation-tools', name: 'Video creation tools', slug: 'video-creation-tools', description: 'Editorial directory for video creation tools. Published entries will appear here once added.' },
      { id: 'sub-creator-gadgets', name: 'Creator gadgets', slug: 'creator-gadgets', description: 'Editorial directory for creator gadgets. Published entries will appear here once added.' },
      { id: 'sub-productivity-tools', name: 'Productivity tools', slug: 'productivity-tools', description: 'Editorial directory for productivity tools. Published entries will appear here once added.' },
    ],
  },
  {
    id: 'cat-tutorials-guides',
    name: 'Tutorials & Guides',
    slug: 'tutorials-guides',
    description:
      'Practical guides on pairing fonts, typography contrast, and building a designer portfolio website.',
    leadNote: 'Department VI · Craft & Practice',
    subcategories: [
      { id: 'sub-graphic-design-tutorials', name: 'Graphic design tutorials', slug: 'graphic-design-tutorials', description: 'Practical guides to pairing fonts, visual contrast, and readable typographic hierarchy.' },
      { id: 'sub-branding-guides', name: 'Branding guides', slug: 'branding-guides', description: 'Editorial directory for branding guides. Published entries will appear here once added.' },
      { id: 'sub-software-tutorials', name: 'Software tutorials', slug: 'software-tutorials', description: 'Editorial directory for software tutorials. Published entries will appear here once added.' },
      { id: 'sub-creative-business-guides', name: 'Creative business guides', slug: 'creative-business-guides', description: 'Practical guides for presenting work, writing case studies, and building a designer portfolio.' },
      { id: 'sub-beginner-design-guides', name: 'Beginner design guides', slug: 'beginner-design-guides', description: 'Editorial directory for beginner design guides. Published entries will appear here once added.' },
      { id: 'sub-freelancing-workflow-guides', name: 'Freelancing and creative workflow guides', slug: 'freelancing-workflow-guides', description: 'Editorial directory for freelancing and workflow guides. Published entries will appear here once added.' },
    ],
  },
];

const LEGACY_CATEGORY_DESCRIPTIONS: Record<string, string> = {
  // Inspiration
  'Curated visual studies in identity systems, hand-crafted illustration, packaging, and expressive typography.':
    'Visual design ideas and editorial studies, starting with hand-drawn logo concepts and brand marks.',
  'Distinctive wordmarks, monograms, and symbol studies.':
    'Hand-drawn logo concepts, bespoke lettering, monograms, and illustrated brand marks.',
  'Cohesive visual identities, art direction, and brand worlds.':
    'Editorial directory for branding inspiration. Published entries will appear here once added.',
  'Ink linework, organic lettering, and studio illustration.':
    'Editorial directory for hand-drawn design. Published entries will appear here once added.',
  'Ink linework, organic lettering, and tactile studio illustration.':
    'Editorial directory for hand-drawn design. Published entries will appear here once added.',
  'Pigment studies, botanical plates, and editorial washes.':
    'Editorial directory for watercolor illustrations. Published entries will appear here once added.',
  'Structural dielines, paper stocks, and shelf presence.':
    'Editorial directory for packaging design. Published entries will appear here once added.',
  'Structural dielines, tactile paper stocks, and shelf presence.':
    'Editorial directory for packaging design. Published entries will appear here once added.',
  'Editorial grid compositions, serif specimens, and kinetic type.':
    'Editorial directory for typography inspiration. Published entries will appear here once added.',
  'Carousel systems, editorial stories, and cohesive grid templates.':
    'Editorial directory for social media design. Published entries will appear here once added.',
  'Thoughtful analysis of enduring shifts in visual culture.':
    'Editorial directory for creative design trends. Published entries will appear here once added.',
  // Free Resources
  'Guides and recommendations for open-license fonts, studio mockups, SVG assets, and practical templates.':
    'Guides to open-license fonts and creative assets for personal and commercial design projects.',
  'Carefully vetted open-license fonts, studio mockups, clean SVG assets, and practical templates for everyday craft.':
    'Guides to open-license fonts and creative assets for personal and commercial design projects.',
  'High-craft open-source typefaces and foundry freebies.':
    'Curated guides to free, open-license fonts with pairing suggestions and licensing notes.',
  'Natural-light print, packaging, and device presentation files.':
    'Editorial directory for free mockups. Published entries will appear here once added.',
  'Scalable geometric marks, ornaments, and editorial badges.':
    'Editorial directory for free vectors. Published entries will appear here once added.',
  'Clean, lightweight icons, dividers, and crisp vector paths.':
    'Editorial directory for SVG resources. Published entries will appear here once added.',
  'Client decks, brand guideline starters, and editorial grids.':
    'Editorial directory for free templates. Published entries will appear here once added.',
  'Hand-crafted editorial spot illustrations and texture sets.':
    'Editorial directory for free illustrations. Published entries will appear here once added.',
  'Browser utilities for color contrast, type pairing, and grids.':
    'Editorial directory for free creative tools. Published entries will appear here once added.',
  // Premium Resources
  'Guides and recommendations covering independent type foundries, mockup suites, and commercial graphic packs.':
    'Editorial directory for commercial design resources. Published entries will appear here once added.',
  'Independent type foundries, bespoke mockup suites, and commercial graphic packs vetted for client production.':
    'Editorial directory for commercial design resources. Published entries will appear here once added.',
  'Print-ready textures, Risograph grain sets, and collage kits.':
    'Editorial directory for graphic packs. Published entries will appear here once added.',
  'Illustrated die-cut sets for packaging and merchandise.':
    'Editorial directory for sticker packs. Published entries will appear here once added.',
  'Illustrated die-cut collections for packaging and merchandise.':
    'Editorial directory for sticker packs. Published entries will appear here once added.',
  'Comprehensive modular emblem and botanical vector libraries.':
    'Editorial directory for vector packs. Published entries will appear here once added.',
  'Modular emblem and botanical vector libraries.':
    'Editorial directory for vector packs. Published entries will appear here once added.',
  'Independent retail serif, grotesque, and display families.':
    'Editorial directory for premium fonts. Published entries will appear here once added.',
  'Studio-photographed editorial books, stationery, and apparel.':
    'Editorial directory for mockup collections. Published entries will appear here once added.',
  'Production-grade InDesign, Figma, and pitch deck systems.':
    'Editorial directory for design templates. Published entries will appear here once added.',
  'Cohesive commissioned-style editorial illustration suites.':
    'Editorial directory for illustration packs. Published entries will appear here once added.',
  // Design Tools
  'Guides and recommendations for vector editors, website builders, brand platforms, and modern creative software.':
    'Guides to free and accessible vector, raster, and layout design software for everyday creative projects.',
  'Honest, field-tested evaluations of vector editors, website builders, brand platforms, and modern creative software.':
    'Guides to free and accessible vector, raster, and layout design software for everyday creative projects.',
  'Guides to layout, vector, and raster software for everyday studio workflows.':
    'Comparisons and practical guides to free vector, raster, and layout design software.',
  'Layout, vector, and raster suites evaluated for studio speed.':
    'Comparisons and practical guides to free vector, raster, and layout design software.',
  'Practical studio workflows for concepting, upscaling, and ideation.':
    'Editorial directory for AI design tools. Published entries will appear here once added.',
  'Grid-based mark builders and vector refinement utilities.':
    'Editorial directory for logo design tools. Published entries will appear here once added.',
  'Editorial portfolio and studio publishing platforms compared.':
    'Editorial directory for website builders. Published entries will appear here once added.',
  'Motion, typography, and digital painting applications.':
    'Editorial directory for creative software. Published entries will appear here once added.',
  'Living styleguide portals, color systems, and asset managers.':
    'Editorial directory for branding tools. Published entries will appear here once added.',
  // Creator Tools
  'Guides and workspace recommendations covering pen displays, cameras, audio, and studio ergonomics.':
    'Editorial directory for creator workspace tools and equipment. Published entries will appear here once added.',
  'Tactile hardware reviews and workspace recommendations covering pen displays, cameras, audio, and studio ergonomics.':
    'Editorial directory for creator workspace tools and equipment. Published entries will appear here once added.',
  'Guides and comparisons for pen displays and screenless drawing tablets.':
    'Editorial directory for drawing tablets. Published entries will appear here once added.',
  'Pen displays and screenless tablets tested for parallax and nib feel.':
    'Editorial directory for drawing tablets. Published entries will appear here once added.',
  'Color-accurate monitors, styluses, and studio stands.':
    'Editorial directory for digital art equipment. Published entries will appear here once added.',
  'Compact primes, flat-lay rigs, and soft natural modifiers.':
    'Editorial directory for photography tools. Published entries will appear here once added.',
  'Clean lighting, lapel audio, and overhead desk mounts.':
    'Editorial directory for video creation tools. Published entries will appear here once added.',
  'Programmable dials, macro pads, and portable SSD storage.':
    'Editorial directory for creator gadgets. Published entries will appear here once added.',
  'Calm focus apps, time trackers, and client proofing tools.':
    'Editorial directory for productivity tools. Published entries will appear here once added.',
  // Tutorials & Guides
  'Step-by-step craft essays, brand strategy playbooks, software walkthroughs, and sustainable freelance practices.':
    'Practical guides on pairing fonts, typography contrast, and building a designer portfolio website.',
  'Grids, kerning, print pre-press, and editorial hierarchy.':
    'Practical guides to pairing fonts, visual contrast, and readable typographic hierarchy.',
  'Discovery workshops, positioning frameworks, and identity delivery.':
    'Editorial directory for branding guides. Published entries will appear here once added.',
  'Deep-dive techniques for vector precision and layout automation.':
    'Editorial directory for software tutorials. Published entries will appear here once added.',
  'Pricing retainers, licensing art, and studio operations.':
    'Practical guides for presenting work, writing case studies, and building a designer portfolio.',
  'Foundational typography, color harmony, and composition.':
    'Editorial directory for beginner design guides. Published entries will appear here once added.',
  'Client onboarding, scope protection, and calm project delivery.':
    'Editorial directory for freelancing and workflow guides. Published entries will appear here once added.',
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
