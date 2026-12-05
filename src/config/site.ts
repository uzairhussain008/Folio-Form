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
  editorialEmail: '',
  location: 'Published Independently · Global Studio Edition',
  foundedYear: 2026,
  socialLinks: {
    instagram: '',
    pinterest: '',
    behance: '',
    rss: '/sitemap.xml',
  },
  plates: {
    heroStudio: {
      url: '/src/assets/images/editorial_studio_hero_1794931012686.webp',
      alt: 'AI-generated illustration of typography specimen sheets, a brass ruler, pen, mug, and bound book on a desk',
      caption: 'Plate 01 — AI-generated illustration of typography specimen sheets and layout tools.',
    },
    printSpecimens: {
      url: '/src/assets/images/editorial_print_specimens_1794931012737.webp',
      alt: 'AI-generated illustration of paper swatches, grid sketches in an open notebook, patterned prints, and an ink dish with brush',
      caption: 'Plate 02 — AI-generated illustration of paper swatches, grid sketches, and print studies.',
    },
    creatorDesk: {
      url: '/src/assets/images/editorial_creator_desk_1794931013324.webp',
      alt: 'AI-generated illustration of a drawing display on a wooden desk with a keyboard, mouse, notebook, and shelving',
      caption: 'Plate 03 — AI-generated illustration of a digital illustration desk and display workspace.',
    },
    aboutAtelier: {
      url: '/src/assets/images/editorial_about_atelier_1794931014687.webp',
      alt: 'Independent design archive library with birch bookshelves lined with linen-bound monographs and natural plaster walls',
      caption: 'Plate 04 — The reference archive: monograph preservation and typographic research.',
    },
  },
};
