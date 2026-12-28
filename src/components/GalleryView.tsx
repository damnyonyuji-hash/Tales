import { useRef, useState } from 'react';
import type {
  MoodboardItem,
  MoodboardItemKind,
  MoodboardStroke,
  WorldProject,
} from '../types';
import {
  ArrowUpRight,
  Download,
  FileText,
  Globe,
  Image as ImageIcon,
  LayoutGrid,
  Pencil,
  Plus,
  Quote,
  StickyNote,
  Table2,
  Trash2,
  Type,
  Undo2,
  Users,
  X,
} from 'lucide-react';
import { uid } from '../lib/labels';

const DRAW_COLORS = ['#8B3D27', '#2A1F1A', '#2E473B', '#2B3A55', '#C59D52'];
const NOTE_COLORS = ['#F6E9C3', '#F8DFD6', '#DFECE3', '#E4E9F2', '#FFFFFF'];

interface GalleryViewProps {
  project: WorldProject;
  onUpdateMoodboard: (
    items: MoodboardItem[],
    strokes: MoodboardStroke[]
  ) => void;
  onOpenWiki: (wikiId: string) => void;
}

function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 900;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * scale));
        c.height = Math.max(1, Math.round(img.height * scale));
        const ctx = c.getContext('2d');
        if (!ctx) return reject(new Error('Canvas unavailable'));
        ctx.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function GalleryView({
  project,
  onUpdateMoodboard,
  onOpenWiki,
}: GalleryViewProps) {
  const items = project.moodboardItems || [];
  const strokes = project.moodboardStrokes || [];

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [drawMode, setDrawMode] = useState(false);
  const [drawColor, setDrawColor] = useState(DRAW_COLORS[0]);
  const [drawWidth, setDrawWidth] = useState(2.5);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeStroke, setActiveStroke] = useState<MoodboardStroke | null>(null);
  const [showLinkPicker, setShowLinkPicker] = useState<'wiki' | 'character' | null>(null);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const addItem = (
    kind: MoodboardItemKind,
    extra: Partial<MoodboardItem> = {}
  ) => {
    const idx = items.length;
    const item: MoodboardItem = {
      id: uid('mb'),
      kind,
      x: 40 + (idx % 3) * 32,
      y: 50 + (idx % 4) * 36,
      w: kind === 'quote' || kind === 'note' ? 190 : kind === 'text' ? 160 : 180,
      text:
        kind === 'quote'
          ? '“Tulis kutipan adegan atau tema...”'
          : kind === 'note'
          ? 'Catatan ide...'
          : kind === 'text'
          ? 'Judul / Teks'
          : kind === 'table'
          ? 'Kolom 1 | Nilai 1\nKolom 2 | Nilai 2'
          : kind === 'arrow'
          ? ''
          : 'Kartu',
      color: kind === 'note' ? '#F6E9C3' : '#FFFFFF',
      ...extra,
    };
    onUpdateMoodboard([...items, item], strokes);
    setSelectedId(item.id);
    setPaletteOpen(false);
    setDrawMode(false);
  };

  const updateItem = (id: string, patch: Partial<MoodboardItem>) => {
    onUpdateMoodboard(
      items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
      strokes
    );
  };

  const deleteItem = (id: string) => {
    onUpdateMoodboard(
      items.filter((it) => it.id !== id),
      strokes
    );
    if (selectedId === id) setSelectedId(null);
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file);
      addItem('image', { imageUrl: dataUrl, text: file.name.replace(/\.[^.]+$/, ''), w: 200 });
    } catch {
      // Ignore unreadable image
    }
    e.target.value = '';
  };

  const handleExportPng = async () => {
    const width = 1000;
    const height = 760;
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

    // Strokes
    strokes.forEach((s) => {
      if (s.points.length < 2) return;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      s.points.forEach((pt, idx) =>
        idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)
      );
      ctx.stroke();
    });

    const drawWrappedText = (
      text: string,
      x: number,
      y: number,
      maxW: number,
      lineH: number,
      maxLines: number
    ) => {
      const paragraphs = text.split('\n');
      let lineY = y;
      let used = 0;
      for (const para of paragraphs) {
        const words = para.split(' ');
        let line = '';
        for (const word of words) {
          const test = line ? `${line} ${word}` : word;
          if (ctx.measureText(test).width > maxW && line) {
            ctx.fillText(line, x, lineY);
            line = word;
            lineY += lineH;
            used++;
            if (used >= maxLines) return;
          } else {
            line = test;
          }
        }
        if (line && used < maxLines) {
          ctx.fillText(line, x, lineY);
          lineY += lineH;
          used++;
        }
      }
    };

    for (const it of items) {
      if (it.kind === 'arrow') {
        ctx.strokeStyle = '#8B3D27';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(it.x + 10, it.y + 42);
        ctx.lineTo(it.x + 52, it.y + 12);
        ctx.lineTo(it.x + 38, it.y + 12);
        ctx.moveTo(it.x + 52, it.y + 12);
        ctx.lineTo(it.x + 52, it.y + 26);
        ctx.stroke();
        continue;
      }

      if (it.kind === 'image' && it.imageUrl) {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#d7c6b6';
        ctx.lineWidth = 1.5;
        ctx.fillRect(it.x, it.y, it.w, 168);
        ctx.strokeRect(it.x, it.y, it.w, 168);
        try {
          const img = await new Promise<HTMLImageElement>((res, rej) => {
            const el = new Image();
            el.crossOrigin = 'anonymous';
            el.onload = () => res(el);
            el.onerror = rej;
            el.src = it.imageUrl!;
          });
          ctx.drawImage(img, it.x + 8, it.y + 8, it.w - 16, 128);
        } catch {
          ctx.fillStyle = '#efe5d8';
          ctx.fillRect(it.x + 8, it.y + 8, it.w - 16, 128);
        }
        ctx.fillStyle = '#2a1f1a';
        ctx.font = '12px sans-serif';
        ctx.fillText(it.text.slice(0, 28), it.x + 10, it.y + 154);
        continue;
      }

      if (it.kind === 'text') {
        ctx.fillStyle = '#2a1f1a';
        ctx.font = 'bold 18px Georgia, serif';
        drawWrappedText(it.text, it.x + 4, it.y + 24, it.w, 22, 3);
        continue;
      }

      const cardH = it.kind === 'quote' || it.kind === 'note' || it.kind === 'table' ? 112 : 76;
      ctx.fillStyle = it.color || '#ffffff';
      ctx.strokeStyle = it.kind === 'note' ? '#e4ce90' : '#d7c6b6';
      ctx.lineWidth = 1.5;
      ctx.fillRect(it.x, it.y, it.w, cardH);
      ctx.strokeRect(it.x, it.y, it.w, cardH);
      ctx.fillStyle = it.kind === 'note' ? '#3A2B15' : '#2a1f1a';
      ctx.font =
        it.kind === 'quote'
          ? 'italic 13px Georgia, serif'
          : it.kind === 'character' || it.kind === 'wiki'
          ? 'bold 14px Georgia, serif'
          : '12px sans-serif';
      drawWrappedText(it.text, it.x + 12, it.y + 26, it.w - 24, 18, 5);
    }

    const a = document.createElement('a');
    a.href = c.toDataURL('image/png');
    a.download = `moodboard-${project.title.toLowerCase().replace(/\s+/g, '-')}.png`;
    a.click();
  };

  const handleUndoStroke = () => {
    if (strokes.length === 0) return;
    onUpdateMoodboard(items, strokes.slice(0, -1));
  };

  const getLocalPoint = (e: React.PointerEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  return (
    <main className="mx-auto max-w-5xl px-4 md:px-6 pt-3 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
        <h1 className="font-display text-[30px] leading-tight font-bold text-[#2A1F1A] dark:text-[#F5ECE4]">
          Moodboard
        </h1>
        {drawMode && (
          <div className="flex items-center gap-1.5 flex-wrap rounded-2xl border border-[#EAE0D5] dark:border-[#3A2E28] bg-white dark:bg-[#241C18] px-2.5 py-1.5 shadow-sm">
            {DRAW_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Warna ${c}`}
                onClick={() => setDrawColor(c)}
                className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                  drawColor === c ? 'ring-2 ring-offset-1 ring-[#8B3D27] scale-110' : ''
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
            <span className="h-4 w-px bg-[#EAE0D5] dark:bg-[#3A2E28] mx-0.5" />
            {[
              { w: 2, label: 'H' },
              { w: 4, label: 'S' },
              { w: 7, label: 'T' },
            ].map((b) => (
              <button
                key={b.w}
                type="button"
                onClick={() => setDrawWidth(b.w)}
                title={b.w === 2 ? 'Halus' : b.w === 4 ? 'Sedang' : 'Tebal'}
                className={`w-6 h-6 rounded-lg text-[10px] font-bold cursor-pointer ${
                  drawWidth === b.w
                    ? 'bg-[#8B3D27] text-white'
                    : 'text-[#6E6259] hover:bg-[#F5E9E3]'
                }`}
              >
                {b.label}
              </button>
            ))}
            <button
              type="button"
              disabled={strokes.length === 0}
              onClick={handleUndoStroke}
              aria-label="Urungkan goresan"
              title="Urungkan goresan"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[#6E6259] hover:text-[#8B3D27] disabled:opacity-35 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setDrawMode(false)}
              className="px-3 py-1 rounded-xl bg-[#8B3D27] text-white text-xs font-semibold cursor-pointer"
            >
              Selesai
            </button>
          </div>
        )}
      </div>

      {/* Dotted-Grid Moodboard Canvas matching Screenshots 123223 & 123231 */}
      <div
        ref={canvasRef}
        className={`relative dot-grid-canvas rounded-3xl border border-[#EFE6DC] dark:border-[#342822] min-h-[calc(100dvh-210px)] overflow-hidden touch-none ${
          drawMode ? 'cursor-crosshair' : ''
        }`}
        onPointerDown={(e) => {
          if (drawMode) {
            e.currentTarget.setPointerCapture?.(e.pointerId);
            const pt = getLocalPoint(e);
            setActiveStroke({
              id: uid('st'),
              color: drawColor,
              width: drawWidth,
              points: [pt],
            });
          } else {
            setSelectedId(null);
          }
        }}
        onPointerMove={(e) => {
          if (drawMode && activeStroke) {
            const pt = getLocalPoint(e);
            setActiveStroke((prev) =>
              prev ? { ...prev, points: [...prev.points, pt] } : null
            );
            return;
          }
          if (dragRef.current) {
            const dx = e.clientX - dragRef.current.startX;
            const dy = e.clientY - dragRef.current.startY;
            updateItem(dragRef.current.id, {
              x: Math.max(8, dragRef.current.origX + dx),
              y: Math.max(8, dragRef.current.origY + dy),
            });
          }
        }}
        onPointerUp={() => {
          if (drawMode && activeStroke) {
            onUpdateMoodboard(items, [...strokes, activeStroke]);
            setActiveStroke(null);
          }
          dragRef.current = null;
        }}
        onPointerCancel={() => {
          if (drawMode && activeStroke) {
            onUpdateMoodboard(items, [...strokes, activeStroke]);
            setActiveStroke(null);
          }
          dragRef.current = null;
        }}
      >
        {items.length === 0 && strokes.length === 0 && !activeStroke && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
            <div className="max-w-xs text-center rounded-2xl border border-dashed border-[#D8C5B6] dark:border-[#4A3830] bg-[#FFFDF9]/90 dark:bg-[#241C18]/90 px-5 py-6">
              <p className="font-display text-base font-semibold text-[#2A1F1A] dark:text-[#F5ECE4]">
                Kanvas Visual Cerita
              </p>
              <p className="text-xs text-[#8C7B6E] dark:text-[#B5A598] mt-1 leading-relaxed">
                Ketuk tombol <strong>+</strong> di kanan atas untuk menambah foto, kutipan, catatan warna, tabel mini, sketsa bebas, atau tautan wiki &amp; tokoh.
              </p>
            </div>
          </div>
        )}
        {/* Freehand SVG Strokes */}
        <svg className="absolute inset-0 w-full h-full pointer-events-none">
          {[...strokes, ...(activeStroke ? [activeStroke] : [])].map((st) => (
            <polyline
              key={st.id}
              fill="none"
              stroke={st.color}
              strokeWidth={st.width}
              strokeLinecap="round"
              strokeLinejoin="round"
              points={st.points.map((p) => `${p.x},${p.y}`).join(' ')}
            />
          ))}
        </svg>

        {/* Draggable Moodboard Items */}
        {items.map((it) => {
          const isSel = selectedId === it.id;
          return (
            <div
              key={it.id}
              style={{
                left: it.x,
                top: it.y,
                width: it.w,
                backgroundColor:
                  it.kind === 'note'
                    ? it.color || '#F6E9C3'
                    : it.kind === 'card' || it.kind === 'quote' || it.kind === 'table'
                    ? it.color && it.color !== '#FFFFFF'
                      ? it.color
                      : undefined
                    : undefined,
              }}
              onPointerDown={(e) => {
                if (drawMode) return;
                e.stopPropagation();
                setSelectedId(it.id);
                dragRef.current = {
                  id: it.id,
                  startX: e.clientX,
                  startY: e.clientY,
                  origX: it.x,
                  origY: it.y,
                };
              }}
              className={`absolute rounded-2xl select-none transition-shadow ${
                isSel ? 'ring-2 ring-[#8B3D27] shadow-md z-10' : 'shadow-sm'
              } ${
                it.kind === 'text'
                  ? 'bg-transparent p-1'
                  : it.kind === 'note'
                  ? 'border border-[#DECAA0] p-3 text-[#3A2B15]'
                  : it.kind === 'arrow'
                  ? 'bg-transparent p-2 flex items-center justify-center'
                  : 'bg-white dark:bg-[#261D18] border border-[#E7DCD0] dark:border-[#3A2E28] p-3'
              }`}
            >
              {isSel && (
                <>
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => deleteItem(it.id)}
                    aria-label="Hapus item"
                    className="absolute -top-2.5 -right-2.5 w-6 h-6 rounded-full bg-[#A63A24] text-white flex items-center justify-center shadow cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>

                  {it.kind !== 'arrow' && (
                    <div
                      onPointerDown={(e) => e.stopPropagation()}
                      className="absolute -bottom-9 left-0 flex items-center gap-1 rounded-xl bg-white dark:bg-[#241C18] border border-[#EAE0D5] dark:border-[#3A2E28] px-1.5 py-1 shadow-md z-30"
                    >
                      {[
                        { label: 'K', w: 145 },
                        { label: 'S', w: 200 },
                        { label: 'B', w: 270 },
                      ].map((sz) => (
                        <button
                          key={sz.label}
                          type="button"
                          onClick={() => updateItem(it.id, { w: sz.w })}
                          className={`w-5 h-5 rounded text-[9px] font-bold cursor-pointer ${
                            it.w === sz.w ? 'bg-[#8B3D27] text-white' : 'text-[#6E6259]'
                          }`}
                        >
                          {sz.label}
                        </button>
                      ))}
                      {(it.kind === 'note' || it.kind === 'card' || it.kind === 'quote' || it.kind === 'table') && (
                        <>
                          <span className="h-3.5 w-px bg-[#EAE0D5] dark:bg-[#3A2E28] mx-0.5" />
                          {NOTE_COLORS.map((col) => (
                            <button
                              key={col}
                              type="button"
                              aria-label="Ganti warna kartu"
                              onClick={() => updateItem(it.id, { color: col })}
                              className="w-4 h-4 rounded-full border border-black/15 cursor-pointer"
                              style={{ backgroundColor: col }}
                            />
                          ))}
                        </>
                      )}
                    </div>
                  )}
                </>
              )}

              {it.kind === 'image' && it.imageUrl && (
                <img
                  src={it.imageUrl}
                  alt={it.text}
                  referrerPolicy="no-referrer"
                  className="w-full h-36 object-cover rounded-xl mb-1.5 pointer-events-none"
                />
              )}

              {it.kind === 'arrow' ? (
                <ArrowUpRight className="w-12 h-12 text-[#8B3D27]" strokeWidth={1.8} />
              ) : it.kind === 'wiki' || it.kind === 'character' ? (
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => it.linkedId && onOpenWiki(it.linkedId)}
                  className="w-full text-left cursor-pointer"
                >
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#8B3D27] dark:text-[#DF977F]">
                    {it.kind === 'character' ? 'Karakter' : 'Wiki'}
                  </div>
                  <div className="font-display text-sm font-semibold text-[#2A1F1A] dark:text-[#F5ECE4] truncate">
                    {it.text}
                  </div>
                </button>
              ) : it.kind === 'table' ? (
                <div className="space-y-1">
                  <div className="text-[9px] font-bold uppercase tracking-wider text-[#8B3D27]">
                    Tabel / Daftar
                  </div>
                  <textarea
                    rows={3}
                    value={it.text}
                    onPointerDown={(e) => e.stopPropagation()}
                    onChange={(e) => updateItem(it.id, { text: e.target.value })}
                    placeholder="Kunci | Nilai"
                    className="w-full font-mono text-[11px] leading-relaxed bg-transparent resize-none focus:outline-none text-[#2A1F1A] dark:text-[#F5ECE4]"
                  />
                </div>
              ) : it.kind === 'quote' ? (
                <textarea
                  rows={3}
                  value={it.text}
                  onPointerDown={(e) => e.stopPropagation()}
                  onChange={(e) => updateItem(it.id, { text: e.target.value })}
                  className="w-full font-display italic text-sm bg-transparent resize-none focus:outline-none text-[#5C4E43] dark:text-[#E2D4C8]"
                />
              ) : it.kind === 'note' ? (
                <textarea
                  rows={3}
                  value={it.text}
                  onPointerDown={(e) => e.stopPropagation()}
                  onChange={(e) => updateItem(it.id, { text: e.target.value })}
                  className="w-full text-xs bg-transparent resize-none focus:outline-none text-[#3A2B15]"
                />
              ) : (
                <input
                  value={it.text}
                  onPointerDown={(e) => e.stopPropagation()}
                  onChange={(e) => updateItem(it.id, { text: e.target.value })}
                  className={`w-full bg-transparent focus:outline-none text-[#2A1F1A] dark:text-[#F5ECE4] ${
                    it.kind === 'text' ? 'font-display text-lg font-bold' : 'text-xs font-medium'
                  }`}
                />
              )}
            </div>
          );
        })}

        {/* Hidden local image input */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleImagePick}
          className="hidden"
        />

        {/* Top-Right "+" Toggle / Expanded 2-Column Floating Tool Palette matching Screenshots 123223 & 123231 */}
        <div className="absolute right-3.5 top-3.5 z-20 flex flex-col items-end gap-2">
          <button
            type="button"
            onClick={() => setPaletteOpen((v) => !v)}
            aria-label={paletteOpen ? 'Tutup alat moodboard' : 'Tambah item moodboard'}
            className="w-11 h-11 rounded-2xl bg-white dark:bg-[#2A201B] border border-[#EAE0D5] dark:border-[#3A2E28] shadow-md flex items-center justify-center text-[#8B3D27] dark:text-[#DF977F] cursor-pointer"
          >
            {paletteOpen ? <X className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
          </button>

          {paletteOpen && (
            <div className="rounded-2xl bg-white dark:bg-[#261D18] border border-[#EAE0D5] dark:border-[#3A2E28] shadow-xl p-2 grid grid-cols-2 gap-1">
              {[
                { label: 'Tabel', icon: Table2, onClick: () => addItem('table') },
                { label: 'Teks', icon: Type, onClick: () => addItem('text') },
                {
                  label: 'Tautan Wiki',
                  icon: Globe,
                  onClick: () => {
                    setPaletteOpen(false);
                    setShowLinkPicker('wiki');
                  },
                },
                {
                  label: 'Gambar',
                  icon: Pencil,
                  onClick: () => {
                    setPaletteOpen(false);
                    setDrawMode(true);
                  },
                },
                {
                  label: 'Catatan',
                  icon: FileText,
                  onClick: () => addItem('note'),
                },
                {
                  label: 'Foto',
                  icon: ImageIcon,
                  onClick: () => {
                    setPaletteOpen(false);
                    fileInputRef.current?.click();
                  },
                },
                {
                  label: 'Panah',
                  icon: ArrowUpRight,
                  onClick: () => addItem('arrow', { w: 68 }),
                },
                {
                  label: 'Kartu Tempel',
                  icon: StickyNote,
                  onClick: () => addItem('note', { color: '#F6E9C3' }),
                },
                {
                  label: 'Kotak',
                  icon: LayoutGrid,
                  onClick: () => addItem('card'),
                },
                {
                  label: 'Karakter',
                  icon: Users,
                  onClick: () => {
                    setPaletteOpen(false);
                    setShowLinkPicker('character');
                  },
                },
                {
                  label: 'Bersihkan Kanvas',
                  icon: Trash2,
                  danger: true,
                  onClick: () => {
                    if (selectedId) deleteItem(selectedId);
                    else onUpdateMoodboard([], []);
                    setPaletteOpen(false);
                  },
                },
                {
                  label: 'Kutipan',
                  icon: Quote,
                  onClick: () => addItem('quote'),
                },
              ].map((tool) => {
                const Icon = tool.icon;
                return (
                  <button
                    key={tool.label}
                    type="button"
                    title={tool.label}
                    aria-label={tool.label}
                    onClick={tool.onClick}
                    className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                      tool.danger
                        ? 'text-[#C62828] hover:bg-[#FDECEC] dark:hover:bg-[#3A1E1E]'
                        : 'text-[#8B3D27] dark:text-[#DF977F] hover:bg-[#F8EFEA] dark:hover:bg-[#34211B]'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Bottom-Right Terracotta Download PNG button */}
        <button
          type="button"
          onClick={handleExportPng}
          aria-label="Unduh moodboard PNG"
          title="Unduh PNG"
          className="absolute right-3.5 bottom-3.5 w-11 h-11 rounded-xl bg-[#8B3D27] hover:bg-[#73301E] text-white shadow-md flex items-center justify-center z-20 cursor-pointer"
        >
          <Download className="w-5 h-5" />
        </button>
      </div>

      {/* Link Wiki / Character Picker */}
      {showLinkPicker && (
        <div
          className="fixed inset-0 z-[70] bg-[#2A1F1A]/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowLinkPicker(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm max-h-[85dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-[#FFFDF9] dark:bg-[#241C18] border border-[#E4D7C8] dark:border-[#3A2E28] p-5 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))]"
          >
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-lg font-semibold text-[#2A1F1A] dark:text-[#F5ECE4]">
                {showLinkPicker === 'character' ? 'Pilih Karakter' : 'Pilih Catatan Wiki'}
              </h2>
              <button
                type="button"
                onClick={() => setShowLinkPicker(null)}
                className="p-1 text-[#7D6F63] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="max-h-60 overflow-y-auto space-y-1.5">
              {project.wiki
                .filter((w) =>
                  showLinkPicker === 'character'
                    ? w.category === 'character'
                    : w.category !== 'character'
                )
                .map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => {
                      addItem(showLinkPicker, {
                        text: w.title || 'Tanpa Judul',
                        linkedId: w.id,
                      });
                      setShowLinkPicker(null);
                    }}
                    className="w-full text-left px-3.5 py-2.5 rounded-xl border border-[#EAE0D5] dark:border-[#3A2E28] hover:border-[#8B3D27] text-sm font-medium cursor-pointer"
                  >
                    {w.title || 'Tanpa Judul'}
                  </button>
                ))}
              {project.wiki.filter((w) =>
                showLinkPicker === 'character'
                  ? w.category === 'character'
                  : w.category !== 'character'
              ).length === 0 && (
                <p className="text-xs italic text-[#9C8B7D] py-4 text-center">
                  Belum ada data untuk ditautkan.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
