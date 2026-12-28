import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { AppView } from '../types';

export interface TutorialStep {
  view: AppView;
  title: string;
  description: string;
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    view: 'overview',
    title: 'Ruang Kerja Novel',
    description:
      'Ringkasan seluruh dunia ceritamu: total kata naskah, tokoh utama, peristiwa kunci, dan pratinjau peta dalam satu beranda privat.',
  },
  {
    view: 'characters',
    title: 'Lembar Karakter',
    description:
      'Hidupkan para tokoh utamamu. Atur sifat, asal-usul, peran, perkembangan karakter, serta hubungan mereka dengan faksi atau peristiwa.',
  },
  {
    view: 'gallery',
    title: 'Galeri Visual',
    description:
      'Simpan referensi potret, suasana tempat, dan papan mood langsung di perangkatmu. Tautkan setiap gambar ke kartu Wiki terkait.',
  },
  {
    view: 'plot',
    title: 'Linimasa Takdir',
    description:
      'Susun Babak, titik balik, dan cabang hubungan di atas kanvas titik interaktif. Ekspor atau bersihkan tautan dengan cepat lewat tombol kanan bawah.',
  },
  {
    view: 'wiki',
    title: 'Wiki Dunia',
    description:
      'Otak dari seluruh proyek novelmu. Catat lore, tempat, faksi, dan sejarah dengan tautan otomatis [[Nama Entri]].',
  },
  {
    view: 'atelier',
    title: 'Studio Tulis Atelier',
    description:
      'Tulis novel, kampanye, atau skenario panjang dengan daftar bab dan catatan Wiki selalu di genggaman—dan naskah tidak pernah keluar dari perangkatmu.',
  },
  {
    view: 'atlas',
    title: 'Atlas Peta 2D & 3D',
    description:
      'Lukis daratan sekali dan pilih gaya kartografi kapan saja, jelajahi dalam 3D, hitung jarak perjalanan dalam hari, serta cetak untuk bukumu.',
  },
];

interface TutorialOverlayProps {
  open: boolean;
  stepIndex: number;
  onChangeStep: (nextIndex: number) => void;
  onClose: () => void;
}

export function TutorialOverlay({
  open,
  stepIndex,
  onChangeStep,
  onClose,
}: TutorialOverlayProps) {
  if (!open) return null;

  const total = TUTORIAL_STEPS.length;
  const clamped = Math.max(0, Math.min(total - 1, stepIndex));
  const step = TUTORIAL_STEPS[clamped];
  const progress = ((clamped + 1) / total) * 100;
  const isFirst = clamped === 0;
  const isLast = clamped === total - 1;

  return (
    <div
      className="fixed inset-0 z-40 pointer-events-none flex flex-col items-center px-3 sm:px-4 pt-[calc(54px+env(safe-area-inset-top,0px))]"
      role="dialog"
      aria-modal="true"
      aria-label={`Panduan Langkah ${clamped + 1} dari ${total}`}
    >
      {/* Dimmed spotlight backdrop behind tutorial card & above floating dock */}
      <div
        className="pointer-events-auto fixed inset-0 bg-[#2C1F1A]/42 transition-opacity"
        onClick={onClose}
      />

      {/* Warm Cream Guided Card matching reference screenshots */}
      <div
        className="pointer-events-auto relative z-10 w-full max-w-[400px] rounded-2xl bg-[#FFFDF9] dark:bg-[#241C18] border border-[#E7DACB] dark:border-[#3D3029] px-6 pt-5 pb-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <span className="text-[11px] font-bold tracking-[0.08em] uppercase text-[#8B3D27] dark:text-[#DF977F]">
            Langkah {clamped + 1} dari {total}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panduan"
            className="-mt-1 -mr-1.5 inline-flex items-center justify-center w-8 h-8 rounded-full text-[#8B7D72] hover:bg-[#F3EAE0] hover:text-[#2A1F1A] dark:text-[#B5A598] dark:hover:bg-[#332822] cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <h2 className="mt-2 font-display text-[22px] font-semibold leading-snug tracking-tight text-[#2A1F1A] dark:text-[#F5ECE4]">
          {step.title}
        </h2>

        <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#6E6259] dark:text-[#C2B3A6]">
          {step.description}
        </p>

        {/* Progress Bar */}
        <div className="mt-5 h-[3px] w-full overflow-hidden rounded-full bg-[#ECE3D8] dark:bg-[#3A2E27]">
          <div
            className="h-full rounded-full bg-[#8B3D27] dark:bg-[#C47A63] transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>

        {/* Footer Controls: Back square, Skip centered, Next solid terracotta */}
        <div className="mt-4 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={isFirst}
            onClick={() => onChangeStep(clamped - 1)}
            aria-label="Langkah sebelumnya"
            className="inline-flex items-center justify-center w-10 h-10 rounded-xl border border-[#E4D7C8] dark:border-[#3D3029] text-[#5C4E45] dark:text-[#D1C3B6] hover:bg-[#F5ECE1] dark:hover:bg-[#30251F] disabled:opacity-35 transition-colors cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onClose}
            className="text-[11px] font-semibold tracking-[0.06em] uppercase text-[#8A7B70] hover:text-[#2A1F1A] dark:text-[#B5A598] dark:hover:text-[#F5ECE4] px-2 py-2 cursor-pointer transition-colors"
          >
            Lewati Panduan
          </button>

          <button
            type="button"
            onClick={() => {
              if (isLast) onClose();
              else onChangeStep(clamped + 1);
            }}
            className="inline-flex items-center justify-center gap-1 min-h-[40px] px-5 rounded-xl bg-[#8B3D27] hover:bg-[#73301E] dark:bg-[#B86A51] dark:hover:bg-[#A65A42] text-sm font-semibold text-white shadow-sm transition-colors cursor-pointer shrink-0"
          >
            {isLast ? 'Selesai' : 'Lanjut'}
            {!isLast && <ChevronRight className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </div>
  );
}
