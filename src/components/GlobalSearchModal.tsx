import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Clock,
  Globe,
  Lightbulb,
  MapPin,
  Search,
  Users,
  X,
} from 'lucide-react';
import type { WorldProject } from '../types';
import { WIKI_CATEGORIES } from '../lib/labels';

interface GlobalSearchModalProps {
  open: boolean;
  project: WorldProject;
  onClose: () => void;
  onOpenWiki: (entryId: string) => void;
  onOpenChapter: (chapterId: string) => void;
  onOpenMapPin: (wikiId: string) => void;
  onOpenQuickIdeas: () => void;
}

interface SearchHit {
  id: string;
  group: 'Karakter' | 'Wiki' | 'Alur' | 'Bab Atelier' | 'Atlas' | 'Ide Cepat';
  title: string;
  snippet: string;
  onSelect: () => void;
}

export function GlobalSearchModal({
  open,
  project,
  onClose,
  onOpenWiki,
  onOpenChapter,
  onOpenMapPin,
  onOpenQuickIdeas,
}: GlobalSearchModalProps) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    setQuery('');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const hits = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    const out: SearchHit[] = [];

    for (const w of project.wiki) {
      const hay = `${w.title} ${w.subtitle} ${w.summary} ${w.body} ${(w.tags || []).join(' ')} ${(w.aliases || []).join(' ')} ${w.dateLabel || ''}`.toLowerCase();
      if (!q || hay.includes(q)) {
        const group: SearchHit['group'] =
          w.category === 'character'
            ? 'Karakter'
            : w.category === 'event'
            ? 'Alur'
            : 'Wiki';
        out.push({
          id: `wiki_${w.id}`,
          group,
          title: w.title || 'Tanpa Judul',
          snippet:
            (w.summary || w.body || w.subtitle || WIKI_CATEGORIES[w.category].label).slice(0, 100),
          onSelect: () => {
            onOpenWiki(w.id);
            onClose();
          },
        });
      }
    }

    for (const ch of project.chapters) {
      const hay = `${ch.title} ${ch.notes} ${ch.content}`.toLowerCase();
      if (!q || hay.includes(q)) {
        let snippet = ch.notes || ch.content.slice(0, 96);
        if (q) {
          const idx = ch.content.toLowerCase().indexOf(q);
          if (idx >= 0) {
            const start = Math.max(0, idx - 30);
            snippet = (start > 0 ? '…' : '') + ch.content.slice(start, idx + 70) + '…';
          }
        }
        out.push({
          id: `ch_${ch.id}`,
          group: 'Bab Atelier',
          title: ch.title,
          snippet: snippet || `Babak ${ch.act === 1 ? 'I' : ch.act === 2 ? 'II' : 'III'}`,
          onSelect: () => {
            onOpenChapter(ch.id);
            onClose();
          },
        });
      }
    }

    for (const pin of project.atlas.pins) {
      if (!q || pin.label.toLowerCase().includes(q)) {
        out.push({
          id: `pin_${pin.id}`,
          group: 'Atlas',
          title: pin.label,
          snippet: 'Pin lokasi di peta Atlas',
          onSelect: () => {
            onOpenMapPin(pin.wikiId);
            onClose();
          },
        });
      }
    }

    for (const note of project.quickNotes || []) {
      if (!q || note.text.toLowerCase().includes(q)) {
        out.push({
          id: `qn_${note.id}`,
          group: 'Ide Cepat',
          title: note.text.slice(0, 56),
          snippet: 'Catatan ide cepat',
          onSelect: () => {
            onClose();
            onOpenQuickIdeas();
          },
        });
      }
    }

    return out.slice(0, 40);
  }, [query, project, onOpenWiki, onOpenChapter, onOpenMapPin, onOpenQuickIdeas, onClose]);

  if (!open) return null;

  const iconFor = (group: SearchHit['group']) => {
    switch (group) {
      case 'Karakter':
        return Users;
      case 'Wiki':
        return Globe;
      case 'Alur':
        return Clock;
      case 'Bab Atelier':
        return BookOpen;
      case 'Atlas':
        return MapPin;
      case 'Ide Cepat':
        return Lightbulb;
    }
  };

  return (
    <div
      className="fixed inset-0 z-[85] flex items-start justify-center bg-black/45 p-3 sm:pt-20"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Pencarian Global"
    >
      <div
        className="w-full max-w-xl max-h-[82dvh] flex flex-col rounded-2xl border border-[#E4D7C8] dark:border-[#3A2E28] bg-[#FFFDF9] dark:bg-[#241C18] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[#EFE5D8] dark:border-[#342822]">
          <Search className="w-4 h-4 text-[#8B3D27] dark:text-[#DF977F] shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari tokoh, lokasi, peristiwa, isi bab, ide..."
            className="flex-1 bg-transparent text-base sm:text-sm text-[#2A1F1A] dark:text-[#F5ECE4] placeholder:text-[#B5A598] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pencarian"
            className="p-1.5 text-[#8C7B6E] hover:text-[#2A1F1A] dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#F4ECE4] dark:divide-[#2E231D]">
          {hits.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="font-display italic text-sm text-[#9A8A7D]">
                {query.trim()
                  ? `Tidak ada hasil untuk "${query}".`
                  : 'Belum ada data di proyek ini. Mulai buat karakter, catatan wiki, atau bab.'}
              </p>
            </div>
          ) : (
            hits.map((hit) => {
              const Icon = iconFor(hit.group);
              return (
                <button
                  key={hit.id}
                  type="button"
                  onClick={hit.onSelect}
                  className="w-full text-left px-4 py-3 hover:bg-[#FAF3EC] dark:hover:bg-[#2F241E] flex items-start gap-3 transition-colors cursor-pointer"
                >
                  <span className="w-8 h-8 rounded-lg bg-[#F5E9E3] dark:bg-[#34211B] text-[#8B3D27] dark:text-[#DF977F] flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-semibold text-[#2A1F1A] dark:text-[#F5ECE4] truncate">
                        {hit.title}
                      </span>
                      <span className="text-[10px] font-medium text-[#9A8A7D] shrink-0">
                        · {hit.group}
                      </span>
                    </div>
                    {hit.snippet && (
                      <p className="text-xs text-[#7D6F63] dark:text-[#B5A598] truncate mt-0.5">
                        {hit.snippet}
                      </p>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
