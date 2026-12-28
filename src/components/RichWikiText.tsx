import React from 'react';
import type { WikiEntry } from '../types';

interface RichWikiTextProps {
  text: string;
  wiki: WikiEntry[];
  onOpenWiki: (entryId: string) => void;
  className?: string;
}

/**
 * Renders plain prose with clickable [[Entry Title]] wikilinks.
 * Missing targets are softly styled so authors spot unlinked lore quickly.
 */
export function RichWikiText({ text, wiki, onOpenWiki, className = '' }: RichWikiTextProps) {
  const byTitle = React.useMemo(() => {
    const map = new Map<string, WikiEntry>();
    for (const e of wiki) {
      map.set(e.title.trim().toLowerCase(), e);
    }
    return map;
  }, [wiki]);

  const paragraphs = text.split(/\n{2,}/);

  return (
    <div className={`space-y-4 ${className}`}>
      {paragraphs.map((para, pIdx) => {
        const parts: React.ReactNode[] = [];
        const regex = /\[\[([^\]]+)\]\]/g;
        let lastIndex = 0;
        let match: RegExpExecArray | null;
        let keyIdx = 0;

        while ((match = regex.exec(para)) !== null) {
          if (match.index > lastIndex) {
            parts.push(para.slice(lastIndex, match.index));
          }
          const raw = match[1].split('|');
          const targetName = raw[0].trim();
          const displayLabel = (raw[1] ?? raw[0]).trim();
          const found = byTitle.get(targetName.toLowerCase());

          if (found) {
            parts.push(
              <button
                key={`wl_${pIdx}_${keyIdx++}`}
                type="button"
                onClick={() => onOpenWiki(found.id)}
                className="inline font-medium text-[#8B3D27] underline decoration-[#8B3D27]/35 underline-offset-4 hover:decoration-[#8B3D27] dark:text-[#DF977F] dark:decoration-[#DF977F]/35 dark:hover:decoration-[#DF977F] transition-colors cursor-pointer"
              >
                {displayLabel}
              </button>
            );
          } else {
            parts.push(
              <span
                key={`wl_miss_${pIdx}_${keyIdx++}`}
                title="Entri belum ada di Wiki"
                className="inline underline decoration-dashed decoration-[#A65F21]/60 underline-offset-4 text-[#A65F21] dark:text-[#E5B076]"
              >
                {displayLabel}
              </span>
            );
          }
          lastIndex = regex.lastIndex;
        }
        if (lastIndex < para.length) {
          parts.push(para.slice(lastIndex));
        }

        // Preserve single line breaks inside paragraphs
        const expanded: React.ReactNode[] = [];
        parts.forEach((node, idx) => {
          if (typeof node === 'string' && node.includes('\n')) {
            const lines = node.split('\n');
            lines.forEach((ln, li) => {
              if (li > 0) expanded.push(<br key={`br_${pIdx}_${idx}_${li}`} />);
              expanded.push(ln);
            });
          } else {
            expanded.push(node);
          }
        });

        return (
          <p key={`p_${pIdx}`} className="leading-relaxed">
            {expanded}
          </p>
        );
      })}
    </div>
  );
}
