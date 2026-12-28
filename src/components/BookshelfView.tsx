import { useState } from 'react';
import type { TodoItem, WorldProject } from '../types';
import {
  Check,
  ChevronRight,
  HelpCircle,
  LayoutGrid,
  Library,
  Lightbulb,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { SPINE_COLORS } from '../lib/storage';
import { countWords, uid } from '../lib/labels';

interface BookshelfViewProps {
  projects: WorldProject[];
  activeProject: WorldProject;
  onOpenProject: (projectId: string) => void;
  onCreateProject: (title: string, genre: string, color: string) => void;
  onUpdateTodos: (projectId: string, todos: TodoItem[]) => void;
  onOpenSettings: () => void;
  onOpenTour: () => void;
  onOpenSearch?: () => void;
  onOpenQuickIdeas?: () => void;
}

export function BookshelfView({
  projects,
  activeProject,
  onOpenProject,
  onCreateProject,
  onUpdateTodos,
  onOpenSettings,
  onOpenTour,
  onOpenSearch,
  onOpenQuickIdeas,
}: BookshelfViewProps) {
  const [shelfMode, setShelfMode] = useState<'shelf' | 'grid'>('shelf');
  const [cardMode, setCardMode] = useState<'todo' | 'summary'>('todo');
  const [addingTask, setAddingTask] = useState(false);
  const [taskDraft, setTaskDraft] = useState('');
  const [showNewBook, setShowNewBook] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newGenre, setNewGenre] = useState('Fantasi');
  const [newColor, setNewColor] = useState(SPINE_COLORS[0]);

  const todos = activeProject.todos || [];
  const totalWords = activeProject.chapters.reduce(
    (sum, c) => sum + countWords(c.content),
    0
  );
  const charCount = activeProject.wiki.filter((w) => w.category === 'character').length;

  const handleAddTask = () => {
    const clean = taskDraft.trim();
    if (!clean) return;
    onUpdateTodos(activeProject.id, [
      ...todos,
      { id: uid('td'), text: clean, done: false },
    ]);
    setTaskDraft('');
    setAddingTask(false);
  };

  const handleToggleTask = (id: string) => {
    onUpdateTodos(
      activeProject.id,
      todos.map((t) => (t.id === id ? { ...t, done: !t.done } : t))
    );
  };

  const handleDeleteTask = (id: string) => {
    onUpdateTodos(
      activeProject.id,
      todos.filter((t) => t.id !== id)
    );
  };

  const handleCreateBook = (e: React.FormEvent) => {
    e.preventDefault();
    onCreateProject(newTitle.trim() || 'Saga Tanpa Judul', newGenre.trim() || 'Fantasi', newColor);
    setNewTitle('');
    setNewGenre('Fantasi');
    setShowNewBook(false);
  };

  return (
    <main className="mx-auto max-w-2xl px-5 md:px-8 pt-6 pb-16 min-h-[100dvh] flex flex-col">
      {/* Greeting Header matching Screenshot 122904 */}
      <div className="flex items-start justify-between gap-4 mb-8">
        <div>
          <h1 className="font-display text-[32px] leading-[1.08] font-bold tracking-tight text-[#2A1F1A] dark:text-[#F5ECE4]">
            Selamat Datang,
            <span className="block italic font-medium text-[#8B3D27] dark:text-[#DF977F]">
              Penulis!
            </span>
          </h1>
        </div>
        <div className="flex items-center gap-0.5 pt-1.5 shrink-0">
          {onOpenSearch && (
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Cari global"
              title="Cari global"
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-[#B59A89] hover:text-[#8B3D27] dark:text-[#8F7A6E] transition-colors cursor-pointer"
            >
              <Search className="w-[18px] h-[18px]" />
            </button>
          )}
          {onOpenQuickIdeas && (
            <button
              type="button"
              onClick={onOpenQuickIdeas}
              aria-label="Ide cepat"
              title="Ide cepat"
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-[#B59A89] hover:text-[#8B3D27] dark:text-[#8F7A6E] transition-colors cursor-pointer"
            >
              <Lightbulb className="w-[18px] h-[18px]" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setShelfMode('shelf')}
            aria-label="Tampilan rak buku"
            className={`inline-flex items-center justify-center w-9 h-9 rounded-lg transition-colors cursor-pointer ${
              shelfMode === 'shelf'
                ? 'text-[#8B3D27] dark:text-[#DF977F] bg-[#F5E9E3] dark:bg-[#34211B]'
                : 'text-[#B59A89] hover:text-[#8B3D27] dark:text-[#8F7A6E]'
            }`}
          >
            <Library className="w-[18px] h-[18px]" />
          </button>
          <button
            type="button"
            onClick={() => setShelfMode('grid')}
            aria-label="Tampilan kisi"
            className={`inline-flex items-center justify-center w-9 h-9 rounded-lg transition-colors cursor-pointer ${
              shelfMode === 'grid'
                ? 'text-[#8B3D27] dark:text-[#DF977F] bg-[#F5E9E3] dark:bg-[#34211B]'
                : 'text-[#B59A89] hover:text-[#8B3D27] dark:text-[#8F7A6E]'
            }`}
          >
            <LayoutGrid className="w-[18px] h-[18px]" />
          </button>
          <button
            type="button"
            onClick={onOpenTour}
            aria-label="Panduan"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-[#C4A898] hover:text-[#8B3D27] dark:text-[#8F7A6E] transition-colors cursor-pointer"
          >
            <HelpCircle className="w-[18px] h-[18px]" />
          </button>
        </div>
      </div>

      {/* Bookshelf / Book Grid */}
      {shelfMode === 'shelf' ? (
        <section aria-label="Rak Buku Proyek" className="mb-4">
          <div className="flex items-end gap-5 px-4 overflow-x-auto no-scrollbar pb-0.5 min-h-[270px]">
            {projects.map((proj) => {
              const color = proj.spineColor || SPINE_COLORS[0];
              const displayTitle = proj.title.toUpperCase();
              const isActive = proj.id === activeProject.id;
              return (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => onOpenProject(proj.id)}
                  className={`group relative shrink-0 w-[62px] h-[250px] rounded-md shadow-[4px_8px_18px_rgba(42,31,26,0.22)] hover:-translate-y-1.5 transition-transform duration-200 cursor-pointer flex flex-col items-center justify-between py-3 px-1 border ${
                    isActive
                      ? 'border-[#E8C57B] -translate-y-1 ring-2 ring-[#DF977F]/60'
                      : 'border-black/15'
                  }`}
                  style={{
                    background: `linear-gradient(90deg, rgba(0,0,0,0.22) 0%, ${color} 18%, ${color} 78%, rgba(255,255,255,0.12) 92%, rgba(0,0,0,0.2) 100%)`,
                    backgroundColor: color,
                  }}
                >
                  {isActive && (
                    <span
                      aria-label="Proyek aktif"
                      className="absolute -top-2.5 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[#8B3D27] border-2 border-[#FFFDFA] dark:border-[#1A1412] shadow-sm"
                    />
                  )}
                  {/* Gold horizontal spine embossing lines */}
                  <div className="w-full flex flex-col items-center gap-[3px] opacity-75">
                    <div className="w-8 h-[1.5px] bg-[#E8C57B]" />
                    <div className="w-8 h-[1px] bg-[#E8C57B]" />
                  </div>

                  {/* Rotated spine title */}
                  <div className="flex-1 flex items-center justify-center overflow-hidden my-1">
                    <span
                      className="font-display text-[11px] font-medium tracking-[0.14em] text-[#F1D592] whitespace-nowrap max-w-[176px] truncate"
                      style={{ writingMode: 'vertical-rl' }}
                    >
                      ◇ {displayTitle} ◇
                    </span>
                  </div>

                  <div className="w-full flex flex-col items-center gap-[3px] opacity-75">
                    <div className="w-8 h-[1px] bg-[#E8C57B]" />
                    <div className="w-8 h-[1.5px] bg-[#E8C57B]" />
                  </div>
                </button>
              );
            })}

            {/* Add new book circular button on shelf */}
            <button
              type="button"
              onClick={() => setShowNewBook(true)}
              aria-label="Buat buku baru"
              className="mb-20 shrink-0 w-14 h-14 rounded-full bg-[#ECE7E0] hover:bg-[#E2DAD0] dark:bg-[#2F2520] dark:hover:bg-[#3A2E28] text-[#7D6F63] dark:text-[#C4B5A7] flex items-center justify-center transition-colors cursor-pointer"
            >
              <Plus className="w-6 h-6" strokeWidth={1.8} />
            </button>
          </div>

          {/* Warm Wooden Shelf Plank */}
          <div className="relative">
            <div
              className="h-5 w-full rounded-[2px] shadow-[0_8px_16px_rgba(42,31,26,0.16)]"
              style={{
                background:
                  'linear-gradient(180deg, #A4836A 0%, #8C6A52 45%, #755640 100%)',
              }}
            />
            <div className="h-1.5 mx-2 rounded-b-sm bg-[#5B412F]/70" />
          </div>
        </section>
      ) : (
        <section aria-label="Kisi Proyek" className="grid grid-cols-2 gap-3.5 mb-5">
          {projects.map((proj) => {
            const color = proj.spineColor || SPINE_COLORS[0];
            const isActive = proj.id === activeProject.id;
            return (
              <button
                key={proj.id}
                type="button"
                onClick={() => onOpenProject(proj.id)}
                className={`text-left rounded-2xl border bg-white dark:bg-[#241C18] p-4 hover:border-[#C47A63] transition-colors cursor-pointer flex flex-col justify-between min-h-[132px] ${
                  isActive
                    ? 'border-[#8B3D27] dark:border-[#DF977F] ring-1 ring-[#8B3D27]/25'
                    : 'border-[#E7DCD0] dark:border-[#3A2E28]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: color }}
                  />
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9C8B7D]">
                    {isActive ? 'Aktif' : proj.genre || 'Fiksi'}
                  </span>
                </div>
                <div className="mt-4">
                  <h2 className="font-display text-base font-semibold text-[#2A1F1A] dark:text-[#F5ECE4] line-clamp-2">
                    {proj.title}
                  </h2>
                  <p className="text-[11px] text-[#8E7D70] mt-1 tabular-nums">
                    {proj.wiki.length} catatan · {proj.chapters.length} bab
                  </p>
                </div>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setShowNewBook(true)}
            className="rounded-2xl border border-dashed border-[#D3C4B4] dark:border-[#4A3B32] bg-[#FCF9F4] dark:bg-[#201815] p-4 flex flex-col items-center justify-center gap-2 text-[#8E7D70] hover:text-[#8B3D27] hover:border-[#8B3D27] transition-colors min-h-[132px] cursor-pointer"
          >
            <Plus className="w-5 h-5" />
            <span className="text-xs font-medium">Buku Baru</span>
          </button>
        </section>
      )}

      {/* Customize / Settings button matching screenshot */}
      <div className="flex justify-end mb-4">
        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E7DDD1] dark:border-[#3A2E28] bg-white dark:bg-[#241C18] text-[11px] font-bold uppercase tracking-[0.08em] text-[#3B2E26] dark:text-[#E2D4C8] shadow-[0_2px_6px_rgba(42,31,26,0.06)] hover:border-[#8B3D27] hover:text-[#8B3D27] transition-colors cursor-pointer"
        >
          <Pencil className="w-3.5 h-3.5" />
          Sesuaikan
        </button>
      </div>

      {/* Warm Cream TO-DO Sticky Note Card matching screenshot */}
      <section
        onDoubleClick={() => {
          setCardMode('todo');
          setAddingTask(true);
        }}
        className="relative rounded-2xl bg-[#F6E9C3] dark:bg-[#332A1B] border border-[#E8D59C] dark:border-[#4E4026] p-5 min-h-[260px] flex flex-col justify-between shadow-[0_6px_20px_rgba(120,90,30,0.08)]"
      >
        <div className="rounded-xl border border-[#E4CE90]/80 dark:border-[#5D4C2D]/60 p-4 flex-1 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="w-full text-center font-display text-sm font-bold tracking-[0.08em] uppercase text-[#3A2B15] dark:text-[#F5E4B8]">
              {cardMode === 'todo' ? 'TO-DO' : 'RINGKASAN'}
            </h2>
          </div>

          {cardMode === 'todo' ? (
            <div className="flex-1 flex flex-col justify-between">
              {todos.length === 0 && !addingTask ? (
                <div className="flex-1 flex items-center justify-center py-8">
                  <button
                    type="button"
                    onClick={() => setAddingTask(true)}
                    className="text-center text-[11px] font-medium text-[#A68B4C] dark:text-[#C5AE73] hover:text-[#785E25] transition-colors cursor-pointer"
                  >
                    Belum ada tugas. Ketuk di sini untuk menambahkan.
                  </button>
                </div>
              ) : (
                <ul className="space-y-2 mb-3">
                  {todos.map((t) => (
                    <li
                      key={t.id}
                      className="flex items-center gap-2.5 text-sm text-[#3A2B15] dark:text-[#F5E4B8]"
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleTask(t.id)}
                        aria-label={t.done ? 'Batalkan selesai' : 'Tandai selesai'}
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 cursor-pointer ${
                          t.done
                            ? 'bg-[#8B3D27] border-[#8B3D27] text-white'
                            : 'border-[#C7AE6E] bg-white/50 dark:bg-black/20'
                        }`}
                      >
                        {t.done && <Check className="w-3.5 h-3.5" />}
                      </button>
                      <span
                        className={`flex-1 ${
                          t.done ? 'line-through opacity-55' : ''
                        }`}
                      >
                        {t.text}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteTask(t.id)}
                        aria-label="Hapus tugas"
                        className="p-1 text-[#A68B4C] hover:text-[#8B3D27] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {addingTask ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleAddTask();
                  }}
                  className="flex items-center gap-2 mt-2"
                >
                  <input
                    autoFocus
                    value={taskDraft}
                    onChange={(e) => setTaskDraft(e.target.value)}
                    placeholder="Tulis tugas menulis..."
                    className="flex-1 px-3 py-2 text-base sm:text-sm rounded-lg bg-white/80 dark:bg-[#241C14] border border-[#D8C282] dark:border-[#5D4C2D] text-[#2A1F1A] dark:text-[#F5E4B8] focus:outline-none focus:border-[#8B3D27]"
                  />
                  <button
                    type="submit"
                    className="px-3 py-2 text-xs font-semibold rounded-lg bg-[#8B3D27] text-white cursor-pointer"
                  >
                    Tambah
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAddingTask(false);
                      setTaskDraft('');
                    }}
                    className="p-2 text-[#8C743B] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setAddingTask(true)}
                  className="text-center text-[10px] font-bold uppercase tracking-[0.1em] text-[#AD9558] dark:text-[#C5AE73] hover:text-[#7A6128] pt-3 cursor-pointer"
                >
                  KETUK DUA KALI UNTUK MENAMBAH TUGAS
                </button>
              )}
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center gap-4 py-4">
              <p className="font-display text-lg font-semibold text-[#3A2B15] dark:text-[#F5E4B8] text-center">
                {activeProject.title}
              </p>
              <div className="grid grid-cols-3 gap-4 text-center w-full max-w-xs">
                <div>
                  <div className="font-display text-2xl font-bold text-[#8B3D27] dark:text-[#DF977F] tabular-nums">
                    {charCount}
                  </div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#8C743B]">
                    Tokoh
                  </div>
                </div>
                <div>
                  <div className="font-display text-2xl font-bold text-[#8B3D27] dark:text-[#DF977F] tabular-nums">
                    {activeProject.wiki.length}
                  </div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#8C743B]">
                    Wiki
                  </div>
                </div>
                <div>
                  <div className="font-display text-2xl font-bold text-[#8B3D27] dark:text-[#DF977F] tabular-nums">
                    {totalWords.toLocaleString('id-ID')}
                  </div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#8C743B]">
                    Kata
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenProject(activeProject.id)}
                className="px-4 py-2 text-xs font-semibold rounded-xl bg-[#8B3D27] text-white cursor-pointer"
              >
                Buka Proyek
              </button>
            </div>
          )}
        </div>

        {/* Floating right chevron button to toggle Todo / Summary */}
        <button
          type="button"
          aria-label="Ganti kartu catatan"
          onClick={() => setCardMode((m) => (m === 'todo' ? 'summary' : 'todo'))}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white dark:bg-[#2A2018] border border-[#E4D5B8] dark:border-[#4E4026] shadow-sm flex items-center justify-center text-[#7D6639] dark:text-[#DFC487] hover:text-[#8B3D27] cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </section>

      {/* New Book Modal */}
      {showNewBook && (
        <div
          className="fixed inset-0 z-[70] bg-[#2A1F1A]/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowNewBook(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-[#FFFDF9] dark:bg-[#241C18] border border-[#E4D7C8] dark:border-[#3A2E28] p-6 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))]"
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-xl font-semibold text-[#2A1F1A] dark:text-[#F5ECE4]">
                Buku / Proyek Baru
              </h2>
              <button
                type="button"
                onClick={() => setShowNewBook(false)}
                className="p-2 text-[#7D6F63] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateBook} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#8C7B6E] mb-1">
                  Judul Novel / Dunia
                </label>
                <input
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Mis. Saga Tanpa Judul · Vol. I"
                  className="w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-[#DFD2C3] dark:border-[#3A2E28] bg-white dark:bg-[#1E1714] text-[#2A1F1A] dark:text-[#F5ECE4] focus:outline-none focus:border-[#8B3D27]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#8C7B6E] mb-1">
                  Genre
                </label>
                <input
                  value={newGenre}
                  onChange={(e) => setNewGenre(e.target.value)}
                  placeholder="Fantasi, Misteri, Romansa..."
                  className="w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-[#DFD2C3] dark:border-[#3A2E28] bg-white dark:bg-[#1E1714] text-[#2A1F1A] dark:text-[#F5ECE4] focus:outline-none focus:border-[#8B3D27]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#8C7B6E] mb-2">
                  Warna Punggung Buku
                </label>
                <div className="flex items-center gap-2.5">
                  {SPINE_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewColor(c)}
                      className={`w-8 h-8 rounded-full transition-transform cursor-pointer ${
                        newColor === c ? 'ring-2 ring-offset-2 ring-[#8B3D27] scale-110' : ''
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-3 text-sm font-semibold text-white bg-[#8B3D27] hover:bg-[#73301E] rounded-xl transition-colors cursor-pointer"
              >
                Buat Buku Kosong
              </button>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
