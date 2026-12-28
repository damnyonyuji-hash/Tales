import type {
  ChapterStatus,
  EdgeRelation,
  MapPin,
  MapStyle,
  TravelMode,
  WikiCategory,
  WritingMode,
} from '../types';

export const WIKI_CATEGORIES: Record<
  WikiCategory,
  { label: string; plural: string; dotColor: string; textClass: string }
> = {
  character: {
    label: 'Karakter',
    plural: 'Karakter',
    dotColor: '#8B3D27',
    textClass: 'text-[#8B3D27] dark:text-[#DF977F]',
  },
  place: {
    label: 'Tempat',
    plural: 'Tempat',
    dotColor: '#365D73',
    textClass: 'text-[#365D73] dark:text-[#86B6D1]',
  },
  event: {
    label: 'Peristiwa',
    plural: 'Peristiwa',
    dotColor: '#A65F21',
    textClass: 'text-[#A65F21] dark:text-[#E5B076]',
  },
  faction: {
    label: 'Faksi',
    plural: 'Faksi',
    dotColor: '#6D435E',
    textClass: 'text-[#6D435E] dark:text-[#CFA0BE]',
  },
  lore: {
    label: 'Konsep & Artefak',
    plural: 'Konsep & Artefak',
    dotColor: '#5F544B',
    textClass: 'text-[#5F544B] dark:text-[#B5A89D]',
  },
};

export const EDGE_RELATIONS: Record<
  EdgeRelation,
  { label: string; color: string; dashed?: boolean }
> = {
  causes: { label: 'Menyebabkan', color: '#8B3D27' },
  occurs_at: { label: 'Terjadi di', color: '#365D73', dashed: true },
  involves: { label: 'Melibatkan', color: '#6E5A38' },
  conflict: { label: 'Berlawanan dengan', color: '#B43A3A', dashed: true },
  follows: { label: 'Berlanjut ke', color: '#6E6259' },
};

export const WRITING_MODES: Record<
  WritingMode,
  { label: string; description: string; fontClass: string }
> = {
  novel: {
    label: 'Novel',
    description: 'Prosa panjang berbab dengan tipografi buku cetak.',
    fontClass: 'font-display',
  },
  campaign: {
    label: 'Kampanye',
    description: 'Catatan sesi, misi, dan lokasi untuk permainan meja.',
    fontClass: 'font-sans',
  },
  script: {
    label: 'Skenario',
    description: 'Format adegan, dialog, dan petunjuk visual.',
    fontClass: 'font-mono',
  },
};

export const CHAPTER_STATUS_LABELS: Record<ChapterStatus, string> = {
  draft: 'Draf',
  revision: 'Revisi',
  done: 'Selesai',
};

export const MAP_STYLES: Record<
  MapStyle,
  { label: string; summary: string; bgHex: string; inkHex: string }
> = {
  parchment: {
    label: 'Kertas Antik',
    summary: 'Pelat kartografi klasik hangat dengan garis kontur tinta.',
    bgHex: '#EAE0CC',
    inkHex: '#352A1D',
  },
  topographic: {
    label: 'Topografi',
    summary: 'Batimetri laut biru, gradasi ketinggian, dan kisi lintang.',
    bgHex: '#D7E7F0',
    inkHex: '#183242',
  },
  engraving: {
    label: 'Tinta Cetak',
    summary: 'Monokrom kontras tinggi siap cetak untuk halaman novel.',
    bgHex: '#F9F8F5',
    inkHex: '#18181B',
  },
  celestial: {
    label: 'Malam & Bintang',
    summary: 'Laut nila gelap dengan garis kontur keemasan.',
    bgHex: '#121926',
    inkHex: '#E5CFA0',
  },
};

export const TRAVEL_MODES: Record<
  TravelMode,
  { label: string; kmPerDay: number; note: string }
> = {
  walk: {
    label: 'Jalan Kaki',
    kmPerDay: 28,
    note: 'Rombongan standar · 28 km/hari di dataran terbuka',
  },
  horse: {
    label: 'Berkuda',
    kmPerDay: 56,
    note: 'Kuda pos atau tunggangan · 56 km/hari di jalur datar',
  },
  carriage: {
    label: 'Kereta',
    kmPerDay: 40,
    note: 'Kereta barang/penumpang · lebih cepat di jalan raya',
  },
  ship: {
    label: 'Kapal Layar',
    kmPerDay: 115,
    note: 'Perjalanan laut penuh · 115 km/hari dengan angin sedang',
  },
};

export const PIN_KIND_LABELS: Record<MapPin['kind'], string> = {
  capital: 'Ibu Kota',
  port: 'Pelabuhan',
  fortress: 'Benteng',
  ruin: 'Reruntuhan',
  village: 'Permukiman',
  landmark: 'Penanda Alam',
};

export const CATEGORY_ATTRIBUTE_TEMPLATES: Record<WikiCategory, string[]> = {
  character: ['Peran', 'Faksi', 'Asal', 'Ciri Khas', 'Tujuan Utama'],
  place: ['Wilayah', 'Iklim', 'Populasi', 'Penguasa', 'Komoditas'],
  event: ['Era / Tanggal', 'Lokasi', 'Pihak Terlibat', 'Dampak'],
  faction: ['Pemimpin', 'Markas', 'Ideologi', 'Sekutu'],
  lore: ['Jenis', 'Asal-usul', 'Kekuatan / Fungsi', 'Status'],
};

export function countWords(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

export function extractWikilinks(text: string): string[] {
  const regex = /\[\[([^\]]+)\]\]/g;
  const results: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const label = match[1].split('|')[0].trim();
    if (label && !results.includes(label)) results.push(label);
  }
  return results;
}

export function formatReadingMinutes(words: number): string {
  const mins = Math.max(1, Math.round(words / 220));
  return `${mins} mnt baca`;
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36).slice(-4)}`;
}
