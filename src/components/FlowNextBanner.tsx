import { ArrowRight } from 'lucide-react';

interface FlowNextBannerProps {
  stepLabel: string;
  hint: string;
  ctaLabel: string;
  onAction: () => void;
}

export function FlowNextBanner({
  stepLabel,
  hint,
  ctaLabel,
  onAction,
}: FlowNextBannerProps) {
  return (
    <div className="mt-6 rounded-2xl border border-[#E7DCD0] dark:border-[#3A2E28] bg-[#FAF4EC] dark:bg-[#231B17] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#8B3D27] dark:text-[#DF977F]">
          {stepLabel}
        </div>
        <p className="text-xs text-[#6E6259] dark:text-[#C4B5A7] mt-0.5 leading-relaxed">
          {hint}
        </p>
      </div>
      <button
        type="button"
        onClick={onAction}
        className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#8B3D27] hover:bg-[#73301E] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
      >
        <span>{ctaLabel}</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
