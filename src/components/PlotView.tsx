import { useMemo, useRef, useState } from 'react';
import type { AppView, Chapter, PlotEdge, WikiEntry, WorldProject } from '../types';
import {
  AlignLeft,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Calendar,
  Download,
  Eraser,
  GitBranch,
  Globe,
  Inbox,
  Link2,
  Plus,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { uid } from '../lib/labels';
import { FlowNextBanner } from './FlowNextBanner';

interface PlotViewProps {
  project: WorldProject;
  onOpenWiki: (entryId: string) => void;
  onMoveNode: (entryId: string, x: number, y: number) => void;
  onAddEdge: (edge: PlotEdge) => void;
  onDeleteEdge: (edgeId: string) => void;
  onCreateEvent: (entry: WikiEntry) => void;
  onUpdateEntry: (entry: WikiEntry) => void;
  onDeleteEntry?: (entryId: string) => void;
  onJumpToChapter: (chapterId: string) => void;
  onAddChapter: (chapter: Chapter) => void;
  onNavigate?: (view: AppView) => void;
}

export function PlotView({
  project,
  onOpenWiki,
  onMoveNode,
  onAddEdge,
  onDeleteEdge,
  onCreateEvent,
  onUpdateEntry,
  onDeleteEntry,
  onJumpToChapter,
  onAddChapter,
  onNavigate,
}: PlotViewProps) {
  const [subMode, setSubMode] = useState<'graph' | 'timeline' | 'calendar'>('graph');
  const [showInbox, setShowInbox] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [connectFromId, setConnectFromId] = useState<string | null>(null);
  const [linkModal, setLinkModal] = useState<{
    eventId: string;
    kind: 'character' | 'wiki' | 'chapter';
  } | null>(null);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const events = useMemo(
    () =>
      project.wiki
        .filter((w) => w.category === 'event')
        .sort((a, b) => (a.timelineOrder ?? 0) - (b.timelineOrder ?? 0)),
    [project.wiki]
  );

  const handleAddEvent = () => {
    const idx = events.length;
    const entry: WikiEntry = {
      id: uid('ev'),
      title: '',
      category: 'event',
      subtitle: 'Peristiwa',
      summary: '',
      body: '',
      attributes: {},
      act: 1,
      timelineOrder: idx + 1,
      dateLabel: '',
      linkedCharacterIds: [],
      linkedWikiIds: [],
      graphX: 48 + (idx % 2) * 32,
      graphY: 90 + (idx % 3) * 44,
      updatedAt: new Date().toISOString(),
    };
    onCreateEvent(entry);
    setSelectedId(entry.id);
  };

  const handleCreateChapterFromEvent = (ev: WikiEntry) => {
    const num = project.chapters.length + 1;
    const chId = uid('ch');
    const noteLines = [
      ev.dateLabel ? `Tanggal: ${ev.dateLabel}` : null,
      ev.body || ev.summary || null,
    ].filter(Boolean);
    const chapter: Chapter = {
      id: chId,
      title: ev.title.trim() || `Bab ${num}`,
      act: ev.act ?? 1,
      status: 'draft',
      content: '',
      notes: noteLines.join('\n'),
      linkedEntryIds: Array.from(
        new Set([
          ev.id,
          ...(ev.linkedCharacterIds || []),
          ...(ev.linkedWikiIds || []),
        ])
      ),
      updatedAt: new Date().toISOString(),
    };
    onAddChapter(chapter);
    onUpdateEntry({ ...ev, linkedChapterId: chId });
    onJumpToChapter(chId);
  };

  const handleClearCanvas = () => {
    if (selectedId) {
      project.edges
        .filter((e) => e.fromId === selectedId || e.toId === selectedId)
        .forEach((e) => onDeleteEdge(e.id));
    } else {
      project.edges.forEach((e) => onDeleteEdge(e.id));
    }
    setConnectFromId(null);
  };

  const handleReorderEvent = (eventId: string, dir: 'up' | 'down') => {
    const idx = events.findIndex((e) => e.id === eventId);
    if (idx === -1) return;
    const swap = dir === 'up' ? idx - 1 : idx + 1;
    if (swap < 0 || swap >= events.length) return;
    const ordered = [...events];
    [ordered[idx], ordered[swap]] = [ordered[swap], ordered[idx]];
    ordered.forEach((ev, i) => {
      const nextOrder = i + 1;
      if (ev.timelineOrder !== nextOrder) {
        onUpdateEntry({ ...ev, timelineOrder: nextOrder });
      }
    });
  };

  const handleDeleteEvent = (eventId: string) => {
    if (!onDeleteEntry) return;
    if (selectedId === eventId) setSelectedId(null);
    if (connectFromId === eventId) setConnectFromId(null);
    onDeleteEntry(eventId);
  };

  const handleExportPng = () => {
    const maxX = Math.max(920, ...events.map((e) => e.graphX + 290));
    const maxY = Math.max(660, ...events.map((e) => e.graphY + 240));
    const width = Math.min(2000, maxX);
    const height = Math.min(1600, maxY);
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const ctx = c.getContext('2d');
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

    const wrapText = (text: string, maxWidth: number, maxLines: number) => {
      const words = text.split(/\s+/).filter(Boolean);
      const lines: string[] = [];
      let line = '';
      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (ctx.measureText(test).width > maxWidth && line) {
          lines.push(line);
          line = word;
          if (lines.length === maxLines) break;
        } else {
          line = test;
        }
      }
      if (line && lines.length < maxLines) lines.push(line);
      return lines;
    };

    ctx.strokeStyle = '#C96D51';
    ctx.lineWidth = 2.2;
    project.edges.forEach((ed) => {
      const a = events.find((e) => e.id === ed.fromId);
      const b = events.find((e) => e.id === ed.toId);
      if (!a || !b) return;
      const x1 = a.graphX + 120;
      const y1 = a.graphY + 95;
      const x2 = b.graphX + 120;
      const y2 = b.graphY + 95;
      ctx.save();
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.restore();
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      ctx.fillStyle = '#C96D51';
      ctx.beginPath();
      ctx.moveTo(mx + Math.cos(angle) * 7, my + Math.sin(angle) * 7);
      ctx.lineTo(mx + Math.cos(angle + 2.5) * 7, my + Math.sin(angle + 2.5) * 7);
      ctx.lineTo(mx + Math.cos(angle - 2.5) * 7, my + Math.sin(angle - 2.5) * 7);
      ctx.closePath();
      ctx.fill();
    });

    events.forEach((ev) => {
      ctx.fillStyle = '#fff9f5';
      ctx.strokeStyle = '#d97a5e';
      ctx.lineWidth = 1.8;
      ctx.fillRect(ev.graphX, ev.graphY, 240, 185);
      ctx.strokeRect(ev.graphX, ev.graphY, 240, 185);

      // Act badge
      const actLabel = `Babak ${ev.act === 2 ? 'II' : ev.act === 3 ? 'III' : 'I'}`;
      ctx.fillStyle = '#f5e9e3';
      ctx.fillRect(ev.graphX + 168, ev.graphY + 12, 58, 20);
      ctx.fillStyle = '#8b3d27';
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText(actLabel, ev.graphX + 177, ev.graphY + 25);

      ctx.fillStyle = '#2a1f1a';
      ctx.font = 'bold 14px Georgia, serif';
      const title = (ev.title || 'Peristiwa Tanpa Judul').slice(0, 22);
      ctx.fillText(title, ev.graphX + 14, ev.graphY + 28);

      ctx.fillStyle = '#8c7b6e';
      ctx.font = '11px sans-serif';
      if (ev.dateLabel) {
        ctx.fillText(ev.dateLabel.slice(0, 28), ev.graphX + 14, ev.graphY + 52);
      }

      ctx.fillStyle = '#5c4e43';
      ctx.font = 'italic 12px Georgia, serif';
      const snippet = wrapText(ev.body || ev.summary || '', 212, 5);
      snippet.forEach((ln, i) => {
        ctx.fillText(ln, ev.graphX + 14, ev.graphY + 76 + i * 18);
      });
    });

    const a = document.createElement('a');
    a.href = c.toDataURL('image/png');
    a.download = `alur-plot-${project.title.toLowerCase().replace(/\s+/g, '-')}.png`;
    a.click();
  };

  const toggleLinkOnEvent = (
    eventId: string,
    kind: 'character' | 'wiki',
    targetId: string
  ) => {
    const ev = events.find((e) => e.id === eventId);
    if (!ev) return;
    if (kind === 'character') {
      const cur = ev.linkedCharacterIds || [];
      onUpdateEntry({
        ...ev,
        linkedCharacterIds: cur.includes(targetId)
          ? cur.filter((x) => x !== targetId)
          : [...cur, targetId],
      });
    } else {
      const cur = ev.linkedWikiIds || [];
      onUpdateEntry({
        ...ev,
        linkedWikiIds: cur.includes(targetId)
          ? cur.filter((x) => x !== targetId)
          : [...cur, targetId],
      });
    }
  };

  return (
    <main className="mx-auto max-w-5xl px-4 md:px-6 pt-3 pb-6">
      <div className="flex items-center justify-between gap-2 mb-3.5">
        <h1 className="font-display text-[30px] leading-tight font-bold text-[#2A1F1A] dark:text-[#F5ECE4]">
          Alur
        </h1>
        <div className="inline-flex p-1 rounded-xl bg-[#F0ECE6] dark:bg-[#2A201C] gap-0.5">
          {[
            { id: 'graph', icon: GitBranch, label: 'Peta Plot' },
            { id: 'timeline', icon: AlignLeft, label: 'Linimasa' },
            { id: 'calendar', icon: Calendar, label: 'Babak' },
          ].map((m) => {
            const Icon = m.icon;
            const active = subMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                aria-label={m.label}
                onClick={() => setSubMode(m.id as typeof subMode)}
                className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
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

      {subMode === 'graph' && (
        <div
          ref={canvasRef}
          className="relative dot-grid-canvas rounded-3xl border border-[#EFE6DC] dark:border-[#342822] min-h-[calc(100dvh-215px)] overflow-auto touch-none"
          onPointerMove={(e) => {
            if (!dragRef.current) return;
            const dx = e.clientX - dragRef.current.startX;
            const dy = e.clientY - dragRef.current.startY;
            onMoveNode(
              dragRef.current.id,
              Math.max(12, dragRef.current.origX + dx),
              Math.max(12, dragRef.current.origY + dy)
            );
          }}
          onPointerUp={() => {
            dragRef.current = null;
          }}
          onPointerCancel={() => {
            dragRef.current = null;
          }}
          onClick={() => {
            setSelectedId(null);
            setConnectFromId(null);
          }}
        >
          {connectFromId && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="sticky top-3 left-3 right-3 z-30 mx-3 mt-3 inline-flex items-center justify-between gap-3 rounded-xl bg-[#8B3D27] text-white px-3.5 py-2 shadow-lg max-w-[calc(100%-24px)]"
            >
              <span className="text-xs font-medium truncate">
                Ketuk kartu peristiwa lain untuk menghubungkan alur
              </span>
              <button
                type="button"
                onClick={() => setConnectFromId(null)}
                className="text-[11px] font-bold underline shrink-0 cursor-pointer"
              >
                Batal
              </button>
            </div>
          )}
          <svg className="absolute inset-0 w-full h-full pointer-events-none min-w-[700px] min-h-[600px]">
            {project.edges.map((ed) => {
              const a = events.find((e) => e.id === ed.fromId);
              const b = events.find((e) => e.id === ed.toId);
              if (!a || !b) return null;
              return (
                <line
                  key={ed.id}
                  x1={a.graphX + 120}
                  y1={a.graphY + 95}
                  x2={b.graphX + 120}
                  y2={b.graphY + 95}
                  stroke="#C96D51"
                  strokeWidth="2"
                  strokeDasharray="6 4"
                />
              );
            })}
          </svg>

          {events.length === 0 && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
              <div className="pointer-events-auto max-w-xs text-center rounded-2xl border border-dashed border-[#D8C5B6] dark:border-[#4A3830] bg-[#FFFDF9]/95 dark:bg-[#241C18]/95 px-6 py-7 shadow-sm">
                <p className="font-display text-base font-semibold text-[#2A1F1A] dark:text-[#F5ECE4]">
                  Mulai dari Peristiwa Pertama
                </p>
                <p className="text-xs text-[#8C7B6E] dark:text-[#B5A598] mt-1.5 leading-relaxed">
                  Buat kartu adegan, pilih Babak I–III, tautkan tokoh &amp; wiki, lalu ketuk <strong>Jadikan Bab</strong> untuk langsung menulis di Atelier.
                </p>
                <button
                  type="button"
                  onClick={handleAddEvent}
                  className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#8B3D27] hover:bg-[#73301E] text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Buat Peristiwa Pertama
                </button>
              </div>
            </div>
          )}

          {events.map((ev) => {
            const isSel = selectedId === ev.id;
            const isConnSrc = connectFromId === ev.id;
            const linkedChars = (ev.linkedCharacterIds || [])
              .map((id) => project.wiki.find((w) => w.id === id))
              .filter(Boolean) as WikiEntry[];
            const linkedWikis = (ev.linkedWikiIds || [])
              .map((id) => project.wiki.find((w) => w.id === id))
              .filter(Boolean) as WikiEntry[];
            const linkedChapter = ev.linkedChapterId
              ? project.chapters.find((c) => c.id === ev.linkedChapterId)
              : undefined;

            return (
              <div
                key={ev.id}
                style={{ left: ev.graphX, top: ev.graphY }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (connectFromId && connectFromId !== ev.id) {
                    onAddEdge({
                      id: uid('ed'),
                      fromId: connectFromId,
                      toId: ev.id,
                      relation: 'follows',
                    });
                    setConnectFromId(null);
                  } else {
                    setSelectedId(ev.id);
                  }
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  dragRef.current = {
                    id: ev.id,
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: ev.graphX,
                    origY: ev.graphY,
                  };
                }}
                className={`absolute w-[240px] rounded-2xl border-2 p-3.5 shadow-sm select-none bg-[#FFF9F4] dark:bg-[#271E19] ${
                  isConnSrc
                    ? 'border-[#8B3D27] ring-2 ring-[#DF977F]'
                    : isSel
                    ? 'border-[#D97A5E]'
                    : 'border-[#E7B6A5] dark:border-[#694338]'
                }`}
              >
                <button
                  type="button"
                  title="Hubungkan ke peristiwa lain"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    setConnectFromId((cur) => (cur === ev.id ? null : ev.id));
                  }}
                  className="absolute -right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-white dark:bg-[#2A201B] border border-[#D97A5E] text-[#C96D51] flex items-center justify-center text-[10px] font-bold cursor-pointer"
                >
                  ›
                </button>

                <div className="flex items-center gap-1.5 mb-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#E07A57] shrink-0" />
                  <input
                    value={ev.title}
                    placeholder="Peristiwa Tanpa Judul"
                    onPointerDown={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      onUpdateEntry({ ...ev, title: e.target.value })
                    }
                    className="flex-1 min-w-0 font-display text-sm font-semibold bg-transparent text-[#2A1F1A] dark:text-[#F5ECE4] placeholder:text-[#C5B3A5] focus:outline-none"
                  />
                  <select
                    aria-label="Pilih Babak"
                    value={ev.act ?? 1}
                    onPointerDown={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      onUpdateEntry({
                        ...ev,
                        act: Number(e.target.value) as 1 | 2 | 3,
                      })
                    }
                    className="text-[10px] font-bold text-[#8B3D27] dark:text-[#DF977F] bg-[#F5E9E3] dark:bg-[#3A251E] rounded-md px-1 py-0.5 cursor-pointer"
                  >
                    <option value={1}>I</option>
                    <option value={2}>II</option>
                    <option value={3}>III</option>
                  </select>
                  <button
                    type="button"
                    aria-label="Hubungkan peristiwa"
                    title="Hubungkan ke peristiwa lain"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      setConnectFromId((cur) => (cur === ev.id ? null : ev.id));
                    }}
                    className={`p-1 rounded-md cursor-pointer ${
                      isConnSrc
                        ? 'bg-[#8B3D27] text-white'
                        : 'text-[#9C8B7D] hover:text-[#8B3D27]'
                    }`}
                  >
                    <Link2 className="w-3.5 h-3.5" />
                  </button>
                  {onDeleteEntry && (
                    <button
                      type="button"
                      aria-label="Hapus peristiwa"
                      title="Hapus peristiwa"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteEvent(ev.id);
                      }}
                      className="p-1 rounded-md text-[#B8A596] hover:text-[#A63A24] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5 rounded-lg border border-dashed border-[#DFCBC0] dark:border-[#4A3830] px-2.5 py-1.5 mb-2">
                  <Calendar className="w-3 h-3 text-[#B89D8B] shrink-0" />
                  <input
                    value={ev.dateLabel || ''}
                    placeholder="Tambah Tanggal"
                    onPointerDown={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      onUpdateEntry({ ...ev, dateLabel: e.target.value })
                    }
                    className="w-full text-[11px] bg-transparent text-[#5C4E43] dark:text-[#D9C9BC] placeholder:text-[#B8A596] focus:outline-none"
                  />
                </div>

                <textarea
                  rows={2}
                  value={ev.body || ev.summary}
                  placeholder="Tulis detail adegan di sini..."
                  onPointerDown={(e) => e.stopPropagation()}
                  onChange={(e) =>
                    onUpdateEntry({
                      ...ev,
                      body: e.target.value,
                      summary: e.target.value.slice(0, 120),
                    })
                  }
                  className="w-full font-display italic text-xs bg-transparent border-b border-[#EFE3DA] dark:border-[#3A2C25] pb-2 mb-2 text-[#5C4E43] dark:text-[#D9C9BC] placeholder:text-[#C5B3A5] resize-none focus:outline-none"
                />

                {/* Linked Characters Row */}
                <div className="flex items-center gap-1.5 mb-1.5 flex-wrap">
                  <User className="w-3 h-3 text-[#5C4E43] dark:text-[#B5A598] shrink-0" />
                  {linkedChars.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => onOpenWiki(ch.id)}
                      className="text-[10px] font-medium text-[#8B3D27] dark:text-[#DF977F] hover:underline cursor-pointer"
                    >
                      {ch.title || 'Tokoh'}
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-label="Tautkan karakter"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      setLinkModal({ eventId: ev.id, kind: 'character' });
                    }}
                    className="w-5 h-5 rounded-full bg-[#F5E9E3] dark:bg-[#3A251E] text-[#8B3D27] dark:text-[#DF977F] flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>

                {/* Linked Wiki / Location Row */}
                <div className="flex items-center gap-1.5 mb-2 flex-wrap">
                  <Globe className="w-3 h-3 text-[#5C4E43] dark:text-[#B5A598] shrink-0" />
                  {linkedWikis.map((wk) => (
                    <button
                      key={wk.id}
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => onOpenWiki(wk.id)}
                      className="text-[10px] font-medium text-[#8B3D27] dark:text-[#DF977F] hover:underline cursor-pointer"
                    >
                      {wk.title || 'Wiki'}
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-label="Tautkan wiki"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      setLinkModal({ eventId: ev.id, kind: 'wiki' });
                    }}
                    className="w-5 h-5 rounded-full bg-[#F5E9E3] dark:bg-[#3A251E] text-[#8B3D27] dark:text-[#DF977F] flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>

                {/* Direct Plot <-> Atelier Chapter Bridge */}
                <div className="pt-2 border-t border-[#EFE3DA] dark:border-[#3A2C25] flex items-center gap-1.5">
                  {linkedChapter ? (
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onJumpToChapter(linkedChapter.id);
                      }}
                      className="flex-1 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#8B3D27] text-white text-[10px] font-semibold truncate cursor-pointer"
                    >
                      <BookOpen className="w-3 h-3 shrink-0" />
                      <span className="truncate">Buka: {linkedChapter.title}</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCreateChapterFromEvent(ev);
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-[#F5E9E3] dark:bg-[#3A251E] text-[#8B3D27] dark:text-[#DF977F] text-[10px] font-semibold hover:bg-[#EEDAD0] cursor-pointer"
                      >
                        <BookOpen className="w-3 h-3" />
                        Jadikan Bab
                      </button>
                      {project.chapters.length > 0 && (
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            setLinkModal({ eventId: ev.id, kind: 'chapter' });
                          }}
                          className="px-2 py-1.5 rounded-lg border border-[#E6D5C8] dark:border-[#4A3830] text-[10px] font-medium text-[#6E6259] dark:text-[#C4B5A7] cursor-pointer"
                        >
                          Tautkan
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowInbox((v) => !v);
            }}
            aria-label="Daftar peristiwa"
            className="absolute left-3.5 top-3.5 w-11 h-11 rounded-2xl bg-white dark:bg-[#2A201B] border border-[#EAE0D5] dark:border-[#3A2E28] shadow-sm flex items-center justify-center text-[#8B3D27] dark:text-[#DF977F] z-20 cursor-pointer"
          >
            <Inbox className="w-5 h-5" />
          </button>

          {showInbox && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute left-3.5 top-16 w-60 max-h-64 overflow-y-auto rounded-2xl bg-white dark:bg-[#241C18] border border-[#EAE0D5] dark:border-[#3A2E28] shadow-lg p-3 z-30 space-y-1.5"
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#8C7B6E]">
                  Peristiwa ({events.length})
                </span>
                <button
                  type="button"
                  onClick={() => setShowInbox(false)}
                  className="p-0.5 text-[#9C8B7D] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {events.length === 0 ? (
                <p className="text-xs italic text-[#9C8B7D] py-2">
                  Tekan tombol + di kanan atas untuk menambah peristiwa baru.
                </p>
              ) : (
                events.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(ev.id);
                      setShowInbox(false);
                    }}
                    className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-[#F8EFEA] dark:hover:bg-[#34211B] text-xs font-medium cursor-pointer"
                  >
                    {ev.title || 'Peristiwa Tanpa Judul'}
                  </button>
                ))
              )}
            </div>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleAddEvent();
            }}
            aria-label="Tambah peristiwa baru"
            className="absolute right-3.5 top-3.5 w-11 h-11 rounded-2xl bg-white dark:bg-[#2A201B] border border-[#EAE0D5] dark:border-[#3A2E28] shadow-sm flex items-center justify-center text-[#8B3D27] dark:text-[#DF977F] z-20 cursor-pointer"
          >
            <Plus className="w-5 h-5" />
          </button>

          <div className="absolute right-3.5 bottom-3.5 z-20 flex flex-col gap-1.5 p-1.5 rounded-2xl bg-[#F4ECE4]/95 dark:bg-[#2C211C]/95 border border-[#E5D7C9] dark:border-[#3E3029] shadow-md">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleClearCanvas();
              }}
              aria-label="Hapus garis koneksi"
              title="Hapus Garis Koneksi"
              className="w-10 h-10 rounded-xl bg-white dark:bg-[#362822] text-[#D32F2F] flex items-center justify-center shadow-sm cursor-pointer"
            >
              <Eraser className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleExportPng();
              }}
              aria-label="Unduh alur plot PNG"
              title="Unduh PNG"
              className="w-10 h-10 rounded-xl bg-[#8B3D27] hover:bg-[#73301E] text-white flex items-center justify-center shadow-sm cursor-pointer"
            >
              <Download className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {subMode === 'timeline' && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={handleAddEvent}
            className="w-full py-4 rounded-2xl border-2 border-dashed border-[#E6DCD1] dark:border-[#3E312B] bg-[#FCF9F5] dark:bg-[#211A16] font-display text-sm text-[#A99A8D] hover:border-[#8B3D27] hover:text-[#8B3D27] cursor-pointer"
          >
            + Tambah Peristiwa ke Linimasa
          </button>
          {events.map((ev, idx) => {
            const linkedChapter = ev.linkedChapterId
              ? project.chapters.find((c) => c.id === ev.linkedChapterId)
              : undefined;
            return (
              <div
                key={ev.id}
                className="rounded-2xl border border-[#EAE0D5] dark:border-[#3A2E28] bg-white dark:bg-[#241C18] p-4 flex items-start gap-3"
              >
                <div className="w-7 h-7 rounded-full bg-[#F5E9E3] dark:bg-[#34211B] text-[#8B3D27] dark:text-[#DF977F] text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                  {idx + 1}
                </div>
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onOpenWiki(ev.id)}
                    className="font-display text-base font-semibold text-[#2A1F1A] dark:text-[#F5ECE4] hover:text-[#8B3D27] cursor-pointer text-left"
                  >
                    {ev.title || 'Peristiwa Tanpa Judul'}
                  </button>
                  <div className="text-[11px] text-[#8B3D27] dark:text-[#DF977F]">
                    Babak {ev.act === 2 ? 'II' : ev.act === 3 ? 'III' : 'I'}
                    {ev.dateLabel ? ` · ${ev.dateLabel}` : ''}
                  </div>
                  {(ev.body || ev.summary) && (
                    <p className="text-xs text-[#7D6F63] dark:text-[#B5A598] mt-1">
                      {ev.body || ev.summary}
                    </p>
                  )}
                  <div className="mt-2.5 flex items-center gap-2">
                    {linkedChapter ? (
                      <button
                        type="button"
                        onClick={() => onJumpToChapter(linkedChapter.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#8B3D27] text-white text-[11px] font-medium cursor-pointer"
                      >
                        <BookOpen className="w-3 h-3" /> Buka: {linkedChapter.title}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleCreateChapterFromEvent(ev)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F5E9E3] dark:bg-[#3A251E] text-[#8B3D27] dark:text-[#DF977F] text-[11px] font-medium cursor-pointer"
                      >
                        <BookOpen className="w-3 h-3" /> Jadikan Bab di Atelier
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex flex-col items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleReorderEvent(ev.id, 'up')}
                    aria-label="Geser ke atas"
                    className="w-7 h-7 rounded-lg border border-[#EAE0D5] dark:border-[#3A2E28] flex items-center justify-center text-[#7D6F63] hover:text-[#8B3D27] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === events.length - 1}
                    onClick={() => handleReorderEvent(ev.id, 'down')}
                    aria-label="Geser ke bawah"
                    className="w-7 h-7 rounded-lg border border-[#EAE0D5] dark:border-[#3A2E28] flex items-center justify-center text-[#7D6F63] hover:text-[#8B3D27] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  {onDeleteEntry && (
                    <button
                      type="button"
                      onClick={() => handleDeleteEvent(ev.id)}
                      aria-label="Hapus peristiwa"
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-[#B8A596] hover:text-[#A63A24] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {subMode === 'calendar' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {([1, 2, 3] as const).map((act) => {
            const actEvents = events.filter((e) => (e.act ?? 1) === act);
            const actChapters = project.chapters.filter((c) => c.act === act);
            return (
              <div
                key={act}
                className="rounded-2xl border border-[#EAE0D5] dark:border-[#3A2E28] bg-white dark:bg-[#241C18] p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-[#8B3D27] dark:text-[#DF977F]">
                    Babak {act === 1 ? 'I' : act === 2 ? 'II' : 'III'}
                  </h2>
                  <span className="text-xs text-[#9C8B7D] tabular-nums">
                    {actEvents.length} peristiwa · {actChapters.length} bab
                  </span>
                </div>
                {actEvents.length === 0 ? (
                  <p className="text-xs italic text-[#A99A8D] py-4 text-center">
                    Belum ada peristiwa.
                  </p>
                ) : (
                  actEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="p-3 rounded-xl border border-[#EFE6DC] dark:border-[#342822] space-y-2"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenWiki(ev.id)}
                        className="w-full text-left cursor-pointer"
                      >
                        <div className="font-display text-sm font-semibold text-[#2A1F1A] dark:text-[#F5ECE4]">
                          {ev.title || 'Peristiwa Tanpa Judul'}
                        </div>
                        {ev.dateLabel && (
                          <div className="text-[11px] text-[#8C7B6E] mt-0.5">
                            {ev.dateLabel}
                          </div>
                        )}
                      </button>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            ev.linkedChapterId &&
                            project.chapters.some((c) => c.id === ev.linkedChapterId)
                              ? onJumpToChapter(ev.linkedChapterId)
                              : handleCreateChapterFromEvent(ev)
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#8B3D27] dark:text-[#DF977F] hover:underline cursor-pointer"
                        >
                          <BookOpen className="w-3 h-3" />
                          {ev.linkedChapterId &&
                          project.chapters.some((c) => c.id === ev.linkedChapterId)
                            ? 'Buka Bab Terkait'
                            : 'Jadikan Bab'}
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          <select
                            aria-label="Pindah Babak"
                            value={ev.act ?? 1}
                            onChange={(e) =>
                              onUpdateEntry({
                                ...ev,
                                act: Number(e.target.value) as 1 | 2 | 3,
                              })
                            }
                            className="text-[10px] font-bold text-[#8B3D27] dark:text-[#DF977F] bg-[#F5E9E3] dark:bg-[#3A251E] rounded-md px-1.5 py-0.5 cursor-pointer"
                          >
                            <option value={1}>I</option>
                            <option value={2}>II</option>
                            <option value={3}>III</option>
                          </select>
                          {onDeleteEntry && (
                            <button
                              type="button"
                              aria-label="Hapus peristiwa"
                              onClick={() => handleDeleteEvent(ev.id)}
                              className="p-1 text-[#B8A596] hover:text-[#A63A24] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Link Modal for Event Cards */}
      {linkModal && (
        <div
          className="fixed inset-0 z-[70] bg-[#2A1F1A]/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setLinkModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm max-h-[85dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-[#FFFDF9] dark:bg-[#241C18] border border-[#E4D7C8] dark:border-[#3A2E28] p-5 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))]"
          >
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-lg font-semibold">
                {linkModal.kind === 'character'
                  ? 'Tautkan Karakter'
                  : linkModal.kind === 'chapter'
                  ? 'Tautkan ke Bab Atelier'
                  : 'Tautkan Wiki / Lokasi'}
              </h2>
              <button
                type="button"
                onClick={() => setLinkModal(null)}
                className="p-1 text-[#7D6F63] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="max-h-60 overflow-y-auto space-y-1.5">
              {linkModal.kind === 'chapter' ? (
                project.chapters.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      const ev = events.find((e) => e.id === linkModal.eventId);
                      if (ev) onUpdateEntry({ ...ev, linkedChapterId: ch.id });
                      setLinkModal(null);
                    }}
                    className="w-full text-left px-3.5 py-2.5 rounded-xl border border-[#EAE0D5] dark:border-[#3A2E28] hover:border-[#8B3D27] text-sm cursor-pointer"
                  >
                    {ch.title}
                  </button>
                ))
              ) : (
                project.wiki
                  .filter((w) =>
                    linkModal.kind === 'character'
                      ? w.category === 'character'
                      : w.category !== 'character' && w.category !== 'event'
                  )
                  .map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => {
                        toggleLinkOnEvent(linkModal.eventId, linkModal.kind as 'character' | 'wiki', w.id);
                        setLinkModal(null);
                      }}
                      className="w-full text-left px-3.5 py-2.5 rounded-xl border border-[#EAE0D5] dark:border-[#3A2E28] hover:border-[#8B3D27] text-sm cursor-pointer"
                    >
                      {w.title || 'Tanpa Judul'}
                    </button>
                  ))
              )}
              {linkModal.kind !== 'chapter' &&
                project.wiki.filter((w) =>
                  linkModal.kind === 'character'
                    ? w.category === 'character'
                    : w.category !== 'character' && w.category !== 'event'
                ).length === 0 && (
                  <p className="text-xs italic text-[#9C8B7D] py-4 text-center">
                    Belum ada data untuk ditautkan.
                  </p>
                )}
            </div>
          </div>
        </div>
      )}
      {onNavigate && (
        <FlowNextBanner
          stepLabel="Langkah 4 → 5"
          hint="Alur mulai terbentuk? Ketuk Jadikan Bab pada kartu peristiwa, atau langsung buka Atelier untuk menulis."
          ctaLabel="Lanjut ke Atelier"
          onAction={() => onNavigate('atelier')}
        />
      )}
    </main>
  );
}
