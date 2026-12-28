import { useMemo, useRef, useState } from 'react';
import type { AppView, CustomTemplate, WikiEntry, WorldProject } from '../types';
import {
  ChevronDown,
  ChevronRight,
  Download,
  FilePlus2,
  LayoutGrid,
  Link2,
  List,
  Plus,
  Rows2,
  Search,
  Copy,
  Trash2,
  X,
} from 'lucide-react';
import { uid } from '../lib/labels';
import {
  createBlankSheetPages,
  createDefaultCharacterPages,
} from '../lib/storage';
import { EntrySheetEditor } from './EntrySheetEditor';
import { FlowNextBanner } from './FlowNextBanner';

interface CharactersViewProps {
  project: WorldProject;
  onOpenWiki: (entryId: string, edit?: boolean) => void;
  onCreateEntry: (entry: WikiEntry) => void;
  onSaveEntry: (entry: WikiEntry) => void;
  onDeleteEntry: (entryId: string) => void;
  onSaveTemplate: (tpl: CustomTemplate) => void;
  onDeleteTemplate: (tplId: string) => void;
  onJumpToChapter?: (chapterId: string) => void;
  onJumpToMapPin?: (wikiId: string) => void;
  onNavigate?: (view: AppView) => void;
}

export function CharactersView({
  project,
  onCreateEntry,
  onSaveEntry,
  onDeleteEntry,
  onSaveTemplate,
  onDeleteTemplate,
  onJumpToChapter,
  onJumpToMapPin,
  onNavigate,
}: CharactersViewProps) {
  const [subTab, setSubTab] = useState<'registry' | 'connections'>('registry');
  const [viewMode, setViewMode] = useState<'rows' | 'grid' | 'list'>('rows');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [showRoleMenu, setShowRoleMenu] = useState(false);
  const [showTemplatePicker, setShowTemplatePicker] = useState(false);
  const [editingEntry, setEditingEntry] = useState<WikiEntry | null>(null);
  const [connFilter, setConnFilter] = useState<'UTAMA' | 'SEMUA'>('SEMUA');
  const [showConnDrawer, setShowConnDrawer] = useState(false);
  const [connSelectedId, setConnSelectedId] = useState<string | null>(null);
  const [connectFromId, setConnectFromId] = useState<string | null>(null);
  const [pendingRel, setPendingRel] = useState<{ fromId: string; toId: string } | null>(null);
  const [relLabelDraft, setRelLabelDraft] = useState('Sekutu');

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const characters = useMemo(
    () => project.wiki.filter((w) => w.category === 'character'),
    [project.wiki]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return characters.filter((c) => {
      if (roleFilter !== 'ALL' && (c.role || 'Protagonis') !== roleFilter) {
        return false;
      }
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        (c.role || '').toLowerCase().includes(q) ||
        (c.tags || []).some((t) => t.toLowerCase().includes(q)) ||
        (c.summary || '').toLowerCase().includes(q)
      );
    });
  }, [characters, roleFilter, search]);

  const myTemplates = (project.customTemplates || []).filter(
    (t) => t.target === 'character'
  );

  const createCharacterFromPages = (pages: ReturnType<typeof createDefaultCharacterPages>) => {
    const entry: WikiEntry = {
      id: uid('w'),
      title: '',
      category: 'character',
      role: 'Protagonis',
      subtitle: 'Protagonis',
      summary: '',
      body: '',
      tags: [],
      aliases: [],
      attributes: {},
      sheetPages: pages,
      relationships: [],
      graphX: 280 + Math.random() * 240,
      graphY: 200 + Math.random() * 180,
      connX: 80 + (characters.length % 3) * 140,
      connY: 100 + Math.floor(characters.length / 3) * 110,
      updatedAt: new Date().toISOString(),
    };
    onCreateEntry(entry);
    setShowTemplatePicker(false);
    setEditingEntry(entry);
  };

  const handleExportConnectionsPng = () => {
    const width = 960;
    const height = 720;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#fcfaf7';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#dfd0c3';
    for (let y = 16; y < height; y += 20) {
      for (let x = 16; x < width; x += 20) {
        ctx.beginPath();
        ctx.arc(x, y, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const visibleChars =
      connFilter === 'UTAMA'
        ? characters.filter(
            (c) =>
              ['Protagonis', 'Antagonis', 'Mentor'].includes(c.role || '') ||
              (c.relationships || []).length > 0
          )
        : characters;

    // Draw relationship lines with labels
    ctx.strokeStyle = '#8B3D27';
    ctx.lineWidth = 2;
    visibleChars.forEach((c) => {
      const x1 = (c.connX ?? 100) + 70;
      const y1 = (c.connY ?? 100) + 28;
      (c.relationships || []).forEach((r) => {
        const t = visibleChars.find((w) => w.id === r.targetId);
        if (!t) return;
        const x2 = (t.connX ?? 260) + 70;
        const y2 = (t.connY ?? 220) + 28;
        ctx.beginPath();
        ctx.setLineDash([5, 4]);
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.setLineDash([]);
        if (r.label) {
          const mx = (x1 + x2) / 2;
          const my = (y1 + y2) / 2 - 5;
          ctx.fillStyle = '#fcfaf7';
          ctx.fillRect(mx - 28, my - 10, 56, 14);
          ctx.fillStyle = '#8b3d27';
          ctx.font = 'bold 10px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(r.label, mx, my);
          ctx.textAlign = 'left';
        }
      });
    });

    visibleChars.forEach((c) => {
      const x = c.connX ?? 100;
      const y = c.connY ?? 100;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#d7c6b6';
      ctx.lineWidth = 1.5;
      ctx.fillRect(x, y, 140, 56);
      ctx.strokeRect(x, y, 140, 56);
      ctx.fillStyle = '#2a1f1a';
      ctx.font = 'bold 14px Georgia, serif';
      ctx.fillText(c.title || 'Tokoh', x + 12, y + 26);
      ctx.fillStyle = '#8b3d27';
      ctx.font = '11px sans-serif';
      ctx.fillText(c.role || 'Karakter', x + 12, y + 44);
    });

    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `koneksi-karakter-${project.title.toLowerCase().replace(/\s+/g, '-')}.png`;
    a.click();
  };

  return (
    <main className="mx-auto max-w-5xl px-4 md:px-6 pt-3 pb-6">
      {/* Title */}
      <h1 className="font-display text-[30px] leading-tight font-bold text-[#2A1F1A] dark:text-[#F5ECE4] mb-4">
        Lembar Karakter
      </h1>

      {subTab === 'registry' ? (
        <>
          {/* Search + Dropdown Filter matching Screenshot 123107 */}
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
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowRoleMenu((v) => !v)}
                aria-label="Filter peran"
                title={roleFilter === 'ALL' ? 'Filter peran' : `Filter: ${roleFilter}`}
                className={`w-11 h-11 rounded-2xl border flex items-center justify-center cursor-pointer ${
                  roleFilter === 'ALL'
                    ? 'border-[#EAE0D5] dark:border-[#3A2E28] bg-white dark:bg-[#241C18] text-[#7D6F63]'
                    : 'border-[#8B3D27] bg-[#F5E9E3] dark:bg-[#34211B] text-[#8B3D27] dark:text-[#DF977F]'
                }`}
              >
                <ChevronDown className="w-4 h-4" />
              </button>
              {showRoleMenu && (
                <div className="absolute right-0 mt-1.5 w-44 rounded-xl border border-[#EAE0D5] dark:border-[#3A2E28] bg-white dark:bg-[#241C18] shadow-lg py-1 z-30">
                  {['ALL', 'Protagonis', 'Antagonis', 'Pendukung', 'Mentor'].map(
                    (r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => {
                          setRoleFilter(r);
                          setShowRoleMenu(false);
                        }}
                        className={`w-full text-left px-3.5 py-2 text-xs cursor-pointer ${
                          roleFilter === r
                            ? 'font-bold text-[#8B3D27] bg-[#F8EFEA] dark:bg-[#34211B]'
                            : 'text-[#5C4E43] dark:text-[#D9C9BC]'
                        }`}
                      >
                        {r === 'ALL' ? 'Semua Peran' : r}
                      </button>
                    )
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Registry / Connections segmented toggle + 3 view mode icons */}
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#EFE8DF] dark:border-[#2E231D] mb-5">
            <div className="inline-flex p-1 rounded-xl bg-[#F0ECE6] dark:bg-[#2A201C]">
              <button
                type="button"
                onClick={() => setSubTab('registry')}
                className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-white dark:bg-[#3A2D26] text-[#8B3D27] dark:text-[#DF977F] shadow-sm cursor-pointer"
              >
                Daftar
              </button>
              <button
                type="button"
                onClick={() => setSubTab('connections')}
                className="px-4 py-1.5 text-xs font-semibold rounded-lg text-[#8C7B6E] hover:text-[#2A1F1A] cursor-pointer"
              >
                Koneksi
              </button>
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

          {/* Dashed "+ New Character" Card OR Template Picker matching Screenshots 123107 & 123113 */}
          {!showTemplatePicker ? (
            <button
              type="button"
              onClick={() => setShowTemplatePicker(true)}
              className="w-full rounded-2xl border-2 border-dashed border-[#E6DCD1] dark:border-[#3E312B] bg-[#FCF9F5] dark:bg-[#211A16] px-6 py-8 flex items-center justify-center gap-4 hover:border-[#C47A63] transition-colors cursor-pointer mb-5"
            >
              <span className="w-12 h-12 rounded-full bg-[#EFE7DF] dark:bg-[#30241F] text-[#B89882] flex items-center justify-center shadow-inner">
                <Plus className="w-5 h-5" />
              </span>
              <span className="font-display text-lg text-[#C4B8AC] dark:text-[#8E7D70]">
                Tokoh Baru
              </span>
            </button>
          ) : (
            <div className="relative rounded-2xl border-2 border-dashed border-[#D3B6A6] dark:border-[#5C4034] bg-[#FFFDFA] dark:bg-[#211A16] p-5 mb-5">
              <button
                type="button"
                aria-label="Tutup pemilih templat"
                onClick={() => setShowTemplatePicker(false)}
                className="absolute right-3 top-3 p-1.5 text-[#A99A8D] hover:text-[#2A1F1A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="grid grid-cols-2 gap-3.5 mb-5 mt-2">
                <button
                  type="button"
                  onClick={() => createCharacterFromPages(createBlankSheetPages())}
                  className="rounded-2xl border-2 border-dashed border-[#DFD5CA] dark:border-[#3E312B] bg-white dark:bg-[#261D18] py-7 px-4 flex flex-col items-center justify-center gap-3 hover:border-[#8B3D27] transition-colors cursor-pointer"
                >
                  <span className="w-12 h-12 rounded-full bg-[#F7F3EE] dark:bg-[#332721] text-[#8E7D70] flex items-center justify-center shadow-sm">
                    <FilePlus2 className="w-5 h-5" />
                  </span>
                  <span className="font-display text-sm text-[#7D6F63] dark:text-[#C4B5A7]">
                    Kosong
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    createCharacterFromPages(createDefaultCharacterPages())
                  }
                  className="rounded-2xl border-2 border-dashed border-[#D7B5A5] dark:border-[#5E3F33] bg-white dark:bg-[#261D18] py-7 px-4 flex flex-col items-center justify-center gap-3 hover:border-[#8B3D27] transition-colors cursor-pointer"
                >
                  <span className="w-12 h-12 rounded-full bg-[#F7F3EE] dark:bg-[#332721] text-[#8E7D70] flex items-center justify-center shadow-sm">
                    <Copy className="w-5 h-5" />
                  </span>
                  <span className="font-display text-sm text-[#7D6F63] dark:text-[#C4B5A7]">
                    Templat Bawaan
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-3 mb-3">
                <span className="flex-1 h-px bg-[#EFE6DC] dark:bg-[#342822]" />
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#B8A596]">
                  Templat Saya
                </span>
                <span className="flex-1 h-px bg-[#EFE6DC] dark:bg-[#342822]" />
              </div>

              {myTemplates.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#DFD5CA] dark:border-[#3E312B] bg-[#FAF6F0] dark:bg-[#1E1714] px-4 py-5 text-center">
                  <p className="font-display italic text-xs text-[#8E7D70] dark:text-[#B5A598] leading-relaxed">
                    Simpan struktur lembar favorit Anda lewat ikon jam di editor
                    karakter untuk digunakan kembali kapan saja secara gratis.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {myTemplates.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#E6D9CC] dark:border-[#3A2E28] bg-white dark:bg-[#261D18] px-3.5 py-2.5"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          createCharacterFromPages(structuredClone(tpl.pages))
                        }
                        className="text-left flex-1 min-w-0 cursor-pointer"
                      >
                        <div className="font-display text-sm font-semibold text-[#2A1F1A] dark:text-[#F5ECE4] truncate">
                          {tpl.name}
                        </div>
                        <div className="text-[11px] text-[#9C8B7D]">
                          {tpl.pages.length} halaman
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTemplate(tpl.id)}
                        className="p-1 text-[#CBBBA8] hover:text-[#A63A24] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Character List */}
          {filtered.length > 0 && (
            <div
              className={
                viewMode === 'grid'
                  ? 'grid grid-cols-2 gap-3'
                  : viewMode === 'list'
                  ? 'divide-y divide-[#EFE8DF] dark:divide-[#2E231D] rounded-2xl border border-[#EAE0D5] dark:border-[#3A2E28] bg-white dark:bg-[#241C18]'
                  : 'space-y-3'
              }
            >
              {filtered.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setEditingEntry(ch)}
                  className={`w-full text-left transition-colors cursor-pointer ${
                    viewMode === 'list'
                      ? 'px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#FAF6F0] dark:hover:bg-[#2D231E]'
                      : 'rounded-2xl border border-[#EAE0D5] dark:border-[#3A2E28] bg-white dark:bg-[#241C18] p-4 hover:border-[#C47A63]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#8B3D27] dark:text-[#DF977F]">
                      {ch.role || 'Karakter'}
                      {ch.group ? ` · ${ch.group}` : ''}
                    </div>
                    <h2 className="font-display text-lg font-semibold text-[#2A1F1A] dark:text-[#F5ECE4] truncate mt-0.5">
                      {ch.title || 'Tokoh Tanpa Nama'}
                    </h2>
                    {viewMode !== 'list' && ch.summary && (
                      <p className="text-xs text-[#7D6F63] dark:text-[#B5A598] line-clamp-2 mt-1">
                        {ch.summary}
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
        </>
      ) : (
        /* Connections Tab matching Screenshot 123214 */
        <div>
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="inline-flex p-1 rounded-xl bg-[#F0ECE6] dark:bg-[#2A201C]">
              <button
                type="button"
                onClick={() => setSubTab('registry')}
                className="px-4 py-1.5 text-xs font-semibold rounded-lg text-[#8C7B6E] hover:text-[#2A1F1A] cursor-pointer"
              >
                Daftar
              </button>
              <button
                type="button"
                onClick={() => setSubTab('connections')}
                className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-white dark:bg-[#3A2D26] text-[#8B3D27] dark:text-[#DF977F] shadow-sm cursor-pointer"
              >
                Koneksi
              </button>
            </div>

            <div className="flex items-center gap-2">
              {connectFromId && (
                <button
                  type="button"
                  onClick={() => setConnectFromId(null)}
                  className="px-3 py-2 rounded-xl border border-[#8B3D27] text-[#8B3D27] text-[11px] font-semibold cursor-pointer"
                >
                  Batal Hubung
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  setConnFilter((f) => (f === 'UTAMA' ? 'SEMUA' : 'UTAMA'))
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#8B3D27] text-white text-[11px] font-bold uppercase tracking-wider cursor-pointer"
              >
                {connFilter}
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {connectFromId && (
            <div className="mb-3 rounded-xl bg-[#F8EFEA] dark:bg-[#34211B] border border-[#DFB5A5] dark:border-[#5C3A2F] px-3.5 py-2 text-xs text-[#8B3D27] dark:text-[#DF977F] font-medium">
              Ketuk tokoh tujuan untuk menghubungkan relasi dari{' '}
              <strong>
                {characters.find((c) => c.id === connectFromId)?.title || 'Tokoh'}
              </strong>
              .
            </div>
          )}

          <div
            ref={canvasRef}
            className="relative dot-grid-canvas rounded-3xl border border-[#EFE6DC] dark:border-[#342822] min-h-[calc(100dvh-260px)] overflow-auto touch-none"
            onClick={() => {
              setConnSelectedId(null);
            }}
            onPointerMove={(e) => {
              if (!dragRef.current) return;
              const dx = e.clientX - dragRef.current.startX;
              const dy = e.clientY - dragRef.current.startY;
              const target = characters.find((c) => c.id === dragRef.current?.id);
              if (!target) return;
              onSaveEntry({
                ...target,
                connX: Math.max(8, dragRef.current.origX + dx),
                connY: Math.max(8, dragRef.current.origY + dy),
              });
            }}
            onPointerUp={() => {
              dragRef.current = null;
            }}
          >
            {(() => {
              const visibleChars =
                connFilter === 'UTAMA'
                  ? characters.filter(
                      (c) =>
                        ['Protagonis', 'Antagonis', 'Mentor'].includes(c.role || '') ||
                        (c.relationships || []).length > 0
                    )
                  : characters;

              const selectedChar = visibleChars.find((c) => c.id === connSelectedId);

              if (visibleChars.length === 0) {
                return (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
                    <div className="max-w-xs text-center rounded-2xl border border-dashed border-[#D8C5B6] dark:border-[#4A3830] bg-[#FFFDF9]/90 dark:bg-[#241C18]/90 px-5 py-6">
                      <p className="font-display text-base font-semibold text-[#2A1F1A] dark:text-[#F5ECE4]">
                        Peta Relasi Tokoh
                      </p>
                      <p className="text-xs text-[#8C7B6E] dark:text-[#B5A598] mt-1 leading-relaxed">
                        {connFilter === 'UTAMA' && characters.length > 0
                          ? 'Belum ada tokoh berstatus Utama atau berelasi. Ketuk UTAMA untuk ganti ke SEMUA.'
                          : 'Buat minimal 2 tokoh di tab Daftar, lalu hubungkan relasinya di kanvas ini.'}
                      </p>
                    </div>
                  </div>
                );
              }

              return (
                <>
                  {/* Relationship Lines */}
                  <svg className="absolute inset-0 w-full h-full min-w-[640px] min-h-[520px] pointer-events-none">
                    {visibleChars.map((c) =>
                      (c.relationships || []).map((rel) => {
                        const t = visibleChars.find((w) => w.id === rel.targetId);
                        if (!t) return null;
                        const x1 = (c.connX ?? 80) + 72;
                        const y1 = (c.connY ?? 80) + 28;
                        const x2 = (t.connX ?? 200) + 72;
                        const y2 = (t.connY ?? 200) + 28;
                        return (
                          <g key={rel.id}>
                            <line
                              x1={x1}
                              y1={y1}
                              x2={x2}
                              y2={y2}
                              stroke="#8B3D27"
                              strokeWidth="1.8"
                              strokeDasharray="5 4"
                            />
                            {rel.label && (
                              <text
                                x={(x1 + x2) / 2}
                                y={(y1 + y2) / 2 - 4}
                                textAnchor="middle"
                                fontSize="10"
                                fontWeight="600"
                                fill="#8B3D27"
                              >
                                {rel.label}
                              </text>
                            )}
                          </g>
                        );
                      })
                    )}
                  </svg>

                  {/* Draggable Character Nodes */}
                  {visibleChars.map((c, idx) => {
                    const x = c.connX ?? 64 + (idx % 2) * 150;
                    const y = c.connY ?? 64 + Math.floor(idx / 2) * 100;
                    const isSel = connSelectedId === c.id;
                    const isSrc = connectFromId === c.id;
                    return (
                      <div
                        key={c.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (connectFromId && connectFromId !== c.id) {
                            setRelLabelDraft('Sekutu');
                            setPendingRel({ fromId: connectFromId, toId: c.id });
                            setConnectFromId(null);
                          } else {
                            setConnSelectedId(c.id);
                          }
                        }}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          dragRef.current = {
                            id: c.id,
                            startX: e.clientX,
                            startY: e.clientY,
                            origX: x,
                            origY: y,
                          };
                        }}
                        onDoubleClick={() => setEditingEntry(c)}
                        style={{ left: x, top: y }}
                        className={`absolute w-36 rounded-xl border bg-white dark:bg-[#261D18] px-3 py-2.5 shadow-sm cursor-grab active:cursor-grabbing select-none ${
                          isSrc
                            ? 'border-[#8B3D27] ring-2 ring-[#DF977F]'
                            : isSel
                            ? 'border-[#8B3D27] shadow-md z-10'
                            : 'border-[#DFCBB9] dark:border-[#4A3B32]'
                        }`}
                      >
                        <div className="font-display text-sm font-semibold text-[#2A1F1A] dark:text-[#F5ECE4] truncate">
                          {c.title || 'Tokoh'}
                        </div>
                        <div className="text-[10px] font-medium text-[#8B3D27] dark:text-[#DF977F] truncate">
                          {c.role || 'Karakter'}
                          {(c.relationships || []).length > 0
                            ? ` · ${(c.relationships || []).length}`
                            : ''}
                        </div>
                      </div>
                    );
                  })}

                  {/* Selected Node Action Bar (mobile-friendly!) */}
                  {selectedChar && !connectFromId && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="fixed sm:absolute bottom-24 sm:bottom-3.5 left-3.5 right-16 sm:right-auto z-30 flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#E4D7C8] dark:border-[#3A2E28] bg-white/95 dark:bg-[#241C18]/95 px-3 py-2 shadow-lg"
                    >
                      <span className="text-xs font-semibold text-[#2A1F1A] dark:text-[#F5ECE4] truncate max-w-[120px] mr-1">
                        {selectedChar.title || 'Tokoh'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setConnectFromId(selectedChar.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#8B3D27] text-white text-[11px] font-semibold cursor-pointer"
                      >
                        <Link2 className="w-3 h-3" />
                        Hubungkan
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingEntry(selectedChar)}
                        className="px-2.5 py-1.5 rounded-lg border border-[#EAE0D5] dark:border-[#3A2E28] text-[11px] font-medium text-[#5C4E43] dark:text-[#D9C9BC] cursor-pointer"
                      >
                        Buka
                      </button>
                      {(selectedChar.relationships || []).length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            onSaveEntry({ ...selectedChar, relationships: [] })
                          }
                          aria-label="Hapus semua relasi tokoh ini"
                          title="Hapus semua garis dari tokoh ini"
                          className="p-1.5 rounded-lg text-[#A63A24] hover:bg-[#FDECEC] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </>
              );
            })()}

            {/* Left Chevron Drawer Trigger matching Screenshot 123214 */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowConnDrawer((v) => !v);
              }}
              aria-label="Daftar tokoh"
              className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-14 rounded-full bg-white dark:bg-[#2A201B] border border-[#EAE0D5] dark:border-[#3A2E28] shadow-sm flex items-center justify-center text-[#8B3D27] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            {showConnDrawer && (
              <div className="absolute left-12 top-1/2 -translate-y-1/2 w-56 max-h-64 overflow-y-auto rounded-2xl border border-[#EAE0D5] dark:border-[#3A2E28] bg-white dark:bg-[#241C18] shadow-lg p-3 z-20 space-y-1.5">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#8C7B6E]">
                    Tokoh ({characters.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowConnDrawer(false)}
                    className="p-0.5 text-[#9C8B7D] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                {characters.length === 0 ? (
                  <p className="text-xs text-[#9C8B7D] italic py-2">
                    Belum ada tokoh. Tambahkan di tab Daftar.
                  </p>
                ) : (
                  characters.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setEditingEntry(c);
                        setShowConnDrawer(false);
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#F8EFEA] dark:hover:bg-[#34211B] text-xs font-medium text-[#2A1F1A] dark:text-[#F5ECE4] cursor-pointer"
                    >
                      {c.title || 'Tokoh Tanpa Nama'}
                    </button>
                  ))
                )}
              </div>
            )}

            {/* Bottom-Right Terracotta Download PNG button */}
            <button
              type="button"
              onClick={handleExportConnectionsPng}
              aria-label="Unduh peta koneksi PNG"
              title="Unduh PNG"
              className="absolute right-3.5 bottom-3.5 w-11 h-11 rounded-xl bg-[#8B3D27] hover:bg-[#73301E] text-white shadow-md flex items-center justify-center cursor-pointer"
            >
              <Download className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {onNavigate && (
        <FlowNextBanner
          stepLabel="Langkah 2 → 3"
          hint="Sudah membuat tokoh utama? Lanjut catat lokasi, faksi, dan aturan dunia di Wiki."
          ctaLabel="Lanjut ke Wiki"
          onAction={() => onNavigate('wiki')}
        />
      )}

      {/* Quick Connect Relationship Modal */}
      {pendingRel && (
        <div
          className="fixed inset-0 z-[70] bg-[#2A1F1A]/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setPendingRel(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-[#FFFDF9] dark:bg-[#241C18] border border-[#E4D7C8] dark:border-[#3A2E28] p-5 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] space-y-3"
          >
            <h2 className="font-display text-lg font-semibold text-[#2A1F1A] dark:text-[#F5ECE4]">
              Jenis Hubungan
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {['Sekutu', 'Rival', 'Keluarga', 'Kekasih', 'Guru', 'Musuh', 'Sahabat'].map(
                (preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setRelLabelDraft(preset)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                      relLabelDraft === preset
                        ? 'border-[#8B3D27] bg-[#F5E9E3] text-[#8B3D27]'
                        : 'border-[#EAE0D5] dark:border-[#3A2E28] text-[#6E6259] dark:text-[#C4B5A7]'
                    }`}
                  >
                    {preset}
                  </button>
                )
              )}
            </div>
            <input
              value={relLabelDraft}
              onChange={(e) => setRelLabelDraft(e.target.value)}
              placeholder="Label hubungan kustom..."
              className="w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-[#DFD2C3] dark:border-[#3A2E28] bg-[#FBF6EE] dark:bg-[#1A1412] focus:outline-none focus:border-[#8B3D27]"
            />
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingRel(null)}
                className="px-3.5 py-2 text-xs text-[#6E6259] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  const src = characters.find((c) => c.id === pendingRel.fromId);
                  if (src) {
                    const existing = src.relationships || [];
                    onSaveEntry({
                      ...src,
                      relationships: [
                        ...existing,
                        {
                          id: uid('rel'),
                          targetId: pendingRel.toId,
                          label: relLabelDraft.trim() || 'Relasi',
                        },
                      ],
                    });
                  }
                  setPendingRel(null);
                }}
                className="px-4 py-2 rounded-xl bg-[#8B3D27] text-white text-xs font-semibold cursor-pointer"
              >
                Simpan Relasi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full Multi-Page Character Sheet Editor */}
      {editingEntry && (
        <EntrySheetEditor
          mode="character"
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
