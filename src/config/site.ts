export interface EditorialImageAsset {
  url: string;
  alt: string;
  caption: string;
}

export interface SiteConfig {
  brandName: string;
  tagline: string;
  description: string;
  accentColor: string;
  editorialEmail: string;
  location: string;
  foundedYear: number;
  socialLinks: {
    instagram: string;
    pinterest: string;
    behance: string;
    rss: string;
  };
  plates: {
    heroStudio: EditorialImageAsset;
    printSpecimens: EditorialImageAsset;
    creatorDesk: EditorialImageAsset;
    aboutAtelier: EditorialImageAsset;
  };
}

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  brandName: 'Folio & Form',
  tagline: 'An Independent Journal of Visual Craft, Tools & Studio Practice',
  description:
    'An independent creative design and resource editorial publication for graphic designers, freelancers, brand builders, and digital artists.',
  accentColor: '#1B3B6F',
  editorialEmail: 'editorial@folioandform.press',
  location: 'Published Independently · Global Studio Edition',
  foundedYear: 2026,
  socialLinks: {
    instagram: 'https://instagram.com',
    pinterest: 'https://pinterest.com',
    behance: 'https://behance.net',
    rss: '/sitemap.xml',
  },
  plates: {
    heroStudio: {
      url: '/src/assets/images/editorial_studio_hero_1794931012686.jpg',
      alt: 'Graphic designer studio desk with cotton paper typography specimen sheets, brass ruler, and linen-bound monograph in morning window light',
      caption: 'Plate 01 — Typography specimens & archival layout study in natural morning light.',
    },
    printSpecimens: {
      url: '/src/assets/images/editorial_print_specimens_1794931012737.jpg',
      alt: 'Overhead flat-lay of Risograph print samples, Japanese paper swatches, geometric grid sketches, and ceramic ink dish on limestone',
      caption: 'Plate 02 — Tactile Risograph proofs, paper weights, and Swiss grid proportions.',
    },
    creatorDesk: {
      url: '/src/assets/images/editorial_creator_desk_1794931013324.jpg',
      alt: 'Minimalist digital artist desk featuring a matte pen display tablet on an aluminum stand beside an oak window workspace',
      caption: 'Plate 03 — Modern studio hardware calibrated for illustration and brand systems.',
    },
    aboutAtelier: {
      url: '/src/assets/images/editorial_about_atelier_1794931014687.jpg',
      alt: 'Independent design archive library with birch bookshelves lined with linen-bound monographs and natural plaster walls',
      caption: 'Plate 04 — The reference archive: monograph preservation and typographic research.',
    },
  },
};
