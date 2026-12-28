export type AppView =
  | 'bookshelf'
  | 'overview'
  | 'characters'
  | 'gallery'
  | 'plot'
  | 'wiki'
  | 'atelier'
  | 'atlas';

export type WikiCategory = 'character' | 'place' | 'event' | 'faction' | 'lore';

export type WikiDisplayCategory =
  | 'history'
  | 'factions'
  | 'lore'
  | 'culture'
  | 'items'
  | 'ecology'
  | 'locations'
  | 'families';

export type WritingMode = 'novel' | 'campaign' | 'script';

export type ChapterStatus = 'draft' | 'revision' | 'done';

export type MapStyle = 'parchment' | 'topographic' | 'engraving' | 'celestial';

export type TravelMode = 'walk' | 'horse' | 'carriage' | 'ship';

export type EdgeRelation =
  | 'causes'
  | 'occurs_at'
  | 'involves'
  | 'conflict'
  | 'follows';

export interface SheetField {
  id: string;
  label: string;
  value: string;
  kind: 'text' | 'tags';
  tags?: string[];
}

export interface SheetSection {
  id: string;
  title: string;
  kind: 'fields' | 'prose' | 'relationships';
  fields: SheetField[];
  prose?: string;
}

export interface SheetPage {
  id: string;
  name: string;
  sections: SheetSection[];
}

export interface EntryRelationship {
  id: string;
  targetId: string;
  label: string;
}

export interface CustomTemplate {
  id: string;
  name: string;
  target: 'character' | 'wiki';
  pages: SheetPage[];
  createdAt: string;
}

export interface WikiEntry {
  id: string;
  title: string;
  category: WikiCategory;
  /** Fine-grained Wiki dropdown category (Sejarah, Faksi, Lore, Budaya, etc.) */
  wikiCategory?: WikiDisplayCategory;
  refinement?: string;
  group?: string;
  role?: string;
  tags?: string[];
  aliases?: string[];
  subtitle: string;
  summary: string;
  body: string;
  imageUrl?: string;
  /** Legacy structured attributes tailored to entry type */
  attributes: Record<string, string>;
  /** Full multi-page customizable sheet */
  sheetPages?: SheetPage[];
  /** Character/entry relationships shown on Connections canvas */
  relationships?: EntryRelationship[];
  /** Linked characters & wiki/location IDs for Plot Event cards */
  linkedCharacterIds?: string[];
  linkedWikiIds?: string[];
  /** Linked Atelier chapter ID for Plot Event cards */
  linkedChapterId?: string;
  /** Optional timeline placement for events */
  act?: 1 | 2 | 3;
  timelineOrder?: number;
  dateLabel?: string;
  /** Node position in the Plot / Connections Graph view */
  graphX: number;
  graphY: number;
  connX?: number;
  connY?: number;
  updatedAt: string;
}

export interface PlotEdge {
  id: string;
  fromId: string;
  toId: string;
  relation: EdgeRelation;
  label?: string;
}

export interface GalleryItem {
  id: string;
  title: string;
  caption: string;
  imageUrl: string;
  tag: string;
  linkedWikiId?: string;
  createdAt: string;
}

export type MoodboardItemKind =
  | 'text'
  | 'note'
  | 'quote'
  | 'image'
  | 'wiki'
  | 'character'
  | 'arrow'
  | 'card'
  | 'table';

export interface MoodboardItem {
  id: string;
  kind: MoodboardItemKind;
  x: number;
  y: number;
  w: number;
  h?: number;
  text: string;
  subtext?: string;
  imageUrl?: string;
  linkedId?: string;
  color?: string;
  angle?: number;
  rows?: string[][];
}

export interface MoodboardStroke {
  id: string;
  color: string;
  width: number;
  points: { x: number; y: number }[];
}

export interface TodoItem {
  id: string;
  text: string;
  done: boolean;
}

export interface QuickNote {
  id: string;
  text: string;
  createdAt: string;
}

export interface ChapterRevision {
  id: string;
  label: string;
  content: string;
  wordCount: number;
  savedAt: string;
}

export interface Chapter {
  id: string;
  title: string;
  act: 1 | 2 | 3;
  status: ChapterStatus;
  content: string;
  notes: string;
  /** IDs of Wiki entries highlighted/linked as scene focus */
  linkedEntryIds: string[];
  /** Saved local draft snapshots */
  revisions?: ChapterRevision[];
  updatedAt: string;
}

export interface MapPin {
  id: string;
  wikiId: string;
  label: string;
  /** Normalized coordinates [0..1] */
  x: number;
  y: number;
  kind: 'capital' | 'port' | 'fortress' | 'ruin' | 'village' | 'landmark';
}

export interface JourneyPoint {
  x: number;
  y: number;
  label?: string;
  pinId?: string;
}

export interface AtlasData {
  width: number;
  height: number;
  /** Base64-encoded quantized elevation values (0..255 mapped to 0..1) */
  elevationB64: string;
  /** Base64-encoded biome codes (0=none,1=forest,2=desert,3=snow,4=farm,5=river,6=road) */
  biomeB64: string;
  style: MapStyle;
  /** Total horizontal world span in kilometers */
  worldWidthKm: number;
  mapTitle: string;
  mapSubtitle: string;
  pins: MapPin[];
  seed: number;
  /** True when starting completely blank (shows clean canvas ready to paint) */
  isBlank?: boolean;
}

export interface WorldProject {
  id: string;
  title: string;
  subtitle: string;
  author: string;
  genre: string;
  spineColor?: string;
  writingMode: WritingMode;
  coverUrl?: string;
  wiki: WikiEntry[];
  edges: PlotEdge[];
  gallery?: GalleryItem[];
  moodboardItems?: MoodboardItem[];
  moodboardStrokes?: MoodboardStroke[];
  worldBoardIds?: string[];
  worldBoardMode?: 'photo' | 'classic';
  todos?: TodoItem[];
  quickNotes?: QuickNote[];
  customTemplates?: CustomTemplate[];
  targetWords?: number;
  dailyGoalWords?: number;
  writingLog?: Record<string, number>;
  chapters: Chapter[];
  atlas: AtlasData;
  updatedAt: string;
}

export interface WorkspaceState {
  projects: WorldProject[];
  activeProjectId: string;
  theme: 'light' | 'dark';
}
