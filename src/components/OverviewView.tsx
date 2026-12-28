import { useState } from 'react';
import type { AppView, WorldProject } from '../types';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  FileText,
  Image as ImageIcon,
  Pencil,
  Swords,
  X,
} from 'lucide-react';
import { WIKI_CATEGORIES, countWords } from '../lib/labels';

interface OverviewViewProps {
  project: WorldProject;
  onNavigate: (view: AppView) => void;
  onOpenWiki: (entryId: string) => void;
  onOpenChapter: (chapterId: string) => void;
  onUpdateProjectMeta: (patch: Partial<WorldProject>) => void;
  onOpenSettings: () => void;
}

export function OverviewView({
  project,
  onNavigate,
  onOpenWiki,
  onUpdateProjectMeta,
  onOpenSettings,
}: OverviewViewProps) {
  const [editingMeta, setEditingMeta] = useState(false);
  const [editingBoard, setEditingBoard] = useState(false);
  const [showRoadmap, setShowRoadmap] = useState(true);
  const [titleDraft, setTitleDraft] = useState(project.title);
  const [subtitleDraft, setSubtitleDraft] = useState(project.subtitle);
  const [genreDraft, setGenreDraft] = useState(project.genre);

  const boardMode = project.worldBoardMode || 'classic';
  const pinnedIds = project.worldBoardIds || [];
  const pinnedEntries = pinnedIds
    .map((id) => project.wiki.find((w) => w.id === id))
    .filter((w): w is NonNullable<typeof w> => Boolean(w));

  const charCount = project.wiki.filter((w) => w.category === 'character').length;
  const wikiCount = project.wiki.filter(
    (w) => w.category !== 'character' && w.category !== 'event'
  ).length;
  const eventCount = project.wiki.filter((w) => w.category === 'event').length;
  const chapterCount = project.chapters.length;
  const totalWords = project.chapters.reduce(
    (sum, c) => sum + countWords(c.content),
    0
  );
  const pinCount = project.atlas.pins.length;
  const quickIdeaCount = (project.quickNotes || []).length;

  const openMetaEditor = () => {
    setTitleDraft(project.title);
    setSubtitleDraft(project.subtitle);
    setGenreDraft(project.genre);
    setEditingMeta(true);
  };

  const flowSteps: {
    num: number;
    title: string;
    desc: string;
    stat: string;
    done: boolean;
    optional?: boolean;
    cta: string;
    action: () => void;
  }[] = [
    {
      num: 1,
      title: 'Konsep & Sinopsis',
      desc: 'Tulis gambaran singkat duniamu atau simpan ide awal.',
      stat: project.subtitle.trim()
        ? 'Terisi'
        : quickIdeaCount > 0
        ? `${quickIdeaCount} ide`
        : 'Belum',
      done: Boolean(project.subtitle.trim()) || quickIdeaCount > 0,
      cta: 'Isi Deskripsi',
      action: openMetaEditor,
    },
    {
      num: 2,
      title: 'Buat Tokoh',
      desc: 'Tambahkan karakter utama, sifat, dan relasinya.',
      stat: `${charCount} tokoh`,
      done: charCount > 0,
      cta: 'Buka Tokoh',
      action: () => onNavigate('characters'),
    },
    {
      num: 3,
      title: 'Bangun Wiki Dunia',
      desc: 'Catat lokasi, faksi, sejarah, atau aturan cerita.',
      stat: `${wikiCount} catatan`,
      done: wikiCount > 0,
      cta: 'Buka Wiki',
      action: () => onNavigate('wiki'),
    },
    {
      num: 4,
      title: 'Susun Alur & Plot',
      desc: 'Buat peristiwa Babak I–III lalu ketuk "Jadikan Bab".',
      stat: `${eventCount} peristiwa`,
      done: eventCount > 0,
      cta: 'Buka Alur',
      action: () => onNavigate('plot'),
    },
    {
      num: 5,
      title: 'Tulis Bab (Atelier)',
      desc: 'Mulai menulis naskah sambil membuka Referensi & [[tautan]].',
      stat: chapterCount > 0 ? `${chapterCount} bab · ${totalWords} kata` : '0 bab',
      done: chapterCount > 0 && totalWords > 0,
      cta: 'Buka Atelier',
      action: () => onNavigate('atelier'),
    },
    {
      num: 6,
      title: 'Peta Dunia (Atlas)',
      desc: 'Opsional: lukis peta, pasang pin wiki, ukur hari perjalanan.',
      stat: `${pinCount} pin`,
      done: pinCount > 0,
      optional: true,
      cta: 'Buka Atlas',
      action: () => onNavigate('atlas'),
    },
  ];

  const completedCoreCount = flowSteps.filter((s) => !s.optional && s.done).length;
  const nextStepIndex = flowSteps.findIndex((s) => !s.done);
  const nextStep = nextStepIndex >= 0 ? flowSteps[nextStepIndex] : null;

  const saveMeta = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProjectMeta({
      title: titleDraft.trim() || 'Saga Tanpa Judul · Vol. I',
      subtitle: subtitleDraft.trim(),
      genre: genreDraft.trim() || 'Fantasi',
    });
    setEditingMeta(false);
  };

  const togglePinOnBoard = (id: string) => {
    const exists = pinnedIds.includes(id);
    onUpdateProjectMeta({
      worldBoardIds: exists
        ? pinnedIds.filter((x) => x !== id)
        : [...pinnedIds, id],
    });
  };

  return (
    <main className="mx-auto max-w-3xl px-5 md:px-8 pt-4 pb-10">
      {/* Top Genre Chip + Edit + Settings Row matching Screenshot 123100 */}
      <div className="flex items-center gap-2 mb-4">
        <button
          type="button"
          onClick={() => {
            setTitleDraft(project.title);
            setSubtitleDraft(project.subtitle);
            setGenreDraft(project.genre);
            setEditingMeta(true);
          }}
          className="px-3.5 py-1.5 rounded-lg bg-[#8B3D27] hover:bg-[#73301E] text-white text-[11px] font-bold uppercase tracking-[0.08em] transition-colors cursor-pointer"
        >
          {project.genre || 'Fantasi'}
        </button>
        <button
          type="button"
          onClick={() => {
            setTitleDraft(project.title);
            setSubtitleDraft(project.subtitle);
            setGenreDraft(project.genre);
            setEditingMeta(true);
          }}
          aria-label="Edit judul dan deskripsi"
          className="w-8 h-8 rounded-lg border border-[#E7DCD0] dark:border-[#3A2E28] bg-white dark:bg-[#241C18] text-[#5C4E43] dark:text-[#C4B5A7] flex items-center justify-center hover:border-[#8B3D27] transition-colors cursor-pointer"
        >
          <Pencil className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Pengaturan proyek & hapus data"
          title="Pengaturan"
          className="w-8 h-8 rounded-lg bg-[#8B3D27] hover:bg-[#73301E] text-white flex items-center justify-center transition-colors cursor-pointer"
        >
          <Swords className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Giant Serif Uppercase Title */}
      <h1 className="font-display text-[32px] sm:text-[40px] leading-[1.05] font-bold uppercase tracking-tight text-[#2A1F1A] dark:text-[#F5ECE4] text-balance">
        {project.title}
      </h1>

      {/* Italic muted description prompt */}
      <button
        type="button"
        onClick={openMetaEditor}
        className="mt-2.5 text-left font-display italic text-base text-[#A89A8E] dark:text-[#8E7D70] hover:text-[#6E6259] transition-colors cursor-pointer block"
      >
        {project.subtitle || 'Deskripsikan duniamu...'}
      </button>

      {/* Guided Step-by-Step Story Flow Roadmap */}
      <section
        aria-label="Alur Membuat Cerita"
        className="mt-6 rounded-2xl border border-[#E7DCD0] dark:border-[#3A2E28] bg-[#FAF5EE] dark:bg-[#221A16] overflow-hidden"
      >
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <button
            type="button"
            onClick={() => setShowRoadmap((v) => !v)}
            className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
          >
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-[#8B3D27] text-white text-[11px] font-bold tabular-nums shrink-0">
              {completedCoreCount}/5
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-sm font-bold text-[#2A1F1A] dark:text-[#F5ECE4] truncate">
                Alur Membuat Cerita
              </h2>
              <p className="text-[11px] text-[#8C7B6E] dark:text-[#B5A598] truncate">
                {nextStep
                  ? `Berikutnya: ${nextStep.num}. ${nextStep.title}`
                  : 'Semua langkah utama selesai! Lanjutkan menulis.'}
              </p>
            </div>
            {showRoadmap ? (
              <ChevronUp className="w-4 h-4 text-[#8C7B6E] shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#8C7B6E] shrink-0" />
            )}
          </button>

          {nextStep && (
            <button
              type="button"
              onClick={nextStep.action}
              className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#8B3D27] hover:bg-[#73301E] text-white text-[11px] font-semibold transition-colors cursor-pointer"
            >
              <span className="hidden sm:inline">{nextStep.cta}</span>
              <span className="sm:hidden">Lanjut</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Progress bar */}
        <div className="h-1 w-full bg-[#ECE2D6] dark:bg-[#312620]">
          <div
            className="h-full bg-[#8B3D27] dark:bg-[#C47A63] transition-all duration-300"
            style={{ width: `${Math.round((completedCoreCount / 5) * 100)}%` }}
          />
        </div>

        {showRoadmap && (
          <ol className="divide-y divide-[#EDE4D9] dark:divide-[#30241E]">
            {flowSteps.map((step, idx) => {
              const isNext = idx === nextStepIndex;
              return (
                <li key={step.num}>
                  <button
                    type="button"
                    onClick={step.action}
                    className={`w-full px-4 py-3 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                      isNext
                        ? 'bg-[#FFFDF9] dark:bg-[#2B201B]'
                        : 'hover:bg-[#F4ECE1]/70 dark:hover:bg-[#281E1A]'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                        step.done
                          ? 'bg-[#2E6B4E] text-white'
                          : isNext
                          ? 'bg-[#8B3D27] text-white'
                          : 'border border-[#D3C4B4] dark:border-[#4A3B32] text-[#8C7B6E]'
                      }`}
                    >
                      {step.done ? <Check className="w-3.5 h-3.5" /> : step.num}
                    </span>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-sm font-semibold truncate ${
                            step.done
                              ? 'text-[#6E6259] dark:text-[#B5A598]'
                              : 'text-[#2A1F1A] dark:text-[#F5ECE4]'
                          }`}
                        >
                          {step.title}
                        </span>
                        {isNext && (
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#8B3D27] dark:text-[#DF977F] shrink-0">
                            Berikutnya
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#8C7B6E] dark:text-[#9E8F82] line-clamp-1">
                        {step.desc}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[11px] font-mono tabular-nums text-[#8C7B6E] hidden sm:inline">
                        {step.stat}
                      </span>
                      <ArrowRight
                        className={`w-3.5 h-3.5 ${
                          isNext ? 'text-[#8B3D27] dark:text-[#DF977F]' : 'text-[#CBBBA8]'
                        }`}
                      />
                    </div>
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {/* Photo / Classic segmented toggle + pencil button */}
      <div className="mt-6 mb-5 flex items-center justify-end gap-2">
        <div className="inline-flex items-center p-1 rounded-xl bg-[#EFECE7] dark:bg-[#2A201C]">
          <button
            type="button"
            onClick={() => onUpdateProjectMeta({ worldBoardMode: 'photo' })}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              boardMode === 'photo'
                ? 'bg-white dark:bg-[#3A2D26] text-[#8B3D27] dark:text-[#DF977F] shadow-sm'
                : 'text-[#8C7B6E] hover:text-[#2A1F1A]'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            Foto
          </button>
          <button
            type="button"
            onClick={() => onUpdateProjectMeta({ worldBoardMode: 'classic' })}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              boardMode === 'classic'
                ? 'bg-white dark:bg-[#3A2D26] text-[#8B3D27] dark:text-[#DF977F] shadow-sm'
                : 'text-[#8C7B6E] hover:text-[#2A1F1A]'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Klasik
          </button>
        </div>

        <button
          type="button"
          onClick={() => setEditingBoard(true)}
          aria-label="Edit papan dunia"
          className="w-9 h-9 rounded-xl border border-[#E7DCD0] dark:border-[#3A2E28] bg-white dark:bg-[#241C18] text-[#5C4E43] dark:text-[#C4B5A7] flex items-center justify-center hover:border-[#8B3D27] transition-colors cursor-pointer"
        >
          <Pencil className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* World Board */}
      {pinnedEntries.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-[#DFD5CA] dark:border-[#3E312B] bg-[#F7F4EF]/70 dark:bg-[#211A16] px-6 py-16 text-center flex flex-col items-center justify-center min-h-[240px]">
          <p className="font-display italic text-base text-[#9D8F83] dark:text-[#8E7D70] max-w-xs leading-relaxed">
            Belum ada item yang disematkan ke papan dunia.
          </p>
          <button
            type="button"
            onClick={() => setEditingBoard(true)}
            className="mt-6 px-6 py-2.5 rounded-xl bg-[#EAE1D8] hover:bg-[#DFD2C5] dark:bg-[#352923] dark:hover:bg-[#44352D] text-[#8B3D27] dark:text-[#DF977F] text-[11px] font-bold uppercase tracking-[0.09em] transition-colors cursor-pointer"
          >
            Mulai Mengedit
          </button>
        </div>
      ) : (
        <div
          className={`grid gap-3.5 ${
            boardMode === 'photo' ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'
          }`}
        >
          {pinnedEntries.map((entry) => {
            const cat = WIKI_CATEGORIES[entry.category];
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => onOpenWiki(entry.id)}
                className="text-left rounded-2xl border border-[#E7DCD0] dark:border-[#3A2E28] bg-white dark:bg-[#241C18] overflow-hidden hover:border-[#C47A63] transition-colors cursor-pointer"
              >
                {boardMode === 'photo' && entry.imageUrl ? (
                  <div className="aspect-[4/3] bg-[#F3ECE3] dark:bg-[#2D231E] overflow-hidden">
                    <img
                      src={entry.imageUrl}
                      alt={entry.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : null}
                <div className="p-4">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#9C8B7D]">
                    {cat.label}
                  </div>
                  <h2 className="font-display text-base font-semibold text-[#2A1F1A] dark:text-[#F5ECE4] mt-0.5 truncate">
                    {entry.title}
                  </h2>
                  {entry.summary && (
                    <p className="text-xs text-[#7D6F63] dark:text-[#B5A598] mt-1 line-clamp-2">
                      {entry.summary}
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Edit Metadata Modal */}
      {editingMeta && (
        <div
          className="fixed inset-0 z-[70] bg-[#2A1F1A]/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setEditingMeta(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-[#FFFDF9] dark:bg-[#241C18] border border-[#E4D7C8] dark:border-[#3A2E28] p-6 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))]"
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-xl font-semibold text-[#2A1F1A] dark:text-[#F5ECE4]">
                Edit Info Dunia
              </h2>
              <button
                type="button"
                onClick={() => setEditingMeta(false)}
                className="p-2 text-[#7D6F63] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={saveMeta} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#8C7B6E] mb-1">
                  Judul Dunia / Novel
                </label>
                <input
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-[#DFD2C3] dark:border-[#3A2E28] bg-white dark:bg-[#1E1714] text-[#2A1F1A] dark:text-[#F5ECE4] focus:outline-none focus:border-[#8B3D27]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#8C7B6E] mb-1">
                  Genre
                </label>
                <input
                  value={genreDraft}
                  onChange={(e) => setGenreDraft(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-[#DFD2C3] dark:border-[#3A2E28] bg-white dark:bg-[#1E1714] text-[#2A1F1A] dark:text-[#F5ECE4] focus:outline-none focus:border-[#8B3D27]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#8C7B6E] mb-1">
                  Deskripsi Singkat
                </label>
                <textarea
                  rows={3}
                  value={subtitleDraft}
                  onChange={(e) => setSubtitleDraft(e.target.value)}
                  placeholder="Deskripsikan duniamu..."
                  className="w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-[#DFD2C3] dark:border-[#3A2E28] bg-white dark:bg-[#1E1714] text-[#2A1F1A] dark:text-[#F5ECE4] focus:outline-none focus:border-[#8B3D27]"
                />
              </div>
              <button
                type="submit"
                className="w-full py-3 text-sm font-semibold text-white bg-[#8B3D27] hover:bg-[#73301E] rounded-xl cursor-pointer"
              >
                Simpan Perubahan
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Pin items to World Board Modal */}
      {editingBoard && (
        <div
          className="fixed inset-0 z-[70] bg-[#2A1F1A]/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setEditingBoard(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[85dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#FFFDF9] dark:bg-[#241C18] border border-[#E4D7C8] dark:border-[#3A2E28] overflow-hidden pb-safe"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#EFE5D8] dark:border-[#342822]">
              <h2 className="font-display text-lg font-semibold text-[#2A1F1A] dark:text-[#F5ECE4]">
                Sematkan ke Papan Dunia
              </h2>
              <button
                type="button"
                onClick={() => setEditingBoard(false)}
                className="p-1.5 text-[#7D6F63] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-2">
              {project.wiki.length === 0 ? (
                <div className="text-center py-6 space-y-3">
                  <p className="text-sm text-[#7D6F63] dark:text-[#B5A598]">
                    Belum ada karakter atau catatan wiki untuk disematkan.
                  </p>
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBoard(false);
                        onNavigate('characters');
                      }}
                      className="px-4 py-2 text-xs font-semibold rounded-xl bg-[#8B3D27] text-white cursor-pointer"
                    >
                      + Buat Karakter
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBoard(false);
                        onNavigate('wiki');
                      }}
                      className="px-4 py-2 text-xs font-semibold rounded-xl border border-[#DFD2C3] text-[#5C4E43] cursor-pointer"
                    >
                      + Buat Wiki
                    </button>
                  </div>
                </div>
              ) : (
                project.wiki.map((w) => {
                  const pinned = pinnedIds.includes(w.id);
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => togglePinOnBoard(w.id)}
                      className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        pinned
                          ? 'border-[#8B3D27] bg-[#F8EFEA] dark:bg-[#34211B]'
                          : 'border-[#E7DCD0] dark:border-[#3A2E28] hover:border-[#C47A63]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#2A1F1A] dark:text-[#F5ECE4] truncate">
                          {w.title}
                        </div>
                        <div className="text-[11px] text-[#8C7B6E]">
                          {WIKI_CATEGORIES[w.category].label}
                        </div>
                      </div>
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                          pinned
                            ? 'bg-[#8B3D27] text-white'
                            : 'border border-[#D3C4B4] text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    </button>
                  );
                })
              )}
            </div>
            <div className="px-5 py-3 border-t border-[#EFE5D8] dark:border-[#342822] flex justify-end">
              <button
                type="button"
                onClick={() => setEditingBoard(false)}
                className="px-5 py-2 text-xs font-semibold rounded-xl bg-[#8B3D27] text-white cursor-pointer"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
