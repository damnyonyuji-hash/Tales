import { useMemo, useState } from 'react';
import type {
  AppView,
  CustomTemplate,
  WikiDisplayCategory,
  WikiEntry,
  WorldProject,
} from '../types';
import {
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Landmark,
  LayoutGrid,
  Leaf,
  List,
  MapPin,
  Plus,
  Rows2,
  ScrollText,
  Search,
  Settings,
  Shield,
  Sword,
  Theater,
  Users,
} from 'lucide-react';
import { uid } from '../lib/labels';
import {
  WIKI_DISPLAY_CATEGORIES,
  createDefaultWikiPages,
} from '../lib/storage';
import { EntrySheetEditor } from './EntrySheetEditor';
import { FlowNextBanner } from './FlowNextBanner';

const CAT_ICONS: Record<WikiDisplayCategory, typeof Landmark> = {
  history: Landmark,
  factions: Shield,
  lore: ScrollText,
  culture: Theater,
  items: Sword,
  ecology: Leaf,
  locations: MapPin,
  families: Users,
};

interface WikiViewProps {
  project: WorldProject;
  onOpenWiki: (entryId: string, edit?: boolean) => void;
  onCreateEntry: (entry: WikiEntry) => void;
  onSaveEntry: (entry: WikiEntry) => void;
  onDeleteEntry: (entryId: string) => void;
  onSaveTemplate: (tpl: CustomTemplate) => void;
  onJumpToMapPin: (wikiId: string) => void;
  onJumpToChapter?: (chapterId: string) => void;
  onOpenSettings: () => void;
  onNavigate?: (view: AppView) => void;
}

export function WikiView({
  project,
  onCreateEntry,
  onSaveEntry,
  onDeleteEntry,
  onSaveTemplate,
  onJumpToMapPin,
  onJumpToChapter,
  onOpenSettings,
  onNavigate,
}: WikiViewProps) {
  const [selectedCat, setSelectedCat] = useState<WikiDisplayCategory>('culture');
  const [menuOpen, setMenuOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'rows' | 'grid' | 'list'>('rows');
  const [sortOrder, setSortOrder] = useState<'newest' | 'az'>('newest');
  const [editingEntry, setEditingEntry] = useState<WikiEntry | null>(null);

  const activeMeta =
    WIKI_DISPLAY_CATEGORIES.find((c) => c.id === selectedCat) ||
    WIKI_DISPLAY_CATEGORIES[3];
  const ActiveIcon = CAT_ICONS[selectedCat];

  const categoryCounts = useMemo(() => {
    const counts: Record<WikiDisplayCategory, number> = {
      history: 0,
      factions: 0,
      lore: 0,
      culture: 0,
      items: 0,
      ecology: 0,
      locations: 0,
      families: 0,
    };
    for (const w of project.wiki) {
      if (w.category === 'character') continue;
      for (const cat of WIKI_DISPLAY_CATEGORIES) {
        if (w.wikiCategory === cat.id || (!w.wikiCategory && w.category === cat.baseCategory)) {
          counts[cat.id] += 1;
        }
      }
    }
    return counts;
  }, [project.wiki]);

  const entries = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = project.wiki.filter((w) => {
      if (w.category === 'character') return false;
      const matchesCat =
        w.wikiCategory === selectedCat ||
        (!w.wikiCategory && w.category === activeMeta.baseCategory);
      if (!matchesCat) return false;
      if (!q) return true;
      return (
        w.title.toLowerCase().includes(q) ||
        (w.summary || '').toLowerCase().includes(q) ||
        (w.body || '').toLowerCase().includes(q)
      );
    });
    if (sortOrder === 'az') {
      return [...list].sort((a, b) => a.title.localeCompare(b.title, 'id'));
    }
    return [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [project.wiki, selectedCat, activeMeta.baseCategory, search, sortOrder]);

  const handleCreateNew = () => {
    const entry: WikiEntry = {
      id: uid('w'),
      title: '',
      category: activeMeta.baseCategory,
      wikiCategory: selectedCat,
      subtitle: activeMeta.label,
      summary: '',
      body: '',
      tags: [],
      aliases: [],
      attributes: {},
      sheetPages: createDefaultWikiPages(selectedCat),
      relationships: [],
      graphX: 300 + Math.random() * 240,
      graphY: 200 + Math.random() * 180,
      updatedAt: new Date().toISOString(),
    };
    onCreateEntry(entry);
    setEditingEntry(entry);
  };

  return (
    <main className="mx-auto max-w-5xl px-4 md:px-6 pt-3 pb-8">
      <h1 className="font-display text-[30px] leading-tight font-bold text-[#2A1F1A] dark:text-[#F5ECE4] mb-4">
        Wiki
      </h1>

      {/* Search + Sort chevron matching Screenshot 123240 */}
      <div className="flex items-center gap-2 mb-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#B5A598] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari..."
            className="w-full pl-10 pr-4 py-2.5 text-base sm:text-sm rounded-2xl border border-[#EAE0D5] dark:border-[#3A2E28] bg-white dark:bg-[#241C18] text-[#2A1F1A] dark:text-[#F5ECE4] placeholder:text-[#C4B7AA] focus:outline-none focus:border-[#8B3D27]"
          />
        </div>
        <button
          type="button"
          onClick={() => setSortOrder((s) => (s === 'newest' ? 'az' : 'newest'))}
          title={sortOrder === 'newest' ? 'Urutan: Terbaru' : 'Urutan: A–Z'}
          aria-label="Ubah urutan"
          className="w-11 h-11 rounded-2xl border border-[#EAE0D5] dark:border-[#3A2E28] bg-white dark:bg-[#241C18] flex items-center justify-center text-[#7D6F63] cursor-pointer"
        >
          <ChevronDown className="w-4 h-4" />
        </button>
      </div>

      {/* Category Dropdown + 3 View Icons matching Screenshots 123240 & 123248 */}
      <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#EFE8DF] dark:border-[#2E231D] mb-5 relative">
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#8B3D27] hover:bg-[#73301E] text-white text-xs font-bold uppercase tracking-[0.08em] shadow-sm cursor-pointer"
          >
            <ActiveIcon className="w-4 h-4" />
            {activeMeta.label}
            {menuOpen ? (
              <ChevronUp className="w-3.5 h-3.5 ml-0.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 ml-0.5" />
            )}
          </button>

          {menuOpen && (
            <div className="absolute left-0 mt-2 w-64 rounded-2xl border border-[#E7DDD2] dark:border-[#3A2E28] bg-white dark:bg-[#241C18] shadow-xl py-2 z-40">
              {WIKI_DISPLAY_CATEGORIES.map((cat) => {
                const Icon = CAT_ICONS[cat.id];
                const active = cat.id === selectedCat;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setSelectedCat(cat.id);
                      setMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-3 px-4 py-2.5 text-sm transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#F8EFEA] dark:bg-[#34211B] text-[#8B3D27] dark:text-[#DF977F] font-semibold'
                        : 'text-[#4A3D34] dark:text-[#D9C9BC] hover:bg-[#FAF5EF] dark:hover:bg-[#2D231E]'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4 opacity-80" />
                      {cat.label}
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="text-[11px] tabular-nums text-[#9C8B7D] dark:text-[#A99A8D]">
                        {categoryCounts[cat.id]}
                      </span>
                      {active && <Check className="w-4 h-4" />}
                    </span>
                  </button>
                );
              })}

              <div className="my-1.5 border-t border-[#EFE8DF] dark:border-[#342822]" />
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenSettings();
                }}
                className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-[#6E6259] dark:text-[#C4B5A7] hover:bg-[#FAF5EF] dark:hover:bg-[#2D231E] cursor-pointer"
              >
                <Settings className="w-4 h-4" />
                Pengaturan Wiki
              </button>
            </div>
          )}
        </div>

        <div className="inline-flex p-1 rounded-xl bg-[#F0ECE6] dark:bg-[#2A201C] gap-0.5">
          {[
            { id: 'rows', icon: Rows2, label: 'Baris' },
            { id: 'grid', icon: LayoutGrid, label: 'Kisi' },
            { id: 'list', icon: List, label: 'Daftar' },
          ].map((m) => {
            const Icon = m.icon;
            const active = viewMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                aria-label={m.label}
                onClick={() => setViewMode(m.id as typeof viewMode)}
                className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-[#3A2D26] text-[#8B3D27] dark:text-[#DF977F] shadow-sm'
                    : 'text-[#8C7B6E]'
                }`}
              >
                <Icon className="w-4 h-4" />
              </button>
            );
          })}
        </div>
      </div>

      {/* Dashed "+ Inscribe New Note" Card */}
      <button
        type="button"
        onClick={handleCreateNew}
        className="w-full rounded-2xl border-2 border-dashed border-[#E6DCD1] dark:border-[#3E312B] bg-[#FCF9F5] dark:bg-[#211A16] px-6 py-8 flex items-center justify-center gap-4 hover:border-[#C47A63] transition-colors cursor-pointer mb-5"
      >
        <span className="w-12 h-12 rounded-full bg-[#EFE7DF] dark:bg-[#30241F] text-[#B89882] flex items-center justify-center shadow-inner">
          <Plus className="w-5 h-5" />
        </span>
        <span className="font-display text-lg text-[#C4B8AC] dark:text-[#8E7D70]">
          Tulis Catatan Baru
        </span>
      </button>

      {/* Entries */}
      {entries.length > 0 && (
        <div
          className={
            viewMode === 'grid'
              ? 'grid grid-cols-2 gap-3'
              : viewMode === 'list'
              ? 'divide-y divide-[#EFE8DF] dark:divide-[#2E231D] rounded-2xl border border-[#EAE0D5] dark:border-[#3A2E28] bg-white dark:bg-[#241C18]'
              : 'space-y-3'
          }
        >
          {entries.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setEditingEntry(item)}
              className={`w-full text-left transition-colors cursor-pointer ${
                viewMode === 'list'
                  ? 'px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#FAF6F0] dark:hover:bg-[#2D231E]'
                  : 'rounded-2xl border border-[#EAE0D5] dark:border-[#3A2E28] bg-white dark:bg-[#241C18] p-4 hover:border-[#C47A63]'
              }`}
            >
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#8B3D27] dark:text-[#DF977F]">
                  {activeMeta.label}
                  {item.refinement ? ` · ${item.refinement}` : ''}
                </div>
                <h2 className="font-display text-lg font-semibold text-[#2A1F1A] dark:text-[#F5ECE4] truncate mt-0.5">
                  {item.title || 'Catatan Tanpa Judul'}
                </h2>
                {viewMode !== 'list' && item.summary && (
                  <p className="text-xs text-[#7D6F63] dark:text-[#B5A598] line-clamp-2 mt-1">
                    {item.summary}
                  </p>
                )}
              </div>
              {viewMode === 'list' && (
                <ChevronRight className="w-4 h-4 text-[#CBBBA8] shrink-0" />
              )}
            </button>
          ))}
        </div>
      )}

      {onNavigate && (
        <FlowNextBanner
          stepLabel="Langkah 3 → 4"
          hint="Dunia dan lokasi sudah mulai tercatat? Lanjut susun urutan peristiwa cerita di Alur."
          ctaLabel="Lanjut ke Alur"
          onAction={() => onNavigate('plot')}
        />
      )}

      {/* Full Multi-Page Wiki Entry Editor */}
      {editingEntry && (
        <EntrySheetEditor
          mode="wiki"
          entry={editingEntry}
          project={project}
          onSave={onSaveEntry}
          onDelete={onDeleteEntry}
          onSaveTemplate={onSaveTemplate}
          onJumpToChapter={onJumpToChapter}
          onJumpToMapPin={onJumpToMapPin}
          onClose={() => setEditingEntry(null)}
        />
      )}
    </main>
  );
}
