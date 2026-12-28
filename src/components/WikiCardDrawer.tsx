import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Compass,
  Edit3,
  GitBranch,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { WikiCategory, WikiEntry, WorldProject } from '../types';
import {
  CATEGORY_ATTRIBUTE_TEMPLATES,
  EDGE_RELATIONS,
  WIKI_CATEGORIES,
  extractWikilinks,
} from '../lib/labels';
import { RichWikiText } from './RichWikiText';

interface WikiCardDrawerProps {
  entry: WikiEntry | null;
  project: WorldProject;
  onClose: () => void;
  onOpenWiki: (entryId: string) => void;
  onSaveEntry: (updated: WikiEntry) => void;
  onDeleteEntry: (entryId: string) => void;
  onJumpToChapter: (chapterId: string) => void;
  onJumpToMapPin: (wikiId: string) => void;
  startInEdit?: boolean;
}

export function WikiCardDrawer({
  entry,
  project,
  onClose,
  onOpenWiki,
  onSaveEntry,
  onDeleteEntry,
  onJumpToChapter,
  onJumpToMapPin,
  startInEdit = false,
}: WikiCardDrawerProps) {
  const [editing, setEditing] = useState(startInEdit);
  const [draft, setDraft] = useState<WikiEntry | null>(entry);
  const [newAttrKey, setNewAttrKey] = useState('');
  const [newAttrVal, setNewAttrVal] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setDraft(entry ? { ...entry, attributes: { ...entry.attributes } } : null);
    setEditing(startInEdit);
    setConfirmDelete(false);
  }, [entry?.id, startInEdit]);

  useEffect(() => {
    if (!entry) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [entry, onClose]);

  const relations = useMemo(() => {
    if (!entry) return { edges: [], backlinks: [], chapters: [], mapPin: undefined };
    const edges = project.edges.filter(
      (ed) => ed.fromId === entry.id || ed.toId === entry.id
    );
    const titleLower = entry.title.trim().toLowerCase();
    const backlinks = project.wiki.filter((other) => {
      if (other.id === entry.id) return false;
      const links = extractWikilinks(`${other.summary} ${other.body}`);
      return links.some((l) => l.toLowerCase() === titleLower);
    });
    const chapters = project.chapters.filter((ch) => {
      const links = extractWikilinks(ch.content);
      return (
        ch.linkedEntryIds.includes(entry.id) ||
        links.some((l) => l.toLowerCase() === titleLower)
      );
    });
    const mapPin = project.atlas.pins.find((p) => p.wikiId === entry.id);
    return { edges, backlinks, chapters, mapPin };
  }, [entry, project]);

  if (!entry || !draft) return null;

  const catInfo = WIKI_CATEGORIES[entry.category];

  const handleSave = () => {
    if (!draft.title.trim()) return;
    onSaveEntry({
      ...draft,
      title: draft.title.trim(),
      updatedAt: new Date().toISOString(),
    });
    setEditing(false);
  };

  const handleAddAttr = () => {
    const k = newAttrKey.trim();
    if (!k) return;
    setDraft({
      ...draft,
      attributes: { ...draft.attributes, [k]: newAttrVal.trim() },
    });
    setNewAttrKey('');
    setNewAttrVal('');
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end md:items-stretch md:justify-end bg-black/40 dark:bg-black/60"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Kartu Wiki: ${entry.title}`}
    >
      <aside
        className="flex max-h-[92dvh] md:max-h-full h-auto md:h-full w-full md:max-w-lg flex-col rounded-t-2xl md:rounded-t-none bg-[#FFFDF9] dark:bg-[#241C18] border-t md:border-t-0 md:border-l border-[#E4D7C8] dark:border-[#3A2E28] shadow-2xl overflow-hidden pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile drag handle */}
        <div className="md:hidden w-10 h-1 rounded-full bg-[#CBBBA8] dark:bg-[#4A3B32] mx-auto mt-2.5 shrink-0" />

        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#E4D7C8] dark:border-[#3A2E28] px-4 sm:px-6 py-3">
          <div className="flex items-center gap-2 text-xs text-[#6E6259] dark:text-[#B8A99B] min-w-0 truncate">
            <span className={`font-medium shrink-0 ${catInfo.textClass}`}>{catInfo.label}</span>
            {entry.dateLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums truncate">{entry.dateLabel}</span>
              </>
            )}
            {relations.mapPin && (
              <>
                <span aria-hidden="true" className="hidden sm:inline">·</span>
                <span className="hidden sm:inline">Terpetakan</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {!editing ? (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 text-xs font-medium text-[#2A1F1A] dark:text-[#F5ECE4] bg-[#F3EAE0] md:bg-transparent dark:bg-[#342822] md:dark:bg-transparent hover:bg-[#E7D8C9] dark:hover:bg-[#3E3028] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Ubah
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSave}
                className="min-h-[40px] px-4 py-1.5 text-xs font-medium text-white bg-[#8B3D27] hover:bg-[#73301E] dark:bg-[#B86A51] dark:hover:bg-[#A65A42] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Simpan
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup kartu wiki"
              className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] text-[#6E6259] hover:text-[#2A1F1A] dark:text-[#B8A99B] dark:hover:text-[#F5ECE4] hover:bg-[#F3EAE0] dark:hover:bg-[#342822] rounded-xl transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-6">
          {!editing ? (
            <>
              <div className="flex items-start gap-5">
                {entry.imageUrl && (
                  <div className="w-24 h-24 shrink-0 overflow-hidden rounded-xl border border-[#E4D7C8] dark:border-[#3A2E28] bg-[#EFE5D8] dark:bg-[#2E241E]">
                    <img
                      src={entry.imageUrl}
                      alt={entry.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-2xl font-semibold tracking-tight text-[#2A1F1A] dark:text-[#F5ECE4] text-balance">
                    {entry.title}
                  </h2>
                  {entry.subtitle && (
                    <p className="mt-1 text-sm text-[#6E6259] dark:text-[#B8A99B]">
                      {entry.subtitle}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
                    {relations.mapPin && (
                      <button
                        type="button"
                        onClick={() => {
                          onJumpToMapPin(entry.id);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1.5 font-medium text-[#8B3D27] hover:underline dark:text-[#DF977F] cursor-pointer"
                      >
                        <Compass className="w-3.5 h-3.5" />
                        Buka di Atlas
                      </button>
                    )}
                    {relations.chapters.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          onJumpToChapter(relations.chapters[0].id);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1.5 font-medium text-[#8B3D27] hover:underline dark:text-[#DF977F] cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        Buka di Atelier
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {entry.summary && (
                <p className="text-[15px] leading-relaxed text-[#3B2E26] dark:text-[#E2D4C8]">
                  {entry.summary}
                </p>
              )}

              {/* Structured Attributes */}
              {Object.entries(entry.attributes).some(([, v]) => v.trim()) && (
                <div className="border-t border-b border-[#E4D7C8] dark:border-[#3A2E28] divide-y divide-[#EFE5D8] dark:divide-[#342822]">
                  {Object.entries(entry.attributes)
                    .filter(([, v]) => v.trim())
                    .map(([key, value]) => (
                      <div key={key} className="grid grid-cols-3 gap-3 py-2.5 text-sm">
                        <dt className="text-[#6E6259] dark:text-[#B8A99B]">{key}</dt>
                        <dd className="col-span-2 text-[#2A1F1A] dark:text-[#F5ECE4] font-medium">
                          {value}
                        </dd>
                      </div>
                    ))}
                </div>
              )}

              {/* Main Lore Prose */}
              {entry.body && (
                <div>
                  <h3 className="text-xs font-semibold text-[#6E6259] dark:text-[#B8A99B] mb-3">
                    Catatan Lengkap
                  </h3>
                  <RichWikiText
                    text={entry.body}
                    wiki={project.wiki}
                    onOpenWiki={onOpenWiki}
                    className="text-[14.5px] text-[#3B2E26] dark:text-[#E2D4C8]"
                  />
                </div>
              )}

              {/* Connected Plot Edges */}
              {relations.edges.length > 0 && (
                <div className="pt-4 border-t border-[#E4D7C8] dark:border-[#3A2E28]">
                  <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6E6259] dark:text-[#B8A99B] mb-3">
                    <GitBranch className="w-3.5 h-3.5" />
                    Hubungan Alur ({relations.edges.length})
                  </h3>
                  <ul className="space-y-2">
                    {relations.edges.map((ed) => {
                      const isOutgoing = ed.fromId === entry.id;
                      const otherId = isOutgoing ? ed.toId : ed.fromId;
                      const other = project.wiki.find((w) => w.id === otherId);
                      if (!other) return null;
                      return (
                        <li
                          key={ed.id}
                          className="flex items-center justify-between gap-3 text-sm py-1"
                        >
                          <div className="min-w-0">
                            <span className="text-xs text-[#6E6259] dark:text-[#B8A99B]">
                              {isOutgoing
                                ? EDGE_RELATIONS[ed.relation].label
                                : `← ${EDGE_RELATIONS[ed.relation].label}`}
                              {ed.label ? ` · ${ed.label}` : ''}
                            </span>
                            <div>
                              <button
                                type="button"
                                onClick={() => onOpenWiki(other.id)}
                                className="font-medium text-[#2A1F1A] dark:text-[#F5ECE4] hover:text-[#8B3D27] dark:hover:text-[#DF977F] transition-colors cursor-pointer"
                              >
                                {other.title}
                              </button>
                            </div>
                          </div>
                          <span className="text-xs text-[#6E6259] dark:text-[#B8A99B] shrink-0">
                            {WIKI_CATEGORIES[other.category].label}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {/* Backlinks & Manuscript Chapters */}
              {(relations.backlinks.length > 0 || relations.chapters.length > 0) && (
                <div className="pt-4 border-t border-[#E4D7C8] dark:border-[#3A2E28] space-y-4">
                  {relations.chapters.length > 0 && (
                    <div>
                      <h3 className="text-xs font-semibold text-[#6E6259] dark:text-[#B8A99B] mb-2">
                        Muncul di Naskah Atelier
                      </h3>
                      <div className="space-y-1.5">
                        {relations.chapters.map((ch) => (
                          <button
                            key={ch.id}
                            type="button"
                            onClick={() => {
                              onJumpToChapter(ch.id);
                              onClose();
                            }}
                            className="flex w-full items-center justify-between text-left py-1.5 text-sm text-[#2A1F1A] dark:text-[#F5ECE4] hover:text-[#8B3D27] dark:hover:text-[#DF977F] transition-colors cursor-pointer"
                          >
                            <span className="truncate">{ch.title}</span>
                            <span className="text-xs font-mono tabular-nums text-[#6E6259] dark:text-[#B8A99B] shrink-0 ml-3">
                              Babak {ch.act}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {relations.backlinks.length > 0 && (
                    <div>
                      <h3 className="text-xs font-semibold text-[#6E6259] dark:text-[#B8A99B] mb-2">
                        Dirujuk di Entri Wiki
                      </h3>
                      <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-sm">
                        {relations.backlinks.map((bl, idx) => (
                          <React.Fragment key={bl.id}>
                            {idx > 0 && (
                              <span aria-hidden="true" className="text-[#B8A796]">
                                ·
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => onOpenWiki(bl.id)}
                              className="text-[#8B3D27] dark:text-[#DF977F] hover:underline cursor-pointer"
                            >
                              {bl.title}
                            </button>
                          </React.Fragment>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Subtle delete option */}
              <div className="pt-6 border-t border-[#E4D7C8] dark:border-[#3A2E28]">
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 text-xs text-[#6E6259] hover:text-[#A63A24] dark:text-[#B8A99B] dark:hover:text-[#E88D79] transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Hapus entri ini
                  </button>
                ) : (
                  <div className="flex items-center gap-3 text-xs">
                    <span className="text-[#A63A24] dark:text-[#E88D79]">
                      Hapus permanen dari perangkat ini?
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteEntry(entry.id);
                        onClose();
                      }}
                      className="px-3 py-1.5 bg-[#A63A24] text-white rounded-lg hover:bg-[#8E2F1D] cursor-pointer"
                    >
                      Ya, hapus
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="text-[#6E6259] dark:text-[#B8A99B] hover:underline cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            /* Edit Mode */
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#6E6259] dark:text-[#B8A99B] mb-1">
                  Judul Entri
                </label>
                <input
                  type="text"
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  className="w-full rounded-xl border border-[#DFD2C3] dark:border-[#44352C] bg-[#FBF6EE] dark:bg-[#1A1412] px-3 py-2.5 text-base md:text-sm text-[#2A1F1A] dark:text-[#F5ECE4] focus:outline-none focus:border-[#8B3D27] dark:focus:border-[#C47A63]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6E6259] dark:text-[#B8A99B] mb-1">
                    Kategori
                  </label>
                  <select
                    value={draft.category}
                    onChange={(e) => {
                      const nextCat = e.target.value as WikiCategory;
                      const merged = { ...draft.attributes };
                      for (const key of CATEGORY_ATTRIBUTE_TEMPLATES[nextCat]) {
                        if (!(key in merged)) merged[key] = '';
                      }
                      setDraft({ ...draft, category: nextCat, attributes: merged });
                    }}
                    className="w-full rounded-xl border border-[#DFD2C3] dark:border-[#44352C] bg-[#FBF6EE] dark:bg-[#1A1412] px-3 py-2.5 text-base md:text-sm text-[#2A1F1A] dark:text-[#F5ECE4] focus:outline-none focus:border-[#8B3D27]"
                  >
                    {(Object.keys(WIKI_CATEGORIES) as WikiCategory[]).map((cat) => (
                      <option key={cat} value={cat}>
                        {WIKI_CATEGORIES[cat].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6E6259] dark:text-[#B8A99B] mb-1">
                    Label Tanggal / Era
                  </label>
                  <input
                    type="text"
                    placeholder="cth. Thn 412"
                    value={draft.dateLabel ?? ''}
                    onChange={(e) => setDraft({ ...draft, dateLabel: e.target.value })}
                    className="w-full rounded-xl border border-[#DFD2C3] dark:border-[#44352C] bg-[#FBF6EE] dark:bg-[#1A1412] px-3 py-2.5 text-base md:text-sm text-[#2A1F1A] dark:text-[#F5ECE4] focus:outline-none focus:border-[#8B3D27]"
                  />
                </div>
              </div>

              {draft.category === 'event' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#6E6259] dark:text-[#B8A99B] mb-1">
                      Babak Linimasa
                    </label>
                    <select
                      value={draft.act ?? 1}
                      onChange={(e) =>
                        setDraft({ ...draft, act: Number(e.target.value) as 1 | 2 | 3 })
                      }
                      className="w-full rounded-xl border border-[#DFD2C3] dark:border-[#44352C] bg-[#FBF6EE] dark:bg-[#1A1412] px-3 py-2.5 text-base md:text-sm text-[#2A1F1A] dark:text-[#F5ECE4]"
                    >
                      <option value={1}>Babak I</option>
                      <option value={2}>Babak II</option>
                      <option value={3}>Babak III</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#6E6259] dark:text-[#B8A99B] mb-1">
                      Urutan Kejadian
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={draft.timelineOrder ?? 1}
                      onChange={(e) =>
                        setDraft({ ...draft, timelineOrder: Number(e.target.value) || 1 })
                      }
                      className="w-full rounded-xl border border-[#DFD2C3] dark:border-[#44352C] bg-[#FBF6EE] dark:bg-[#1A1412] px-3 py-2.5 text-base md:text-sm font-mono tabular-nums text-[#2A1F1A] dark:text-[#F5ECE4]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#6E6259] dark:text-[#B8A99B] mb-1">
                  Subjudul / Peran Singkat
                </label>
                <input
                  type="text"
                  value={draft.subtitle}
                  onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })}
                  className="w-full rounded-xl border border-[#DFD2C3] dark:border-[#44352C] bg-[#FBF6EE] dark:bg-[#1A1412] px-3 py-2.5 text-base md:text-sm text-[#2A1F1A] dark:text-[#F5ECE4] focus:outline-none focus:border-[#8B3D27]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#6E6259] dark:text-[#B8A99B] mb-1">
                  Ringkasan
                </label>
                <textarea
                  rows={2}
                  value={draft.summary}
                  onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
                  className="w-full rounded-xl border border-[#DFD2C3] dark:border-[#44352C] bg-[#FBF6EE] dark:bg-[#1A1412] px-3 py-2.5 text-base md:text-sm text-[#2A1F1A] dark:text-[#F5ECE4] focus:outline-none focus:border-[#8B3D27]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#6E6259] dark:text-[#B8A99B] mb-1">
                  Catatan Lengkap (gunakan [[Nama Entri]] untuk menautkan)
                </label>
                <textarea
                  rows={6}
                  value={draft.body}
                  onChange={(e) => setDraft({ ...draft, body: e.target.value })}
                  className="w-full rounded-xl border border-[#DFD2C3] dark:border-[#44352C] bg-[#FBF6EE] dark:bg-[#1A1412] px-3 py-2.5 text-base md:text-sm leading-relaxed text-[#2A1F1A] dark:text-[#F5ECE4] focus:outline-none focus:border-[#8B3D27]"
                />
              </div>

              <div className="pt-2 border-t border-[#E4D7C8] dark:border-[#3A2E28]">
                <label className="block text-xs font-medium text-[#6E6259] dark:text-[#B8A99B] mb-2">
                  Atribut Terstruktur
                </label>
                <div className="space-y-2">
                  {Object.entries(draft.attributes).map(([k, v]) => (
                    <div key={k} className="grid grid-cols-5 gap-2 items-center">
                      <span className="col-span-2 text-xs text-[#6E6259] dark:text-[#B8A99B] truncate">
                        {k}
                      </span>
                      <input
                        type="text"
                        value={v}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            attributes: { ...draft.attributes, [k]: e.target.value },
                          })
                        }
                        className="col-span-3 rounded-lg border border-[#DFD2C3] dark:border-[#44352C] bg-[#FBF6EE] dark:bg-[#1A1412] px-2.5 py-2 text-base md:text-xs text-[#2A1F1A] dark:text-[#F5ECE4]"
                      />
                    </div>
                  ))}
                  <div className="grid grid-cols-5 gap-2 pt-1">
                    <input
                      type="text"
                      placeholder="Atribut baru"
                      value={newAttrKey}
                      onChange={(e) => setNewAttrKey(e.target.value)}
                      className="col-span-2 rounded-lg border border-[#DFD2C3] dark:border-[#44352C] bg-[#FBF6EE] dark:bg-[#1A1412] px-2.5 py-2 text-base md:text-xs text-[#2A1F1A] dark:text-[#F5ECE4]"
                    />
                    <div className="col-span-3 flex gap-1.5">
                      <input
                        type="text"
                        placeholder="Nilai"
                        value={newAttrVal}
                        onChange={(e) => setNewAttrVal(e.target.value)}
                        className="flex-1 min-w-0 rounded-lg border border-[#DFD2C3] dark:border-[#44352C] bg-[#FBF6EE] dark:bg-[#1A1412] px-2.5 py-2 text-base md:text-xs text-[#2A1F1A] dark:text-[#F5ECE4]"
                      />
                      <button
                        type="button"
                        onClick={handleAddAttr}
                        aria-label="Tambah atribut"
                        className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg border border-[#DFD2C3] dark:border-[#44352C] text-[#6E6259] dark:text-[#B8A99B] hover:bg-[#F3EAE0] dark:hover:bg-[#342822] cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setDraft({ ...entry, attributes: { ...entry.attributes } });
                    setEditing(false);
                  }}
                  className="min-h-[42px] px-4 py-2 text-xs font-medium text-[#6E6259] dark:text-[#B8A99B] hover:text-[#2A1F1A] dark:hover:text-[#F5ECE4] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  className="min-h-[42px] px-5 py-2 text-xs font-medium text-white bg-[#8B3D27] hover:bg-[#73301E] dark:bg-[#B86A51] rounded-xl cursor-pointer"
                >
                  Simpan Perubahan
                </button>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
