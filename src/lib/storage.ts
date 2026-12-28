import {
  encodeBiomes,
  encodeElevation,
  generateBlankMap,
} from './mapEngine';
import type {
  SheetPage,
  WikiDisplayCategory,
  WorkspaceState,
  WorldProject,
} from '../types';
import { uid } from './labels';

const STORAGE_KEY = 'forgetales_workspace_v2';

export const SPINE_COLORS = [
  '#7B1E2B', // Burgundy leather (default screenshot)
  '#8B3D27', // Terracotta
  '#2E473B', // Deep Forest
  '#2B3A55', // Midnight Navy
  '#5A3E2B', // Espresso Bark
  '#5C3D52', // Plum
];

export const WIKI_DISPLAY_CATEGORIES: {
  id: WikiDisplayCategory;
  label: string;
  baseCategory: 'character' | 'place' | 'event' | 'faction' | 'lore';
  placeholder: string;
}[] = [
  { id: 'history', label: 'Sejarah', baseCategory: 'event', placeholder: 'Peristiwa sejarah...' },
  { id: 'factions', label: 'Faksi', baseCategory: 'faction', placeholder: 'Nama faksi...' },
  { id: 'lore', label: 'Lore', baseCategory: 'lore', placeholder: 'Judul lore...' },
  { id: 'culture', label: 'Budaya', baseCategory: 'lore', placeholder: 'Elemen budaya...' },
  { id: 'items', label: 'Benda', baseCategory: 'lore', placeholder: 'Nama benda / artefak...' },
  { id: 'ecology', label: 'Ekologi', baseCategory: 'lore', placeholder: 'Spesies / ekosistem...' },
  { id: 'locations', label: 'Lokasi', baseCategory: 'place', placeholder: 'Nama lokasi...' },
  { id: 'families', label: 'Keluarga', baseCategory: 'faction', placeholder: 'Nama keluarga / wangsa...' },
];

export function createDefaultCharacterPages(): SheetPage[] {
  return [
    {
      id: uid('pg'),
      name: 'Halaman 1',
      sections: [
        {
          id: uid('sec'),
          title: 'Demografi',
          kind: 'fields',
          fields: [
            { id: uid('f'), label: 'Usia', value: '', kind: 'text' },
            { id: uid('f'), label: 'Gender', value: '', kind: 'text' },
          ],
        },
        {
          id: uid('sec'),
          title: 'Latar Belakang',
          kind: 'prose',
          fields: [],
          prose: '',
        },
        {
          id: uid('sec'),
          title: 'MBTI & Sifat',
          kind: 'fields',
          fields: [
            { id: uid('f'), label: 'MBTI', value: '', kind: 'text' },
            { id: uid('f'), label: 'Sifat', value: '', kind: 'tags', tags: [] },
          ],
        },
        {
          id: uid('sec'),
          title: 'Detail Kepribadian',
          kind: 'fields',
          fields: [
            { id: uid('f'), label: 'Arketipe', value: '', kind: 'text' },
            { id: uid('f'), label: 'Konflik', value: '', kind: 'text' },
            { id: uid('f'), label: 'Tujuan', value: '', kind: 'text' },
            { id: uid('f'), label: 'Trauma', value: '', kind: 'text' },
            { id: uid('f'), label: 'Obsesi', value: '', kind: 'text' },
            { id: uid('f'), label: 'Kekuatan', value: '', kind: 'tags', tags: [] },
            { id: uid('f'), label: 'Kelemahan', value: '', kind: 'tags', tags: [] },
          ],
        },
        {
          id: uid('sec'),
          title: 'Penampilan Fisik',
          kind: 'fields',
          fields: [
            { id: uid('f'), label: 'Tinggi', value: '', kind: 'text' },
            { id: uid('f'), label: 'Berat', value: '', kind: 'text' },
            { id: uid('f'), label: 'Postur', value: '', kind: 'text' },
            { id: uid('f'), label: 'Warna Mata', value: '', kind: 'text' },
            { id: uid('f'), label: 'Warna Rambut', value: '', kind: 'text' },
            { id: uid('f'), label: 'Pakaian', value: '', kind: 'text' },
            { id: uid('f'), label: 'Ekspresi', value: '', kind: 'text' },
            { id: uid('f'), label: 'Gestur', value: '', kind: 'text' },
            { id: uid('f'), label: 'Kebiasaan', value: '', kind: 'text' },
            { id: uid('f'), label: 'Suara', value: '', kind: 'text' },
            { id: uid('f'), label: 'Aroma', value: '', kind: 'text' },
            { id: uid('f'), label: 'Estetika', value: '', kind: 'text' },
          ],
        },
        {
          id: uid('sec'),
          title: 'Hubungan',
          kind: 'relationships',
          fields: [],
        },
      ],
    },
  ];
}

export function createBlankSheetPages(): SheetPage[] {
  return [
    {
      id: uid('pg'),
      name: 'Halaman 1',
      sections: [
        {
          id: uid('sec'),
          title: 'Catatan',
          kind: 'prose',
          fields: [],
          prose: '',
        },
      ],
    },
  ];
}

export function createDefaultWikiPages(category: WikiDisplayCategory): SheetPage[] {
  const fieldSets: Record<WikiDisplayCategory, { title: string; fields: string[] }[]> = {
    history: [
      { title: 'Rincian Era', fields: ['Tanggal / Era', 'Lokasi', 'Pihak Terlibat', 'Dampak'] },
    ],
    factions: [
      { title: 'Struktur', fields: ['Pemimpin', 'Markas', 'Ideologi', 'Sekutu', 'Rival'] },
    ],
    lore: [
      { title: 'Detail Lore', fields: ['Asal-usul', 'Keterkaitan', 'Status'] },
    ],
    culture: [
      { title: 'Tradisi', fields: ['Wilayah', 'Bahasa', 'Adat / Ritual', 'Nilai Utama'] },
    ],
    items: [
      { title: 'Spesifikasi', fields: ['Jenis', 'Bahan', 'Pemilik', 'Fungsi / Efek'] },
    ],
    ecology: [
      { title: 'Habitat', fields: ['Habitat', 'Sifat', 'Makanan', 'Kelangkaan'] },
    ],
    locations: [
      { title: 'Geografi', fields: ['Wilayah', 'Iklim', 'Populasi', 'Penguasa', 'Komoditas'] },
    ],
    families: [
      { title: 'Garis Keturunan', fields: ['Pendiri', 'Semboyan', 'Kedudukan', 'Wilayah'] },
    ],
  };

  const blocks = fieldSets[category] || fieldSets.lore;
  return [
    {
      id: uid('pg'),
      name: 'Halaman 1',
      sections: [
        ...blocks.map((b) => ({
          id: uid('sec'),
          title: b.title,
          kind: 'fields' as const,
          fields: b.fields.map((label) => ({
            id: uid('f'),
            label,
            value: '',
            kind: 'text' as const,
          })),
        })),
        {
          id: uid('sec'),
          title: 'Uraian',
          kind: 'prose',
          fields: [],
          prose: '',
        },
      ],
    },
  ];
}

export function createBlankProject(
  title = 'Saga Tanpa Judul · Vol. I',
  genre = 'Fantasi',
  author = ''
): WorldProject {
  const seed = Math.floor(Math.random() * 900000) + 100000;
  const blankMap = generateBlankMap();
  const now = new Date().toISOString();

  return {
    id: uid('proj'),
    title: title.trim() || 'Saga Tanpa Judul · Vol. I',
    subtitle: '',
    author: author.trim(),
    genre: genre.trim() || 'Fantasi',
    spineColor: SPINE_COLORS[Math.floor(Math.random() * SPINE_COLORS.length)],
    writingMode: 'novel',
    updatedAt: now,
    wiki: [],
    edges: [],
    gallery: [],
    moodboardItems: [],
    moodboardStrokes: [],
    worldBoardIds: [],
    worldBoardMode: 'classic',
    todos: [],
    quickNotes: [],
    customTemplates: [],
    targetWords: 0,
    dailyGoalWords: 0,
    writingLog: {},
    chapters: [],
    atlas: {
      width: blankMap.width,
      height: blankMap.height,
      elevationB64: encodeElevation(blankMap.elevation),
      biomeB64: encodeBiomes(blankMap.biomes),
      style: 'parchment',
      worldWidthKm: 1000,
      mapTitle: title.trim() || 'Peta Dunia',
      mapSubtitle: '',
      seed,
      pins: [],
      isBlank: true,
    },
  };
}

export function clearProjectContent(p: WorldProject): WorldProject {
  const blankMap = generateBlankMap();
  const now = new Date().toISOString();
  return {
    ...p,
    subtitle: '',
    wiki: [],
    edges: [],
    gallery: [],
    moodboardItems: [],
    moodboardStrokes: [],
    worldBoardIds: [],
    todos: [],
    quickNotes: [],
    customTemplates: [],
    targetWords: 0,
    dailyGoalWords: 0,
    writingLog: {},
    chapters: [],
    atlas: {
      ...p.atlas,
      elevationB64: encodeElevation(blankMap.elevation),
      biomeB64: encodeBiomes(blankMap.biomes),
      pins: [],
      isBlank: true,
    },
    updatedAt: now,
  };
}

export function createEmptyWorkspace(theme: 'light' | 'dark' = 'light'): WorkspaceState {
  const starter = createBlankProject('Saga Tanpa Judul · Vol. I', 'Fantasi', '');
  starter.spineColor = SPINE_COLORS[0];
  return {
    projects: [starter],
    activeProjectId: starter.id,
    theme,
  };
}

export function loadWorkspace(): WorkspaceState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WorkspaceState;
      if (parsed && Array.isArray(parsed.projects) && parsed.projects.length > 0) {
        return {
          projects: parsed.projects.map((p) => ({
            ...p,
            gallery: Array.isArray(p.gallery) ? p.gallery : [],
            moodboardItems: Array.isArray(p.moodboardItems) ? p.moodboardItems : [],
            moodboardStrokes: Array.isArray(p.moodboardStrokes) ? p.moodboardStrokes : [],
            worldBoardIds: Array.isArray(p.worldBoardIds) ? p.worldBoardIds : [],
            worldBoardMode: p.worldBoardMode === 'photo' ? 'photo' : 'classic',
            todos: Array.isArray(p.todos) ? p.todos : [],
            quickNotes: Array.isArray(p.quickNotes) ? p.quickNotes : [],
            customTemplates: Array.isArray(p.customTemplates) ? p.customTemplates : [],
            writingLog: p.writingLog && typeof p.writingLog === 'object' ? p.writingLog : {},
            targetWords: typeof p.targetWords === 'number' ? p.targetWords : 0,
            dailyGoalWords: typeof p.dailyGoalWords === 'number' ? p.dailyGoalWords : 0,
            spineColor: p.spineColor || SPINE_COLORS[0],
          })),
          activeProjectId: parsed.activeProjectId || parsed.projects[0].id,
          theme: parsed.theme === 'dark' ? 'dark' : 'light',
        };
      }
    }
  } catch {
    // Fallback to clean empty workspace
  }

  return createEmptyWorkspace('light');
}

export function saveWorkspace(state: WorkspaceState): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function purgeAllLocalStorage() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem('forgetales_workspace_v1');
    localStorage.removeItem('forgetales_tour_done_v2');
  } catch {
    // Ignore storage errors
  }
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function exportProjectMarkdown(project: WorldProject): string {
  const lines: string[] = [];
  lines.push(`# ${project.title}`);
  if (project.subtitle) lines.push(`*${project.subtitle}*`);
  lines.push('');
  const metaParts = [
    project.author ? `Penulis: ${project.author}` : null,
    project.genre ? `Genre: ${project.genre}` : null,
  ].filter(Boolean);
  if (metaParts.length > 0) {
    lines.push(metaParts.join('  ·  '));
    lines.push('');
  }
  lines.push('---');
  lines.push('');

  for (const ch of project.chapters) {
    lines.push(`## ${ch.title}`);
    lines.push('');
    lines.push(ch.content);
    lines.push('');
    lines.push('---');
    lines.push('');
  }

  return lines.join('\n');
}
