import { useState } from 'react';
import {
  BookOpen,
  Clock,
  Globe,
  Lightbulb,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { QuickNote } from '../types';
import { uid } from '../lib/labels';

interface QuickIdeaModalProps {
  open: boolean;
  notes: QuickNote[];
  onClose: () => void;
  onAddNote: (note: QuickNote) => void;
  onDeleteNote: (noteId: string) => void;
  onPromote: (
    note: QuickNote,
    target: 'character' | 'wiki' | 'event' | 'chapter'
  ) => void;
}

export function QuickIdeaModal({
  open,
  notes,
  onClose,
  onAddNote,
  onDeleteNote,
  onPromote,
}: QuickIdeaModalProps) {
  const [draft, setDraft] = useState('');

  if (!open) return null;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    onAddNote({
      id: uid('qn'),
      text: clean,
      createdAt: new Date().toISOString(),
    });
    setDraft('');
  };

  return (
    <div
      className="fixed inset-0 z-[85] flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Tangkap Ide Cepat"
    >
      <div
        className="flex flex-col w-full max-w-lg max-h-[88dvh] rounded-t-3xl sm:rounded-2xl border-t sm:border border-[#E4D7C8] dark:border-[#3A2E28] bg-[#FFFDF9] dark:bg-[#241C18] shadow-2xl overflow-hidden pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1 rounded-full bg-[#CBBBA8] dark:bg-[#4A3B32] mx-auto mt-2.5 shrink-0" />
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#EFE5D8] dark:border-[#342822]">
          <div className="flex items-center gap-2">
            <Lightbulb className="w-4 h-4 text-[#8B3D27] dark:text-[#DF977F]" />
            <h2 className="font-display text-lg font-semibold text-[#2A1F1A] dark:text-[#F5ECE4]">
              Ide Cepat
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup ide cepat"
            className="p-2 text-[#8C7B6E] hover:text-[#2A1F1A] dark:hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleAdd} className="p-4 border-b border-[#F2EAE1] dark:border-[#30241E] space-y-2.5">
          <textarea
            autoFocus
            rows={3}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Catat potongan dialog, nama tokoh, ide adegan, atau aturan dunia..."
            className="w-full rounded-xl border border-[#DFD2C3] dark:border-[#44352C] bg-[#FBF6EE] dark:bg-[#1A1412] px-3.5 py-2.5 text-base sm:text-sm text-[#2A1F1A] dark:text-[#F5ECE4] placeholder:text-[#B5A598] focus:outline-none focus:border-[#8B3D27] resize-none"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={!draft.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#8B3D27] hover:bg-[#73301E] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Simpan Ide
            </button>
          </div>
        </form>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {notes.length === 0 ? (
            <p className="font-display italic text-sm text-[#9A8A7D] text-center py-8">
              Belum ada ide tersimpan. Catat sekelebat ide di atas, lalu ubah menjadi karakter, wiki, peristiwa, atau bab kapan saja.
            </p>
          ) : (
            notes.map((n) => (
              <div
                key={n.id}
                className="rounded-xl border border-[#EAE0D5] dark:border-[#3A2E28] bg-[#FCF9F4] dark:bg-[#1F1815] p-3.5 space-y-3"
              >
                <p className="text-sm leading-relaxed text-[#2A1F1A] dark:text-[#F5ECE4] whitespace-pre-wrap">
                  {n.text}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EFE5D8] dark:border-[#30241E]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onPromote(n, 'character')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#2A201B] border border-[#E4D7C8] dark:border-[#3A2E28] text-[11px] font-medium text-[#5C4E43] dark:text-[#D9C9BC] hover:border-[#8B3D27] cursor-pointer"
                    >
                      <Users className="w-3 h-3" /> Tokoh
                    </button>
                    <button
                      type="button"
                      onClick={() => onPromote(n, 'wiki')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#2A201B] border border-[#E4D7C8] dark:border-[#3A2E28] text-[11px] font-medium text-[#5C4E43] dark:text-[#D9C9BC] hover:border-[#8B3D27] cursor-pointer"
                    >
                      <Globe className="w-3 h-3" /> Wiki
                    </button>
                    <button
                      type="button"
                      onClick={() => onPromote(n, 'event')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#2A201B] border border-[#E4D7C8] dark:border-[#3A2E28] text-[11px] font-medium text-[#5C4E43] dark:text-[#D9C9BC] hover:border-[#8B3D27] cursor-pointer"
                    >
                      <Clock className="w-3 h-3" /> Alur
                    </button>
                    <button
                      type="button"
                      onClick={() => onPromote(n, 'chapter')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#2A201B] border border-[#E4D7C8] dark:border-[#3A2E28] text-[11px] font-medium text-[#5C4E43] dark:text-[#D9C9BC] hover:border-[#8B3D27] cursor-pointer"
                    >
                      <BookOpen className="w-3 h-3" /> Bab
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteNote(n.id)}
                    aria-label="Hapus ide"
                    className="p-1.5 text-[#A99A8D] hover:text-[#A63A24] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
