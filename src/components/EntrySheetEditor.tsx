import { useMemo, useState } from 'react';
import type {
  CustomTemplate,
  EntryRelationship,
  SheetField,
  SheetPage,
  SheetSection,
  WikiDisplayCategory,
  WikiEntry,
  WorldProject,
} from '../types';
import {
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  GripVertical,
  HelpCircle,
  Link2,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { extractWikilinks, uid } from '../lib/labels';
import {
  WIKI_DISPLAY_CATEGORIES,
  createBlankSheetPages,
  createDefaultCharacterPages,
  createDefaultWikiPages,
} from '../lib/storage';

const ROLE_OPTIONS = [
  'Protagonis',
  'Antagonis',
  'Pendukung',
  'Mentor',
  'Deuteragonis',
  'Figuran',
];

const GROUP_OPTIONS = ['Tidak Ada', 'Utama', 'Sekutu', 'Lawan', 'Netral'];

const REFINEMENT_OPTIONS = [
  'Pilih tipe',
  'Tradisi',
  'Organisasi',
  'Artefak',
  'Kepercayaan',
  'Bahasa',
  'Wilayah',
  'Peristiwa',
];

interface EntrySheetEditorProps {
  mode: 'character' | 'wiki';
  entry: WikiEntry;
  project: WorldProject;
  onSave: (updated: WikiEntry) => void;
  onDelete?: (entryId: string) => void;
  onSaveTemplate?: (tpl: CustomTemplate) => void;
  onJumpToChapter?: (chapterId: string) => void;
  onJumpToMapPin?: (wikiId: string) => void;
  onClose: () => void;
}

export function EntrySheetEditor({
  mode,
  entry,
  project,
  onSave,
  onDelete,
  onSaveTemplate,
  onJumpToChapter,
  onJumpToMapPin,
  onClose,
}: EntrySheetEditorProps) {
  const [title, setTitle] = useState(entry.title);
  const [group, setGroup] = useState(entry.group || 'Tidak Ada');
  const [role, setRole] = useState(entry.role || 'Protagonis');
  const [wikiCat, setWikiCat] = useState<WikiDisplayCategory>(
    entry.wikiCategory ||
      (entry.category === 'place'
        ? 'locations'
        : entry.category === 'faction'
        ? 'factions'
        : entry.category === 'event'
        ? 'history'
        : 'culture')
  );
  const [refinement, setRefinement] = useState(entry.refinement || 'Pilih tipe');
  const [tags, setTags] = useState<string[]>(entry.tags || []);
  const [aliases, setAliases] = useState<string[]>(entry.aliases || []);
  const [tagDraft, setTagDraft] = useState('');
  const [aliasDraft, setAliasDraft] = useState('');
  const [pages, setPages] = useState<SheetPage[]>(() => {
    if (entry.sheetPages && entry.sheetPages.length > 0) {
      return structuredClone(entry.sheetPages);
    }
    return mode === 'character'
      ? createDefaultCharacterPages()
      : createBlankSheetPages();
  });
  const [activePageIdx, setActivePageIdx] = useState(0);
  const [relationships, setRelationships] = useState<EntryRelationship[]>(
    entry.relationships || []
  );
  const [showRelPicker, setShowRelPicker] = useState(false);
  const [relTargetId, setRelTargetId] = useState('');
  const [relLabel, setRelLabel] = useState('Sekutu');
  const [fieldTagDrafts, setFieldTagDrafts] = useState<Record<string, string>>({});
  const [showResetHint, setShowResetHint] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [showPageMenu, setShowPageMenu] = useState(false);

  const safePageIdx = Math.min(activePageIdx, Math.max(0, pages.length - 1));
  const currentPage = pages[safePageIdx];

  const wikiCatMeta =
    WIKI_DISPLAY_CATEGORIES.find((c) => c.id === wikiCat) ||
    WIKI_DISPLAY_CATEGORIES[3];

  const otherEntries = project.wiki.filter((w) => w.id !== entry.id);

  const updateCurrentPage = (updater: (pg: SheetPage) => SheetPage) => {
    setPages((prev) =>
      prev.map((pg, idx) => (idx === safePageIdx ? updater(pg) : pg))
    );
  };

  const handleAddSection = () => {
    const newSec: SheetSection = {
      id: uid('sec'),
      title: 'Bagian Baru',
      kind: 'fields',
      fields: [{ id: uid('f'), label: 'Atribut', value: '', kind: 'text' }],
    };
    updateCurrentPage((pg) => ({ ...pg, sections: [...pg.sections, newSec] }));
  };

  const handleDeleteSection = (secId: string) => {
    updateCurrentPage((pg) => ({
      ...pg,
      sections: pg.sections.filter((s) => s.id !== secId),
    }));
  };

  const handleRenameSection = (secId: string, nextTitle: string) => {
    updateCurrentPage((pg) => ({
      ...pg,
      sections: pg.sections.map((s) =>
        s.id === secId ? { ...s, title: nextTitle } : s
      ),
    }));
  };

  const handleUpdateProse = (secId: string, prose: string) => {
    updateCurrentPage((pg) => ({
      ...pg,
      sections: pg.sections.map((s) => (s.id === secId ? { ...s, prose } : s)),
    }));
  };

  const handleAddField = (secId: string, kind: 'text' | 'tags') => {
    const f: SheetField = {
      id: uid('f'),
      label: kind === 'tags' ? 'Tag Baru' : 'Atribut Baru',
      value: '',
      kind,
      tags: kind === 'tags' ? [] : undefined,
    };
    updateCurrentPage((pg) => ({
      ...pg,
      sections: pg.sections.map((s) =>
        s.id === secId ? { ...s, fields: [...s.fields, f] } : s
      ),
    }));
  };

  const handleUpdateField = (
    secId: string,
    fieldId: string,
    patch: Partial<SheetField>
  ) => {
    updateCurrentPage((pg) => ({
      ...pg,
      sections: pg.sections.map((s) =>
        s.id === secId
          ? {
              ...s,
              fields: s.fields.map((f) =>
                f.id === fieldId ? { ...f, ...patch } : f
              ),
            }
          : s
      ),
    }));
  };

  const handleDeleteField = (secId: string, fieldId: string) => {
    updateCurrentPage((pg) => ({
      ...pg,
      sections: pg.sections.map((s) =>
        s.id === secId
          ? { ...s, fields: s.fields.filter((f) => f.id !== fieldId) }
          : s
      ),
    }));
  };

  const handleMoveFieldUp = (secId: string, fieldId: string) => {
    updateCurrentPage((pg) => ({
      ...pg,
      sections: pg.sections.map((s) => {
        if (s.id !== secId) return s;
        const idx = s.fields.findIndex((f) => f.id === fieldId);
        if (idx <= 0) return s;
        const next = [...s.fields];
        [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
        return { ...s, fields: next };
      }),
    }));
  };

  const handleAddFieldTag = (secId: string, field: SheetField) => {
    const val = (fieldTagDrafts[field.id] || '').trim();
    if (!val) return;
    handleUpdateField(secId, field.id, {
      tags: [...(field.tags || []), val],
    });
    setFieldTagDrafts((d) => ({ ...d, [field.id]: '' }));
  };

  const handleAddPage = () => {
    const nextIdx = pages.length;
    setPages((prev) => [
      ...prev,
      {
        id: uid('pg'),
        name: `Halaman ${nextIdx + 1}`,
        sections: [
          {
            id: uid('sec'),
            title: 'Catatan Tambahan',
            kind: 'prose',
            fields: [],
            prose: '',
          },
        ],
      },
    ]);
    setActivePageIdx(nextIdx);
  };

  const handleSave = () => {
    // Derive legacy summary & attributes so Wiki cards, Plot, and Atelier stay synced
    const flatAttrs: Record<string, string> = {};
    let firstProse = '';
    for (const pg of pages) {
      for (const sec of pg.sections) {
        if (sec.kind === 'prose' && !firstProse && sec.prose?.trim()) {
          firstProse = sec.prose.trim();
        }
        for (const f of sec.fields) {
          if (f.kind === 'text' && f.value.trim()) {
            flatAttrs[f.label] = f.value.trim();
          } else if (f.kind === 'tags' && f.tags && f.tags.length > 0) {
            flatAttrs[f.label] = f.tags.join(', ');
          }
        }
      }
    }

    const updated: WikiEntry = {
      ...entry,
      title:
        title.trim() ||
        (mode === 'character' ? 'Tokoh Tanpa Nama' : 'Catatan Tanpa Judul'),
      category: mode === 'character' ? 'character' : wikiCatMeta.baseCategory,
      wikiCategory: mode === 'wiki' ? wikiCat : undefined,
      refinement: mode === 'wiki' && refinement !== 'Pilih tipe' ? refinement : undefined,
      group: group !== 'Tidak Ada' ? group : undefined,
      role: mode === 'character' ? role : undefined,
      tags,
      aliases,
      subtitle:
        mode === 'character'
          ? role
          : `${wikiCatMeta.label}${refinement !== 'Pilih tipe' ? ` · ${refinement}` : ''}`,
      summary: firstProse.slice(0, 140) || entry.summary || '',
      body: firstProse || entry.body || '',
      attributes: flatAttrs,
      sheetPages: pages,
      relationships,
      updatedAt: new Date().toISOString(),
    };
    onSave(updated);
    onClose();
  };

  const handleApplyResetTemplate = () => {
    setPages(
      mode === 'character'
        ? createDefaultCharacterPages()
        : createDefaultWikiPages(wikiCat)
    );
    setActivePageIdx(0);
    setShowResetHint(false);
    setSavedNotice('Templat bagian dimuat ulang.');
    window.setTimeout(() => setSavedNotice(null), 2000);
  };

  const handleSaveAsTemplate = () => {
    if (!onSaveTemplate) return;
    onSaveTemplate({
      id: uid('tpl'),
      name: title.trim() || (mode === 'character' ? 'Templat Karakter' : 'Templat Wiki'),
      target: mode,
      pages: structuredClone(pages),
      createdAt: new Date().toISOString(),
    });
    setSavedNotice('Tersimpan ke Templat Saya.');
    window.setTimeout(() => setSavedNotice(null), 2200);
  };

  const handleAddRelationship = () => {
    if (!relTargetId) return;
    setRelationships((prev) => [
      ...prev,
      { id: uid('rel'), targetId: relTargetId, label: relLabel.trim() || 'Terkait' },
    ]);
    setRelTargetId('');
    setShowRelPicker(false);
  };

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-[#FFFDFA] dark:bg-[#1A1412] text-[#2A1F1A] dark:text-[#F5ECE4]">
      {/* Sticky Top Action Bar matching screenshots */}
      <header className="shrink-0 pt-safe flex items-center justify-between px-4 py-2.5 border-b border-[#EFE7DE] dark:border-[#2E231D] bg-[#FFFDFA] dark:bg-[#1A1412]">
        <div className="flex items-center gap-2">
          {onDelete && (
            <button
              type="button"
              onClick={() => {
                onDelete(entry.id);
                onClose();
              }}
              aria-label="Hapus entri"
              title="Hapus"
              className="w-10 h-10 rounded-xl text-[#9C8B7D] hover:text-[#A63A24] hover:bg-[#F9EAE6] dark:hover:bg-[#3A211B] flex items-center justify-center transition-colors cursor-pointer"
            >
              <Trash2 className="w-[18px] h-[18px]" />
            </button>
          )}
          {savedNotice && (
            <span className="text-xs font-medium text-[#8B3D27] dark:text-[#DF977F]">
              {savedNotice}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowResetHint((v) => !v)}
            aria-label="Opsi templat / riwayat"
            title="Opsi Templat"
            className="w-10 h-10 rounded-xl border border-[#EAE0D5] dark:border-[#3A2E28] bg-[#F5EDE6] dark:bg-[#2A201B] text-[#8B3D27] dark:text-[#DF977F] flex items-center justify-center cursor-pointer"
          >
            <Clock className="w-[18px] h-[18px]" />
          </button>
          <button
            type="button"
            onClick={handleSave}
            aria-label="Simpan"
            title="Simpan"
            className="w-10 h-10 rounded-xl bg-[#8B3D27] hover:bg-[#73301E] text-white flex items-center justify-center shadow-sm cursor-pointer"
          >
            <Save className="w-[18px] h-[18px]" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="w-10 h-10 rounded-xl text-[#A99A8D] hover:text-[#2A1F1A] dark:hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-6 h-6" strokeWidth={1.7} />
          </button>
        </div>
      </header>

      {/* Optional Template Action Popover */}
      {showResetHint && (
        <div className="bg-[#FAF3EC] dark:bg-[#261C17] border-b border-[#E9DDCF] dark:border-[#3A2E28] px-5 py-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-[#6E5C4E] dark:text-[#C4B5A7]">
            Kelola struktur lembar ini secara lokal.
          </span>
          <div className="flex items-center gap-2">
            {onSaveTemplate && (
              <button
                type="button"
                onClick={() => {
                  handleSaveAsTemplate();
                  setShowResetHint(false);
                }}
                className="px-3 py-1.5 rounded-lg border border-[#D9C7B7] dark:border-[#4A3B32] bg-white dark:bg-[#2E231D] text-xs font-semibold text-[#8B3D27] dark:text-[#DF977F] cursor-pointer"
              >
                Simpan Templat
              </button>
            )}
            <button
              type="button"
              onClick={handleApplyResetTemplate}
              className="px-3 py-1.5 rounded-lg bg-[#8B3D27] text-white text-xs font-semibold cursor-pointer"
            >
              Isi Bagian Bawaan
            </button>
          </div>
        </div>
      )}

      {/* Scrollable Sheet Form */}
      <div className="flex-1 overflow-y-auto px-5 pt-5 pb-24 max-w-2xl w-full mx-auto">
        {/* IDENTITAS / IDENTIFIKASI section */}
        <section className="mb-8">
          <div className="flex items-center gap-2 mb-3">
            <h2 className="font-display text-sm font-bold tracking-[0.14em] uppercase text-[#8B3D27] dark:text-[#DF977F]">
              {mode === 'character' ? 'Identitas' : 'Identifikasi'}
            </h2>
            <span
              className="w-5 h-5 rounded-full bg-[#DFCFC2] dark:bg-[#3B2E27] text-[#8B3D27] dark:text-[#DF977F] flex items-center justify-center"
              title="Data ini otomatis tersimpan lokal dan terhubung dengan Wiki & Alur."
            >
              <HelpCircle className="w-3 h-3" />
            </span>
          </div>

          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              mode === 'character' ? 'Tokoh Baru' : wikiCatMeta.placeholder
            }
            className="w-full font-display text-[32px] sm:text-[36px] leading-tight font-bold bg-transparent text-[#2A1F1A] dark:text-[#F5ECE4] placeholder:text-[#DED5CC] dark:placeholder:text-[#4D3D35] focus:outline-none mb-5"
          />

          <div className="space-y-4">
            {mode === 'wiki' && (
              <>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#A99686] mb-1.5">
                    Kategori
                  </label>
                  <div className="relative">
                    <select
                      value={wikiCat}
                      onChange={(e) =>
                        setWikiCat(e.target.value as WikiDisplayCategory)
                      }
                      className="w-full appearance-none px-3.5 py-2.5 pr-9 rounded-xl border border-[#ECE2D8] dark:border-[#3A2E28] bg-white dark:bg-[#241C18] text-xs font-bold uppercase tracking-[0.08em] text-[#8B3D27] dark:text-[#DF977F] focus:outline-none focus:border-[#8B3D27]"
                    >
                      {WIKI_DISPLAY_CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label.toUpperCase()}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-[#B8A596] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#A99686] mb-1.5">
                    Subtipe
                  </label>
                  <div className="relative">
                    <select
                      value={refinement}
                      onChange={(e) => setRefinement(e.target.value)}
                      className="w-full appearance-none px-3.5 py-2.5 pr-9 rounded-xl border border-[#ECE2D8] dark:border-[#3A2E28] bg-white dark:bg-[#241C18] text-xs font-bold uppercase tracking-[0.08em] text-[#5C4E43] dark:text-[#D9C9BC] focus:outline-none focus:border-[#8B3D27]"
                    >
                      {REFINEMENT_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt.toUpperCase()}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-[#B8A596] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#A99686] mb-1.5">
                Grup
              </label>
              <div className="relative">
                <select
                  value={group}
                  onChange={(e) => setGroup(e.target.value)}
                  className="w-full appearance-none px-3.5 py-2.5 pr-9 rounded-xl border border-[#ECE2D8] dark:border-[#3A2E28] bg-white dark:bg-[#241C18] text-xs font-bold uppercase tracking-[0.08em] text-[#5C4E43] dark:text-[#D9C9BC] focus:outline-none focus:border-[#8B3D27]"
                >
                  {GROUP_OPTIONS.map((g) => (
                    <option key={g} value={g}>
                      {g.toUpperCase()}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-[#B8A596] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            {mode === 'character' && (
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#A99686] mb-1.5">
                  Peran
                </label>
                <div className="relative">
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="w-full appearance-none px-3.5 py-2.5 pr-9 rounded-xl border border-[#ECE2D8] dark:border-[#3A2E28] bg-white dark:bg-[#241C18] text-xs font-bold uppercase tracking-[0.08em] text-[#2A1F1A] dark:text-[#F5ECE4] focus:outline-none focus:border-[#8B3D27]"
                  >
                    {ROLE_OPTIONS.map((r) => (
                      <option key={r} value={r}>
                        {r.toUpperCase()}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-[#B8A596] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            )}

            {/* Inline dashed Tags */}
            <div className="flex items-start gap-3 pt-1">
              <span className="font-display italic text-sm text-[#6E6259] dark:text-[#B5A598] w-20 pt-1 shrink-0">
                Tag:
              </span>
              <div className="flex-1 border-b border-dashed border-[#DFD2C3] dark:border-[#3E312B] pb-1.5">
                <div className="flex flex-wrap gap-1.5 mb-1">
                  {tags.map((tg) => (
                    <span
                      key={tg}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F5E9E3] dark:bg-[#34211B] text-[11px] font-medium text-[#8B3D27] dark:text-[#DF977F]"
                    >
                      {tg}
                      <button
                        type="button"
                        onClick={() => setTags((p) => p.filter((x) => x !== tg))}
                        className="cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <input
                  value={tagDraft}
                  onChange={(e) => setTagDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && tagDraft.trim()) {
                      e.preventDefault();
                      setTags((p) =>
                        p.includes(tagDraft.trim()) ? p : [...p, tagDraft.trim()]
                      );
                      setTagDraft('');
                    }
                  }}
                  placeholder="+ Tambah tag..."
                  className="w-full font-display italic text-sm bg-transparent text-[#2A1F1A] dark:text-[#F5ECE4] placeholder:text-[#C8BBB0] focus:outline-none"
                />
              </div>
            </div>

            {/* Inline dashed Aliases */}
            <div className="flex items-start gap-3">
              <span className="font-display italic text-sm text-[#6E6259] dark:text-[#B5A598] w-20 pt-1 shrink-0">
                Alias:
              </span>
              <div className="flex-1 border-b border-dashed border-[#DFD2C3] dark:border-[#3E312B] pb-1.5">
                <div className="flex flex-wrap gap-1.5 mb-1">
                  {aliases.map((al) => (
                    <span
                      key={al}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F2ECE6] dark:bg-[#2F2520] text-[11px] font-medium text-[#5C4E43] dark:text-[#D9C9BC]"
                    >
                      {al}
                      <button
                        type="button"
                        onClick={() =>
                          setAliases((p) => p.filter((x) => x !== al))
                        }
                        className="cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <input
                  value={aliasDraft}
                  onChange={(e) => setAliasDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && aliasDraft.trim()) {
                      e.preventDefault();
                      setAliases((p) =>
                        p.includes(aliasDraft.trim())
                          ? p
                          : [...p, aliasDraft.trim()]
                      );
                      setAliasDraft('');
                    }
                  }}
                  placeholder="+ Tambah alias..."
                  className="w-full font-display italic text-sm bg-transparent text-[#2A1F1A] dark:text-[#F5ECE4] placeholder:text-[#C8BBB0] focus:outline-none"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Dynamic Sections on current Page */}
        {currentPage?.sections.map((sec) => (
          <section key={sec.id} className="mb-9">
            <div className="flex items-center justify-between gap-2 mb-4">
              <input
                value={sec.title}
                onChange={(e) => handleRenameSection(sec.id, e.target.value)}
                className="flex-1 font-display text-sm font-bold uppercase tracking-[0.14em] text-[#8B3D27] dark:text-[#DF977F] bg-transparent focus:outline-none"
              />
              <button
                type="button"
                onClick={() => handleDeleteSection(sec.id)}
                aria-label="Hapus bagian"
                className="p-1.5 text-[#CFB8A7] hover:text-[#A63A24] cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            {sec.kind === 'prose' && (
              <textarea
                rows={4}
                value={sec.prose || ''}
                onChange={(e) => handleUpdateProse(sec.id, e.target.value)}
                placeholder="Tulis isi bagian di sini..."
                className="w-full font-display italic text-base leading-relaxed bg-transparent border-b border-dashed border-[#DFD2C3] dark:border-[#3E312B] pb-3 text-[#2A1F1A] dark:text-[#F5ECE4] placeholder:text-[#C8BBB0] focus:outline-none focus:border-[#8B3D27] resize-y"
              />
            )}

            {sec.kind === 'fields' && (
              <div className="space-y-5">
                {sec.fields.map((field) => (
                  <div key={field.id}>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <input
                        value={field.label}
                        onChange={(e) =>
                          handleUpdateField(sec.id, field.id, {
                            label: e.target.value,
                          })
                        }
                        className="flex-1 font-display text-[11px] font-bold uppercase tracking-[0.1em] text-[#5C4E43] dark:text-[#C4B5A7] bg-transparent focus:outline-none"
                      />
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleMoveFieldUp(sec.id, field.id)}
                          aria-label="Geser ke atas"
                          className="p-1 text-[#CBBBA8] hover:text-[#8B3D27] cursor-pointer"
                        >
                          <GripVertical className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteField(sec.id, field.id)}
                          aria-label="Hapus atribut"
                          className="p-1 text-[#CBBBA8] hover:text-[#A63A24] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {field.kind === 'tags' ? (
                      <div className="border-b border-dashed border-[#E2D5C7] dark:border-[#3E312B] pb-1.5">
                        <div className="flex flex-wrap gap-1.5 mb-1">
                          {(field.tags || []).map((tg) => (
                            <span
                              key={tg}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F5E9E3] dark:bg-[#34211B] text-[11px] font-medium text-[#8B3D27] dark:text-[#DF977F]"
                            >
                              {tg}
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateField(sec.id, field.id, {
                                    tags: (field.tags || []).filter((x) => x !== tg),
                                  })
                                }
                                className="cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                        <input
                          value={fieldTagDrafts[field.id] || ''}
                          onChange={(e) =>
                            setFieldTagDrafts((d) => ({
                              ...d,
                              [field.id]: e.target.value,
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddFieldTag(sec.id, field);
                            }
                          }}
                          placeholder="+ Tambah Tag..."
                          className="w-full font-display italic text-sm bg-transparent text-[#2A1F1A] dark:text-[#F5ECE4] placeholder:text-[#C8BBB0] focus:outline-none"
                        />
                      </div>
                    ) : (
                      <input
                        value={field.value}
                        onChange={(e) =>
                          handleUpdateField(sec.id, field.id, {
                            value: e.target.value,
                          })
                        }
                        placeholder="..."
                        className="w-full text-base sm:text-sm bg-transparent border-b border-dashed border-[#E2D5C7] dark:border-[#3E312B] pb-1.5 text-[#2A1F1A] dark:text-[#F5ECE4] placeholder:text-[#C8BBB0] focus:outline-none focus:border-[#8B3D27]"
                      />
                    )}
                  </div>
                ))}

                <div className="pt-2 border-t border-[#F0E8DE] dark:border-[#2E231D] flex items-center gap-5">
                  <button
                    type="button"
                    onClick={() => handleAddField(sec.id, 'text')}
                    className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.09em] text-[#B89D8B] hover:text-[#8B3D27] dark:hover:text-[#DF977F] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Atribut
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddField(sec.id, 'tags')}
                    className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.09em] text-[#B89D8B] hover:text-[#8B3D27] dark:hover:text-[#DF977F] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tag
                  </button>
                </div>
              </div>
            )}

            {sec.kind === 'relationships' && (
              <div className="space-y-2.5">
                {relationships.map((rel) => {
                  const target = project.wiki.find((w) => w.id === rel.targetId);
                  return (
                    <div
                      key={rel.id}
                      className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-[#EAE0D5] dark:border-[#3A2E28] bg-white dark:bg-[#241C18]"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#2A1F1A] dark:text-[#F5ECE4] truncate">
                          {target ? target.title : 'Entri dihapus'}
                        </div>
                        <div className="text-[11px] text-[#8B3D27] dark:text-[#DF977F]">
                          {rel.label}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setRelationships((p) => p.filter((x) => x.id !== rel.id))
                        }
                        className="p-1.5 text-[#CBBBA8] hover:text-[#A63A24] cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}

                {showRelPicker ? (
                  <div className="p-3.5 rounded-xl border border-[#DFD2C3] dark:border-[#3A2E28] bg-[#FAF6F0] dark:bg-[#221A16] space-y-2.5">
                    <select
                      value={relTargetId}
                      onChange={(e) => setRelTargetId(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-[#DFD2C3] dark:border-[#3A2E28] bg-white dark:bg-[#1E1714]"
                    >
                      <option value="">Pilih karakter / entri...</option>
                      {otherEntries.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.title}
                        </option>
                      ))}
                    </select>
                    <input
                      value={relLabel}
                      onChange={(e) => setRelLabel(e.target.value)}
                      placeholder="Jenis hubungan (Mis. Kakak, Rival, Mentor)"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-[#DFD2C3] dark:border-[#3A2E28] bg-white dark:bg-[#1E1714]"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowRelPicker(false)}
                        className="px-3 py-1.5 text-xs text-[#7D6F63] cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={handleAddRelationship}
                        disabled={!relTargetId}
                        className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#8B3D27] text-white disabled:opacity-40 cursor-pointer"
                      >
                        Hubungkan
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowRelPicker(true)}
                    className="w-full py-3 rounded-xl border border-dashed border-[#DFD2C3] dark:border-[#4A3B32] text-[11px] font-bold uppercase tracking-[0.1em] text-[#5C4E43] dark:text-[#C4B5A7] hover:border-[#8B3D27] hover:text-[#8B3D27] transition-colors cursor-pointer"
                  >
                    + Tambah Hubungan
                  </button>
                )}
              </div>
            )}
          </section>
        ))}

        {/* Automatic Backlinks / Appearances tracker */}
        <BacklinksBlock
          entryId={entry.id}
          entryTitle={title || entry.title}
          project={project}
          onJumpToChapter={(chId) => {
            if (onJumpToChapter) {
              handleSave();
              onJumpToChapter(chId);
            }
          }}
          onJumpToMapPin={(wId) => {
            if (onJumpToMapPin) {
              handleSave();
              onJumpToMapPin(wId);
            }
          }}
        />
      </div>

      {/* Bottom Sticky Section & Pagination Bar matching screenshots */}
      <footer className="shrink-0 pb-safe px-4 py-2.5 border-t border-[#EFE7DE] dark:border-[#2E231D] bg-[#FFFDFA] dark:bg-[#1A1412]">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleAddSection}
            aria-label="Tambah bagian baru"
            title="Tambah Bagian"
            className="w-10 h-10 rounded-xl border border-[#EAE0D5] dark:border-[#3A2E28] bg-[#F8F1EB] dark:bg-[#2A201B] text-[#8B3D27] dark:text-[#DF977F] flex items-center justify-center cursor-pointer"
          >
            <Plus className="w-5 h-5" />
          </button>

          <div className="relative flex items-center rounded-xl border border-[#EAE0D5] dark:border-[#3A2E28] bg-[#FCF7F2] dark:bg-[#261D18] px-1 py-1">
            <button
              type="button"
              disabled={safePageIdx === 0}
              onClick={() => setActivePageIdx((i) => Math.max(0, i - 1))}
              className="w-8 h-8 flex items-center justify-center text-[#A99686] disabled:opacity-35 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="h-4 w-px bg-[#E6D9CC] dark:bg-[#3A2E28]" />
            <button
              type="button"
              onClick={() => setShowPageMenu((v) => !v)}
              className="inline-flex items-center gap-1 px-3 py-1 font-display italic text-sm text-[#8B3D27] dark:text-[#DF977F] cursor-pointer"
            >
              {currentPage?.name || `Halaman ${safePageIdx + 1}`}
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            <span className="h-4 w-px bg-[#E6D9CC] dark:bg-[#3A2E28]" />
            <button
              type="button"
              onClick={handleAddPage}
              aria-label="Tambah halaman"
              className="w-8 h-8 flex items-center justify-center text-[#8B3D27] dark:text-[#DF977F] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>

            {showPageMenu && (
              <div className="absolute bottom-12 right-0 w-44 rounded-xl border border-[#E6D9CC] dark:border-[#3A2E28] bg-white dark:bg-[#241C18] shadow-lg py-1 z-20">
                {pages.map((pg, idx) => (
                  <button
                    key={pg.id}
                    type="button"
                    onClick={() => {
                      setActivePageIdx(idx);
                      setShowPageMenu(false);
                    }}
                    className={`w-full text-left px-3.5 py-2 text-xs cursor-pointer ${
                      idx === safePageIdx
                        ? 'font-bold text-[#8B3D27] bg-[#F8EFEA] dark:bg-[#34211B]'
                        : 'text-[#5C4E43] dark:text-[#D9C9BC]'
                    }`}
                  >
                    {pg.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}

function BacklinksBlock({
  entryId,
  entryTitle,
  project,
  onJumpToChapter,
  onJumpToMapPin,
}: {
  entryId: string;
  entryTitle: string;
  project: WorldProject;
  onJumpToChapter: (chId: string) => void;
  onJumpToMapPin: (wId: string) => void;
}) {
  const data = useMemo(() => {
    const clean = entryTitle.trim().toLowerCase();
    const chapters = project.chapters.filter((ch) => {
      if (ch.linkedEntryIds.includes(entryId)) return true;
      if (!clean) return false;
      const links = extractWikilinks(ch.content);
      return (
        links.some((l) => l.toLowerCase() === clean) ||
        ch.content.toLowerCase().includes(clean)
      );
    });
    const events = project.wiki.filter(
      (w) =>
        w.category === 'event' &&
        w.id !== entryId &&
        ((w.linkedCharacterIds || []).includes(entryId) ||
          (w.linkedWikiIds || []).includes(entryId) ||
          project.edges.some(
            (e) =>
              (e.fromId === entryId && e.toId === w.id) ||
              (e.toId === entryId && e.fromId === w.id)
          ))
    );
    const reverseRels = project.wiki.filter(
      (w) =>
        w.id !== entryId &&
        (w.relationships || []).some((r) => r.targetId === entryId)
    );
    const mapPin = project.atlas.pins.find((p) => p.wikiId === entryId);
    return { chapters, events, reverseRels, mapPin };
  }, [entryId, entryTitle, project]);

  const total =
    data.chapters.length +
    data.events.length +
    data.reverseRels.length +
    (data.mapPin ? 1 : 0);

  return (
    <section className="pt-6 border-t border-[#EFE7DE] dark:border-[#2E231D]">
      <div className="flex items-center gap-2 mb-3">
        <Link2 className="w-3.5 h-3.5 text-[#8B3D27] dark:text-[#DF977F]" />
        <h3 className="font-display text-xs font-bold uppercase tracking-[0.12em] text-[#8B3D27] dark:text-[#DF977F]">
          Muncul Di ({total})
        </h3>
      </div>

      {total === 0 ? (
        <p className="font-display italic text-xs text-[#A99A8D]">
          Belum disebut di bab, peristiwa alur, atau pin peta mana pun. Ketik{' '}
          <span className="font-mono not-italic">
            [[{entryTitle.trim() || 'Nama'}]]
          </span>{' '}
          di Atelier untuk menautkannya otomatis.
        </p>
      ) : (
        <div className="space-y-2.5 text-xs">
          {data.chapters.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#9A8A7D]">
                Bab Atelier
              </div>
              <div className="flex flex-wrap gap-1.5">
                {data.chapters.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => onJumpToChapter(ch.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F5E9E3] dark:bg-[#34211B] text-[#8B3D27] dark:text-[#DF977F] font-medium cursor-pointer"
                  >
                    <BookOpen className="w-3 h-3" />
                    {ch.title}
                  </button>
                ))}
              </div>
            </div>
          )}

          {data.events.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#9A8A7D]">
                Peristiwa Alur
              </div>
              <div className="flex flex-wrap gap-1.5">
                {data.events.map((ev) => (
                  <span
                    key={ev.id}
                    className="px-2.5 py-1 rounded-lg border border-[#EAE0D5] dark:border-[#3A2E28] text-[#5C4E43] dark:text-[#D9C9BC]"
                  >
                    {ev.title || 'Peristiwa Tanpa Judul'}
                    {ev.dateLabel ? ` · ${ev.dateLabel}` : ''}
                  </span>
                ))}
              </div>
            </div>
          )}

          {data.reverseRels.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#9A8A7D]">
                Terhubung Dari
              </div>
              <div className="flex flex-wrap gap-1.5">
                {data.reverseRels.map((w) => (
                  <span
                    key={w.id}
                    className="px-2.5 py-1 rounded-lg border border-[#EAE0D5] dark:border-[#3A2E28] text-[#5C4E43] dark:text-[#D9C9BC]"
                  >
                    {w.title || 'Tanpa Judul'}
                  </span>
                ))}
              </div>
            </div>
          )}

          {data.mapPin && (
            <button
              type="button"
              onClick={() => onJumpToMapPin(entryId)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DFD2C3] dark:border-[#44352C] text-[#5C4E43] dark:text-[#D9C9BC] hover:border-[#8B3D27] cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5 text-[#8B3D27]" />
              Pin Atlas: {data.mapPin.label}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
