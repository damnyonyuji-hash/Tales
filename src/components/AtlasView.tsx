import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Download,
  Eraser,
  Hand,
  Hourglass,
  Map as MapIcon,
  MapPin as MapPinIcon,
  Mountain,
  MousePointer2,
  Palette,
  Printer,
  Route,
  Shuffle,
  SlidersHorizontal,
  Sun,
  Trash2,
  Trees,
  Undo2,
  Waves,
  X,
} from 'lucide-react';
import type {
  AtlasData,
  JourneyPoint,
  MapPin,
  MapStyle,
  TravelMode,
  WikiEntry,
  WorldProject,
} from '../types';
import {
  MAP_STYLES,
  PIN_KIND_LABELS,
  TRAVEL_MODES,
  uid,
} from '../lib/labels';
import {
  applyBrushDirty,
  atlasToFields,
  buildBookPlateCanvas,
  calculateJourney,
  createTerrainTextureBuffer,
  encodeBiomes,
  encodeElevation,
  generateArchipelagoMap,
  renderAtlasToCanvas,
  updateTerrainTextureRegion,
  type BrushTool,
  type MapFieldState,
  type TerrainTextureBuffer,
} from '../lib/mapEngine';
import { Atlas3DView } from './Atlas3DView';

interface AtlasViewProps {
  project: WorldProject;
  focusWikiId?: string | null;
  onUpdateAtlas: (atlas: AtlasData) => void;
  onOpenWiki: (wikiId: string) => void;
  onCreatePlaceWiki: (title: string, summary: string) => WikiEntry;
}

const TERRAIN_TOOLS: { id: BrushTool; label: string }[] = [
  { id: 'raise', label: 'Angkat Darat' },
  { id: 'lower', label: 'Turunkan Laut' },
  { id: 'mountain', label: 'Gunung' },
  { id: 'smooth', label: 'Haluskan' },
];

const BIOME_TOOLS: { id: BrushTool; label: string }[] = [
  { id: 'forest', label: 'Hutan' },
  { id: 'desert', label: 'Gurun' },
  { id: 'snow', label: 'Salju' },
  { id: 'farm', label: 'Lahan' },
  { id: 'river', label: 'Sungai' },
  { id: 'road', label: 'Jalan' },
  { id: 'erase_biome', label: 'Hapus Bioma' },
];

export function AtlasView({
  project,
  focusWikiId,
  onUpdateAtlas,
  onOpenWiki,
  onCreatePlaceWiki,
}: AtlasViewProps) {
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('2d');
  const [tool, setTool] = useState<BrushTool>('raise');
  const [brushSize, setBrushSize] = useState(6);
  const [brushStrength, setBrushStrength] = useState(0.55);
  const [showGrid, setShowGrid] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [travelMode, setTravelMode] = useState<TravelMode>('ship');
  const [journeyPoints, setJourneyPoints] = useState<JourneyPoint[]>([]);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [hoveredPinId, setHoveredPinId] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<MapFieldState[]>([]);
  const [mobileTab, setMobileTab] = useState<'tools' | 'route' | 'pins'>('tools');

  // Pending new pin dialog state
  const [pendingPin, setPendingPin] = useState<{ x: number; y: number } | null>(null);
  const [newPinWikiId, setNewPinWikiId] = useState<string>('__new__');
  const [newPinName, setNewPinName] = useState('');
  const [newPinKind, setNewPinKind] = useState<MapPin['kind']>('village');

  // Print modal
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [printStyle, setPrintStyle] = useState<MapStyle>('engraving');
  const printCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const printSheetImgRef = useRef<string | null>(null);
  const [printImgUrl, setPrintImgUrl] = useState<string>('');

  // Mutable heightmap/biome field for zero-lag brushing
  const fieldsRef = useRef<MapFieldState>(atlasToFields(project.atlas));
  const [fieldVersion, setFieldVersion] = useState(0);
  const lastAtlasSeedRef = useRef<string>(`${project.id}_${project.atlas.seed}`);

  // Re-decode when switching projects
  useEffect(() => {
    const key = `${project.id}_${project.atlas.seed}`;
    if (key !== lastAtlasSeedRef.current) {
      fieldsRef.current = atlasToFields(project.atlas);
      lastAtlasSeedRef.current = key;
      setUndoStack([]);
      setJourneyPoints([]);
      setFieldVersion((v) => v + 1);
    }
  }, [project.id, project.atlas]);

  useEffect(() => {
    if (focusWikiId) {
      const pin = project.atlas.pins.find((p) => p.wikiId === focusWikiId);
      if (pin) setSelectedPinId(pin.id);
    }
  }, [focusWikiId, project.atlas.pins]);

  // Persistent offscreen terrain texture buffer for instant dirty-rect 2D redraws
  const terrainBufRef = useRef<{
    version: number;
    style: MapStyle;
    buf: TerrainTextureBuffer;
  } | null>(null);
  const cursorNormRef = useRef<{ x: number; y: number } | null>(null);
  const hoveredPinIdRef = useRef<string | null>(null);
  const rafRef = useRef<number>(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isPaintingRef = useRef(false);
  const paintDirtyRef = useRef(false);

  const texDims = useMemo(() => {
    const isSmall = typeof window !== 'undefined' && window.innerWidth < 768;
    return isSmall ? { w: 384, h: 288 } : { w: 480, h: 360 };
  }, []);

  const ensureTerrainBuffer = useCallback((): TerrainTextureBuffer => {
    const cached = terrainBufRef.current;
    if (cached && cached.version === fieldVersion && cached.style === project.atlas.style) {
      return cached.buf;
    }
    const buf = createTerrainTextureBuffer(
      fieldsRef.current,
      project.atlas.style,
      texDims.w,
      texDims.h
    );
    terrainBufRef.current = {
      version: fieldVersion,
      style: project.atlas.style,
      buf,
    };
    return buf;
  }, [fieldVersion, project.atlas.style, texDims.h, texDims.w]);

  const drawFrameNow = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const buf = ensureTerrainBuffer();

    renderAtlasToCanvas(ctx, canvas.width, canvas.height, fieldsRef.current, {
      style: project.atlas.style,
      pins: project.atlas.pins,
      selectedPinId,
      hoveredPinId: hoveredPinIdRef.current,
      journeyPoints,
      worldWidthKm: project.atlas.worldWidthKm,
      showGrid,
      showLabels,
      showCompass: true,
      terrainCache: buf.canvas,
    });

    // Subtle brush reticle on hover for painting tools
    const cur = cursorNormRef.current;
    if (cur && tool !== 'pin' && tool !== 'measure' && tool !== 'pan') {
      const rx = cur.x * canvas.width;
      const ry = cur.y * canvas.height;
      const rad = (brushSize / fieldsRef.current.width) * canvas.width;
      ctx.save();
      ctx.strokeStyle = project.atlas.style === 'celestial' ? '#F3C776' : '#8B3D27';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(rx, ry, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }, [
    brushSize,
    ensureTerrainBuffer,
    journeyPoints,
    project.atlas.pins,
    project.atlas.style,
    project.atlas.worldWidthKm,
    selectedPinId,
    showGrid,
    showLabels,
    tool,
  ]);

  const scheduleRedraw = useCallback(() => {
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      drawFrameNow();
    });
  }, [drawFrameNow]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  useEffect(() => {
    if (viewMode === '2d') scheduleRedraw();
  }, [viewMode, scheduleRedraw]);

  const commitFieldsToAtlas = useCallback(() => {
    const f = fieldsRef.current;
    onUpdateAtlas({
      ...project.atlas,
      elevationB64: encodeElevation(f.elevation),
      biomeB64: encodeBiomes(f.biomes),
    });
  }, [onUpdateAtlas, project.atlas]);

  const getNormPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const findPinNear = (nx: number, ny: number): MapPin | null => {
    let best: MapPin | null = null;
    let bestD = 0.032;
    for (const pin of project.atlas.pins) {
      const d = Math.hypot(pin.x - nx, pin.y - ny);
      if (d < bestD) {
        bestD = d;
        best = pin;
      }
    }
    return best;
  };

  const pushUndo = () => {
    const cur = fieldsRef.current;
    const snap: MapFieldState = {
      width: cur.width,
      height: cur.height,
      elevation: new Float32Array(cur.elevation),
      biomes: new Uint8Array(cur.biomes),
    };
    setUndoStack((prev) => [...prev.slice(-9), snap]);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    fieldsRef.current = last;
    setUndoStack((prev) => prev.slice(0, -1));
    setFieldVersion((v) => v + 1);
    onUpdateAtlas({
      ...project.atlas,
      elevationB64: encodeElevation(last.elevation),
      biomeB64: encodeBiomes(last.biomes),
    });
  };

  const handleRandomize = () => {
    pushUndo();
    const newSeed = Math.floor(Math.random() * 900000) + 100000;
    const next = generateArchipelagoMap(newSeed);
    fieldsRef.current = next;
    lastAtlasSeedRef.current = `${project.id}_${newSeed}`;
    setFieldVersion((v) => v + 1);
    setJourneyPoints([]);
    onUpdateAtlas({
      ...project.atlas,
      seed: newSeed,
      elevationB64: encodeElevation(next.elevation),
      biomeB64: encodeBiomes(next.biomes),
    });
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getNormPos(e);
    const hitPin = findPinNear(pt.x, pt.y);

    if (tool === 'measure') {
      if (hitPin) {
        setJourneyPoints((prev) => [
          ...prev,
          { x: hitPin.x, y: hitPin.y, label: hitPin.label, pinId: hitPin.id },
        ]);
      } else {
        setJourneyPoints((prev) => [
          ...prev,
          { x: pt.x, y: pt.y, label: `Titik ${prev.length + 1}` },
        ]);
      }
      return;
    }

    if (tool === 'pin') {
      if (hitPin) {
        setSelectedPinId(hitPin.id);
        onOpenWiki(hitPin.wikiId);
        return;
      }
      setPendingPin(pt);
      setNewPinWikiId('__new__');
      setNewPinName('');
      return;
    }

    // If clicking an existing pin directly while using pan/select or right after
    if (tool === 'pan') {
      if (hitPin) {
        setSelectedPinId(hitPin.id);
        onOpenWiki(hitPin.wikiId);
      }
      return;
    }

    pushUndo();
    isPaintingRef.current = true;
    paintDirtyRef.current = false;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const dirty = applyBrushDirty(fieldsRef.current, tool, pt.x, pt.y, brushSize, brushStrength);
    if (dirty) {
      paintDirtyRef.current = true;
      const buf = ensureTerrainBuffer();
      updateTerrainTextureRegion(buf, fieldsRef.current, project.atlas.style, dirty);
      scheduleRedraw();
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getNormPos(e);
    cursorNormRef.current = pt;

    if (isPaintingRef.current && tool !== 'pin' && tool !== 'measure' && tool !== 'pan') {
      const dirty = applyBrushDirty(fieldsRef.current, tool, pt.x, pt.y, brushSize, brushStrength);
      if (dirty) {
        paintDirtyRef.current = true;
        const buf = ensureTerrainBuffer();
        updateTerrainTextureRegion(buf, fieldsRef.current, project.atlas.style, dirty);
      }
      scheduleRedraw();
      return;
    }

    const hitPin = findPinNear(pt.x, pt.y);
    const nextHoverId = hitPin?.id ?? null;
    if (nextHoverId !== hoveredPinIdRef.current) {
      hoveredPinIdRef.current = nextHoverId;
      setHoveredPinId(nextHoverId);
    }
    scheduleRedraw();
  };

  const handleCanvasPointerUp = () => {
    if (isPaintingRef.current) {
      isPaintingRef.current = false;
      if (paintDirtyRef.current) {
        paintDirtyRef.current = false;
        commitFieldsToAtlas();
        // Keep terrain buffer valid at the incremented version without full re-render
        setFieldVersion((v) => {
          const nextV = v + 1;
          if (terrainBufRef.current) {
            terrainBufRef.current.version = nextV;
          }
          return nextV;
        });
      }
    }
  };

  const handleConfirmPin = () => {
    if (!pendingPin) return;
    let targetWikiId = newPinWikiId;
    let label = newPinName.trim();

    if (newPinWikiId === '__new__') {
      if (!label) label = 'Lokasi Baru';
      const created = onCreatePlaceWiki(label, 'Lokasi baru yang ditambahkan melalui Atlas.');
      targetWikiId = created.id;
    } else {
      const existing = project.wiki.find((w) => w.id === newPinWikiId);
      if (existing) label = label || existing.title;
    }

    const pin: MapPin = {
      id: uid('pin'),
      wikiId: targetWikiId,
      label,
      x: pendingPin.x,
      y: pendingPin.y,
      kind: newPinKind,
    };

    onUpdateAtlas({
      ...project.atlas,
      pins: [...project.atlas.pins, pin],
    });
    setSelectedPinId(pin.id);
    setPendingPin(null);
  };

  const journey = useMemo(
    () =>
      calculateJourney(
        journeyPoints,
        fieldsRef.current,
        project.atlas.worldWidthKm,
        travelMode
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [journeyPoints, fieldVersion, project.atlas.worldWidthKm, travelMode]
  );

  // Render book plate preview whenever print modal opens or options change
  useEffect(() => {
    if (!showPrintModal) return;
    const out = buildBookPlateCanvas(project.atlas, fieldsRef.current, printStyle);
    const dataUrl = out.toDataURL('image/png');
    printSheetImgRef.current = dataUrl;
    setPrintImgUrl(dataUrl);
    const target = printCanvasRef.current;
    if (target) {
      target.width = out.width;
      target.height = out.height;
      const ctx = target.getContext('2d');
      ctx?.drawImage(out, 0, 0);
    }
  }, [showPrintModal, printStyle, project.atlas, fieldVersion]);

  const handleDownloadPlatePNG = () => {
    const out = buildBookPlateCanvas(project.atlas, fieldsRef.current, printStyle);
    const url = out.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `atlas-${project.atlas.mapTitle.toLowerCase().replace(/\s+/g, '-')}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const placeEntries = project.wiki.filter((w) => w.category === 'place');

  if (viewMode === '3d') {
    return (
      <div className="h-[calc(100dvh-134px-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] lg:h-[calc(100dvh-58px)] lg:min-h-[600px] w-full">
        <Atlas3DView
          fields={fieldsRef.current}
          style={project.atlas.style}
          pins={project.atlas.pins}
          journeyPoints={journeyPoints}
          onChangeStyle={(nextStyle) =>
            onUpdateAtlas({ ...project.atlas, style: nextStyle })
          }
          onSelectPinWiki={onOpenWiki}
          onExit3D={() => setViewMode('2d')}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col lg:h-[calc(100dvh-58px)] lg:min-h-[640px] lg:overflow-hidden bg-[#FFFDFA] dark:bg-[#1A1412]">
      {/* Mobile Title matching Screenshot 123315 */}
      <div className="lg:hidden px-4 pt-3 pb-2 flex items-center justify-between">
        <h1 className="font-display text-[30px] leading-tight font-bold text-[#2A1F1A] dark:text-[#F5ECE4]">
          Atlas
        </h1>
        <button
          type="button"
          onClick={() => {
            setPrintStyle(project.atlas.style === 'celestial' ? 'engraving' : project.atlas.style);
            setShowPrintModal(true);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#EAE0D5] dark:border-[#3A2E28] bg-white dark:bg-[#241C18] text-xs font-medium text-[#5C4E43] dark:text-[#D9C9BC] cursor-pointer"
        >
          <Printer className="w-3.5 h-3.5" />
          Cetak
        </button>
      </div>

      {/* Top Atlas Toolbar (Desktop) */}
      <div className="hidden lg:flex flex-wrap items-center justify-between gap-3 border-b border-[#E4D7C8] dark:border-[#3A2E28] bg-[#FBF6EE] dark:bg-[#201815] px-5 py-2.5">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          <h1 className="font-display text-lg font-semibold text-[#2A1F1A] dark:text-[#F5ECE4] mr-2 shrink-0">
            Atlas
          </h1>
          {/* Style switcher: paint once, choose look later */}
          <div className="flex items-center gap-1 p-0.5 bg-[#E9DFD2] dark:bg-[#2E241E] rounded-xl shrink-0">
            {(Object.keys(MAP_STYLES) as MapStyle[]).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => onUpdateAtlas({ ...project.atlas, style: st })}
                className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  project.atlas.style === st
                    ? 'bg-[#FFFDF9] dark:bg-[#3F3129] text-[#2A1F1A] dark:text-[#F5ECE4] shadow-xs'
                    : 'text-[#6E6259] dark:text-[#B8A99B] hover:text-[#2A1F1A]'
                }`}
              >
                {MAP_STYLES[st].label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            aria-label="Urungkan"
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-xl border border-[#DFD2C3] dark:border-[#44352C] bg-[#FFFDF9] dark:bg-[#241C18] text-[#2A1F1A] dark:text-[#F5ECE4] disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>Urungkan</span>
          </button>
          <button
            type="button"
            onClick={handleRandomize}
            aria-label="Acak Peta"
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-xl border border-[#DFD2C3] dark:border-[#44352C] bg-[#FFFDF9] dark:bg-[#241C18] text-[#2A1F1A] dark:text-[#F5ECE4] hover:border-[#8B3D27] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>Buat Daratan</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPrintStyle(project.atlas.style === 'celestial' ? 'engraving' : project.atlas.style);
              setShowPrintModal(true);
            }}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border border-[#DFD2C3] dark:border-[#44352C] bg-[#FFFDF9] dark:bg-[#241C18] text-[#2A1F1A] dark:text-[#F5ECE4] hover:border-[#8B3D27] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak Buku</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('3d')}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-xl bg-[#8B3D27] hover:bg-[#73301E] dark:bg-[#B86A51] dark:hover:bg-[#A65A42] text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Box className="w-3.5 h-3.5" />
            <span>Jelajah 3D</span>
          </button>
        </div>
      </div>

      {/* Main 3-Column Atlas Workspace (stacks cleanly on mobile) */}
      <div className="flex flex-col lg:flex-row flex-1 lg:min-h-0 lg:overflow-hidden">
        {/* Left Palette: Paint & Map Tools (Desktop) */}
        <aside className="hidden lg:flex w-56 shrink-0 flex-col overflow-y-auto border-r border-[#E4D7C8] dark:border-[#3A2E28] bg-[#FBF6EE] dark:bg-[#201815] p-4 space-y-5">
          <div className="space-y-1.5">
            <h2 className="text-[11px] font-semibold text-[#6E6259] dark:text-[#B8A99B]">
              Interaksi &amp; Rute
            </h2>
            {[
              { id: 'pan' as BrushTool, label: 'Pilih Lokasi (Wiki)', icon: MapPinIcon },
              { id: 'pin' as BrushTool, label: 'Tambah Pin Lokasi', icon: Mountain },
              { id: 'measure' as BrushTool, label: 'Ukur Perjalanan', icon: Route },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTool(item.id)}
                  className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    tool === item.id
                      ? 'bg-[#8B3D27] text-white dark:bg-[#B86A51]'
                      : 'text-[#3B2E26] dark:text-[#E2D4C8] hover:bg-[#EFE5D8] dark:hover:bg-[#342822]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <h2 className="text-[11px] font-semibold text-[#6E6259] dark:text-[#B8A99B]">
              Bentuk Daratan
            </h2>
            <div className="grid grid-cols-1 gap-1">
              {TERRAIN_TOOLS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTool(t.id)}
                  className={`rounded-xl px-2.5 py-1.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                    tool === t.id
                      ? 'bg-[#5E281A] text-white dark:bg-[#C47A63] dark:text-[#1A1412]'
                      : 'text-[#3B2E26] dark:text-[#E2D4C8] hover:bg-[#EFE5D8] dark:hover:bg-[#342822]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-[11px] font-semibold text-[#6E6259] dark:text-[#B8A99B]">
              Bioma &amp; Jalur
            </h2>
            <div className="grid grid-cols-2 gap-1">
              {BIOME_TOOLS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTool(t.id)}
                  className={`rounded-xl px-2 py-1.5 text-left text-[11px] font-medium transition-colors cursor-pointer ${
                    tool === t.id
                      ? 'bg-[#5E281A] text-white dark:bg-[#C47A63] dark:text-[#1A1412]'
                      : 'text-[#3B2E26] dark:text-[#E2D4C8] hover:bg-[#EFE5D8] dark:hover:bg-[#342822]'
                  } ${t.id === 'erase_biome' ? 'col-span-2 inline-flex items-center gap-1' : ''}`}
                >
                  {t.id === 'erase_biome' && <Eraser className="w-3 h-3" />}
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3 border-t border-[#E4D7C8] dark:border-[#3A2E28] pt-4 text-xs">
            <label className="block space-y-1">
              <div className="flex justify-between text-[#6E6259] dark:text-[#B8A99B]">
                <span>Ukuran Kuas</span>
                <span className="font-mono tabular-nums">{brushSize}</span>
              </div>
              <input
                type="range"
                min={2}
                max={16}
                value={brushSize}
                onChange={(e) => setBrushSize(Number(e.target.value))}
                className="w-full accent-[#8B3D27]"
              />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between text-[#6E6259] dark:text-[#B8A99B]">
                <span>Kekuatan</span>
                <span className="font-mono tabular-nums">{Math.round(brushStrength * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.15}
                max={1}
                step={0.05}
                value={brushStrength}
                onChange={(e) => setBrushStrength(Number(e.target.value))}
                className="w-full accent-[#8B3D27]"
              />
            </label>
            <label className="flex items-center justify-between text-[#6E6259] dark:text-[#B8A99B] cursor-pointer">
              <span>Tampilkan Kisi</span>
              <input
                type="checkbox"
                checked={showGrid}
                onChange={(e) => setShowGrid(e.target.checked)}
                className="accent-[#8B3D27]"
              />
            </label>
            <label className="flex items-center justify-between text-[#6E6259] dark:text-[#B8A99B] cursor-pointer">
              <span>Tampilkan Label</span>
              <input
                type="checkbox"
                checked={showLabels}
                onChange={(e) => setShowLabels(e.target.checked)}
                className="accent-[#8B3D27]"
              />
            </label>
          </div>
        </aside>

        {/* Center 2D Map Canvas framed like Screenshot 123315 */}
        <main className="relative flex-1 flex flex-col items-center justify-center lg:overflow-auto bg-[#EFECE7] dark:bg-[#16100E] mx-3 lg:mx-0 rounded-3xl lg:rounded-none border border-[#E6DDD2] lg:border-0 dark:border-[#342822] p-3 sm:p-5 space-y-3">
          {/* Mobile Floating Top Toolbar inside map frame (Screenshot 123315) */}
          <div className="lg:hidden w-full space-y-2">
            <div className="flex items-center justify-between gap-1.5 rounded-2xl bg-white/95 dark:bg-[#261D18]/95 border border-[#EAE0D5] dark:border-[#3A2E28] px-2 py-1.5 shadow-sm">
              <select
                value={project.atlas.style}
                onChange={(e) => onUpdateAtlas({ ...project.atlas, style: e.target.value as MapStyle })}
                aria-label="Gaya peta"
                className="min-w-0 flex-1 bg-transparent text-xs font-semibold text-[#2A1F1A] dark:text-[#F5ECE4] px-1.5 focus:outline-none truncate"
              >
                {(Object.keys(MAP_STYLES) as MapStyle[]).map((st) => (
                  <option key={st} value={st}>
                    {MAP_STYLES[st].label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleRandomize}
                title="Buat Daratan Acak"
                aria-label="Buat daratan acak"
                className="w-8 h-8 rounded-lg hover:bg-[#F7EFE8] flex items-center justify-center text-[#6E6259] cursor-pointer"
              >
                <Palette className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setMobileTab('tools')}
                title="Pengaturan kuas"
                aria-label="Pengaturan kuas"
                className="w-8 h-8 rounded-lg hover:bg-[#F7EFE8] flex items-center justify-center text-[#6E6259] cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                aria-label="Urungkan"
                className="w-8 h-8 rounded-lg hover:bg-[#F7EFE8] flex items-center justify-center text-[#6E6259] disabled:opacity-35 cursor-pointer"
              >
                <Undo2 className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1 rounded-2xl bg-white/95 dark:bg-[#261D18]/95 border border-[#EAE0D5] dark:border-[#3A2E28] p-1 shadow-sm">
                <button
                  type="button"
                  onClick={() => setViewMode('2d')}
                  aria-label="Peta 2D"
                  className="w-8 h-8 rounded-xl bg-[#F8EFEA] dark:bg-[#3A251E] text-[#8B3D27] dark:text-[#DF977F] flex items-center justify-center cursor-pointer"
                >
                  <MapIcon className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('3d')}
                  aria-label="Jelajah 3D"
                  className="w-8 h-8 rounded-xl text-[#8C7B6E] hover:text-[#8B3D27] flex items-center justify-center cursor-pointer"
                >
                  <Box className="w-4 h-4" />
                </button>
                <span className="h-4 w-px bg-[#EAE0D5] dark:bg-[#3A2E28] mx-0.5" />
                <button
                  type="button"
                  onClick={() => {
                    setTool('measure');
                    setMobileTab('route');
                  }}
                  aria-label="Ukur perjalanan"
                  className={`w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer ${
                    tool === 'measure' ? 'bg-[#F8EFEA] text-[#8B3D27]' : 'text-[#8C7B6E]'
                  }`}
                >
                  <Hourglass className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowGrid((g) => !g)}
                  aria-label="Kisi peta"
                  className="w-8 h-8 rounded-xl text-[#8C7B6E] flex items-center justify-center cursor-pointer"
                >
                  <Sun className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-xl bg-white/95 dark:bg-[#261D18]/95 border border-[#EAE0D5] dark:border-[#3A2E28] px-3 py-1.5 text-xs font-mono text-[#6E6259] tabular-nums shadow-sm">
                {project.atlas.worldWidthKm} km
              </div>
            </div>
          </div>

          <div className="w-full max-w-[920px] space-y-2">
            {/* Compact desktop hint */}
            <div className="hidden lg:flex items-center justify-between text-xs text-[#6E6259] dark:text-[#B8A99B]">
              <span className="truncate">
                {tool === 'measure'
                  ? 'Ketuk dua titik/pin untuk menghitung lama perjalanan.'
                  : tool === 'pin'
                  ? 'Ketuk peta untuk menempatkan pin Wiki baru.'
                  : tool === 'pan'
                  ? 'Ketuk pin mana saja untuk membuka Kartu Wiki.'
                  : `Lukis: sentuh & seret untuk ${
                      [...TERRAIN_TOOLS, ...BIOME_TOOLS].find((t) => t.id === tool)?.label ?? 'peta'
                    }.`}
              </span>
              <span className="font-mono tabular-nums shrink-0 ml-2">
                {project.atlas.worldWidthKm} km
              </span>
            </div>

            <div className="relative overflow-hidden rounded-2xl border border-[#DFD2C3] dark:border-[#3A2E28] shadow-sm bg-[#EAE0CC]">
              <canvas
                ref={canvasRef}
                width={texDims.w * 2}
                height={texDims.h * 2}
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                onPointerCancel={handleCanvasPointerUp}
                onPointerLeave={() => {
                  handleCanvasPointerUp();
                  cursorNormRef.current = null;
                  if (hoveredPinIdRef.current !== null) {
                    hoveredPinIdRef.current = null;
                    setHoveredPinId(null);
                  }
                  scheduleRedraw();
                }}
                className={`block w-full h-auto touch-none select-none ${
                  tool === 'pan' || tool === 'pin'
                    ? hoveredPinId
                      ? 'cursor-pointer'
                      : 'cursor-crosshair'
                    : 'cursor-crosshair'
                }`}
              />
            </div>
          </div>

          {/* Mobile Floating Scrollable Bottom Tool Dock inside map frame (Screenshot 123315) */}
          <div className="lg:hidden w-full overflow-x-auto no-scrollbar">
            <div className="inline-flex items-center gap-1 rounded-2xl bg-white/95 dark:bg-[#261D18]/95 border border-[#EAE0D5] dark:border-[#3A2E28] p-1.5 shadow-sm min-w-full justify-between">
              {[
                { id: 'pan' as BrushTool, icon: MousePointer2, label: 'Pilih' },
                { id: 'pin' as BrushTool, icon: Hand, label: 'Pin' },
                { id: 'raise' as BrushTool, icon: Mountain, label: 'Daratan' },
                { id: 'forest' as BrushTool, icon: Trees, label: 'Hutan' },
                { id: 'river' as BrushTool, icon: Waves, label: 'Sungai' },
                { id: 'erase_biome' as BrushTool, icon: Eraser, label: 'Hapus' },
                { id: 'measure' as BrushTool, icon: Route, label: 'Rute' },
              ].map((bt) => {
                const Icon = bt.icon;
                const active = tool === bt.id;
                return (
                  <button
                    key={bt.id}
                    type="button"
                    aria-label={bt.label}
                    title={bt.label}
                    onClick={() => setTool(bt.id)}
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#F5E9E3] dark:bg-[#3A251E] text-[#8B3D27] dark:text-[#DF977F]'
                        : 'text-[#6E6259] dark:text-[#B5A598]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </button>
                );
              })}
            </div>
          </div>
        </main>

        {/* Mobile Tabbed Control Panel (below canvas on phones & tablets) */}
        <section className="lg:hidden border-t border-[#E4D7C8] dark:border-[#3A2E28] bg-[#FBF6EE] dark:bg-[#201815]">
          <div className="grid grid-cols-3 border-b border-[#E4D7C8] dark:border-[#3A2E28]">
            {(
              [
                ['tools', 'Alat Lukis'],
                ['route', 'Rute & Hari'],
                ['pins', `Lokasi (${project.atlas.pins.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setMobileTab(id)}
                className={`relative min-h-[44px] text-xs font-medium transition-colors cursor-pointer ${
                  mobileTab === id
                    ? 'text-[#8B3D27] dark:text-[#DF977F]'
                    : 'text-[#6E6259] dark:text-[#B8A99B]'
                }`}
              >
                {label}
                {mobileTab === id && (
                  <span className="absolute inset-x-4 bottom-0 h-[2px] bg-[#8B3D27] dark:bg-[#DF977F]" />
                )}
              </button>
            ))}
          </div>

          <div className="p-4 space-y-4">
            {mobileTab === 'tools' && (
              <>
                <div className="space-y-1.5">
                  <h2 className="text-[11px] font-semibold text-[#6E6259] dark:text-[#B8A99B]">
                    Interaksi &amp; Rute
                  </h2>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: 'pan' as BrushTool, label: 'Pilih Pin', icon: MapPinIcon },
                      { id: 'pin' as BrushTool, label: 'Tambah Pin', icon: Mountain },
                      { id: 'measure' as BrushTool, label: 'Ukur Rute', icon: Route },
                    ].map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setTool(item.id)}
                          className={`flex flex-col items-center justify-center gap-1 min-h-[48px] rounded-xl px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                            tool === item.id
                              ? 'bg-[#8B3D27] text-white dark:bg-[#B86A51]'
                              : 'border border-[#DFD2C3] dark:border-[#44352C] bg-[#FFFDF9] dark:bg-[#241C18] text-[#3B2E26] dark:text-[#E2D4C8]'
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <h2 className="text-[11px] font-semibold text-[#6E6259] dark:text-[#B8A99B]">
                    Bentuk Daratan
                  </h2>
                  <div className="grid grid-cols-2 gap-1.5">
                    {TERRAIN_TOOLS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setTool(t.id)}
                        className={`min-h-[42px] rounded-xl px-3 text-xs font-medium transition-colors cursor-pointer ${
                          tool === t.id
                            ? 'bg-[#5E281A] text-white dark:bg-[#C47A63] dark:text-[#1A1412]'
                            : 'border border-[#DFD2C3] dark:border-[#44352C] bg-[#FFFDF9] dark:bg-[#241C18] text-[#3B2E26] dark:text-[#E2D4C8]'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <h2 className="text-[11px] font-semibold text-[#6E6259] dark:text-[#B8A99B]">
                    Bioma &amp; Jalur
                  </h2>
                  <div className="grid grid-cols-3 gap-1.5">
                    {BIOME_TOOLS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setTool(t.id)}
                        className={`min-h-[42px] rounded-xl px-2 text-xs font-medium transition-colors cursor-pointer ${
                          tool === t.id
                            ? 'bg-[#5E281A] text-white dark:bg-[#C47A63] dark:text-[#1A1412]'
                            : 'border border-[#DFD2C3] dark:border-[#44352C] bg-[#FFFDF9] dark:bg-[#241C18] text-[#3B2E26] dark:text-[#E2D4C8]'
                        } ${t.id === 'erase_biome' ? 'col-span-3 inline-flex items-center justify-center gap-1.5' : ''}`}
                      >
                        {t.id === 'erase_biome' && <Eraser className="w-3.5 h-3.5" />}
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 pt-2 border-t border-[#E4D7C8] dark:border-[#3A2E28] text-xs">
                  <label className="space-y-1.5">
                    <div className="flex justify-between text-[#6E6259] dark:text-[#B8A99B]">
                      <span>Kuas</span>
                      <span className="font-mono tabular-nums">{brushSize}</span>
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={16}
                      value={brushSize}
                      onChange={(e) => setBrushSize(Number(e.target.value))}
                      className="w-full accent-[#8B3D27]"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <div className="flex justify-between text-[#6E6259] dark:text-[#B8A99B]">
                      <span>Kekuatan</span>
                      <span className="font-mono tabular-nums">{Math.round(brushStrength * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.15}
                      max={1}
                      step={0.05}
                      value={brushStrength}
                      onChange={(e) => setBrushStrength(Number(e.target.value))}
                      className="w-full accent-[#8B3D27]"
                    />
                  </label>
                </div>

                <div className="flex items-center gap-6 text-xs text-[#6E6259] dark:text-[#B8A99B]">
                  <label className="inline-flex items-center gap-2 min-h-[36px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showGrid}
                      onChange={(e) => setShowGrid(e.target.checked)}
                      className="w-4 h-4 accent-[#8B3D27]"
                    />
                    <span>Tampilkan Kisi</span>
                  </label>
                  <label className="inline-flex items-center gap-2 min-h-[36px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showLabels}
                      onChange={(e) => setShowLabels(e.target.checked)}
                      className="w-4 h-4 accent-[#8B3D27]"
                    />
                    <span>Tampilkan Label</span>
                  </label>
                </div>
              </>
            )}

            {mobileTab === 'route' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#6E6259] dark:text-[#B8A99B]">
                    Moda Perjalanan
                  </span>
                  {tool !== 'measure' && (
                    <button
                      type="button"
                      onClick={() => setTool('measure')}
                      className="min-h-[36px] px-3 text-xs font-medium rounded-xl bg-[#8B3D27] text-white cursor-pointer"
                    >
                      Aktifkan Ukur
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {(Object.keys(TRAVEL_MODES) as TravelMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setTravelMode(m)}
                      className={`min-h-[42px] px-3 text-xs font-medium rounded-xl border transition-colors cursor-pointer ${
                        travelMode === m
                          ? 'border-[#8B3D27] bg-[#F5E9E3] text-[#8B3D27] dark:border-[#C47A63] dark:bg-[#34211B] dark:text-[#DF977F]'
                          : 'border-[#DFD2C3] dark:border-[#44352C] bg-[#FFFDF9] dark:bg-[#241C18] text-[#6E6259] dark:text-[#B8A99B]'
                      }`}
                    >
                      {TRAVEL_MODES[m].label}
                    </button>
                  ))}
                </div>

                <label className="block space-y-1.5 text-xs">
                  <div className="flex justify-between text-[#6E6259] dark:text-[#B8A99B]">
                    <span>Skala Lebar Dunia</span>
                    <span className="font-mono tabular-nums">{project.atlas.worldWidthKm} km</span>
                  </div>
                  <input
                    type="range"
                    min={300}
                    max={3200}
                    step={100}
                    value={project.atlas.worldWidthKm}
                    onChange={(e) =>
                      onUpdateAtlas({ ...project.atlas, worldWidthKm: Number(e.target.value) })
                    }
                    className="w-full accent-[#8B3D27]"
                  />
                </label>

                {journeyPoints.length >= 2 ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#E4D7C8] dark:border-[#3A2E28] bg-[#FFFDF9] dark:bg-[#241C18] p-3">
                      <div>
                        <span className="block text-[11px] text-[#6E6259] dark:text-[#B8A99B]">
                          Estimasi Waktu
                        </span>
                        <span className="font-mono text-lg font-semibold tabular-nums text-[#2A1F1A] dark:text-[#F5ECE4]">
                          {journey.totalDays.toFixed(1)} hari
                        </span>
                      </div>
                      <div>
                        <span className="block text-[11px] text-[#6E6259] dark:text-[#B8A99B]">
                          Jarak Total
                        </span>
                        <span className="font-mono text-lg font-semibold tabular-nums text-[#2A1F1A] dark:text-[#F5ECE4]">
                          {Math.round(journey.totalKm)} km
                        </span>
                      </div>
                    </div>

                    <div className="divide-y divide-[#EFE5D8] dark:divide-[#342822] text-xs">
                      {journey.segments.map((seg, i) => (
                        <div key={i} className="flex items-start justify-between gap-2 py-2">
                          <div className="min-w-0">
                            <span className="block font-medium text-[#2A1F1A] dark:text-[#F5ECE4] truncate">
                              {seg.fromLabel} → {seg.toLabel}
                            </span>
                            <span className="text-[11px] text-[#6E6259] dark:text-[#B8A99B]">
                              Dominan {seg.dominantTerrain}
                            </span>
                          </div>
                          <span className="font-mono text-xs tabular-nums text-[#8B3D27] dark:text-[#DF977F] shrink-0">
                            {seg.days.toFixed(1)} hr
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-between text-xs pt-1">
                      <button
                        type="button"
                        onClick={() => setJourneyPoints((p) => p.slice(0, -1))}
                        className="min-h-[38px] text-[#6E6259] dark:text-[#B8A99B] cursor-pointer"
                      >
                        Hapus titik terakhir
                      </button>
                      <button
                        type="button"
                        onClick={() => setJourneyPoints([])}
                        className="min-h-[38px] text-[#A63A24] cursor-pointer"
                      >
                        Bersihkan rute
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs leading-relaxed text-[#6E6259] dark:text-[#B8A99B]">
                    {journeyPoints.length === 1
                      ? `Titik awal: ${journeyPoints[0].label}. Ketuk tujuan berikutnya di peta.`
                      : 'Aktifkan Ukur Rute, lalu ketuk dua titik atau pin lokasi di peta di atas.'}
                  </p>
                )}
              </div>
            )}

            {mobileTab === 'pins' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#6E6259] dark:text-[#B8A99B]">
                    Ketuk lokasi untuk membuka Kartu Wiki
                  </span>
                  <button
                    type="button"
                    onClick={() => setTool('pin')}
                    className="min-h-[36px] px-3 text-xs font-medium rounded-xl bg-[#8B3D27] text-white cursor-pointer"
                  >
                    + Pin
                  </button>
                </div>

                {project.atlas.pins.length === 0 ? (
                  <p className="text-xs text-[#6E6259] dark:text-[#B8A99B]">
                    Belum ada pin lokasi di peta ini.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#EFE5D8] dark:divide-[#342822]">
                    {project.atlas.pins.map((pin) => (
                      <li key={pin.id} className="flex items-center justify-between gap-2 py-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPinId(pin.id);
                            onOpenWiki(pin.wikiId);
                          }}
                          className="text-left min-w-0 flex-1 py-1 cursor-pointer"
                        >
                          <span className="block font-display text-base font-semibold text-[#2A1F1A] dark:text-[#F5ECE4] truncate">
                            {pin.label}
                          </span>
                          <span className="block text-xs text-[#6E6259] dark:text-[#B8A99B]">
                            {PIN_KIND_LABELS[pin.kind]} · Buka Kartu Wiki
                          </span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Hapus pin ${pin.label}`}
                          onClick={() =>
                            onUpdateAtlas({
                              ...project.atlas,
                              pins: project.atlas.pins.filter((p) => p.id !== pin.id),
                            })
                          }
                          className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-[#9B8B7E] hover:text-[#A63A24] rounded-xl cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Right Panel: Journey Calculator & Pinned Wiki Places */}
        <aside className="hidden lg:flex w-80 shrink-0 flex-col overflow-y-auto border-l border-[#E4D7C8] dark:border-[#3A2E28] bg-[#FBF6EE] dark:bg-[#201815] divide-y divide-[#E4D7C8] dark:divide-[#3A2E28]">
          {/* Journey Measurement */}
          <section className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#2A1F1A] dark:text-[#F5ECE4]">
                Ukur Perjalanan
              </h2>
              {tool !== 'measure' && (
                <button
                  type="button"
                  onClick={() => setTool('measure')}
                  className="text-xs font-medium text-[#8B3D27] dark:text-[#DF977F] hover:underline cursor-pointer"
                >
                  Aktifkan
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1">
              {(Object.keys(TRAVEL_MODES) as TravelMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setTravelMode(m)}
                  className={`px-2 py-1.5 text-[11px] font-medium rounded-lg border transition-colors cursor-pointer ${
                    travelMode === m
                      ? 'border-[#8B3D27] bg-[#F5E9E3] text-[#8B3D27] dark:border-[#C47A63] dark:bg-[#34211B] dark:text-[#DF977F]'
                      : 'border-[#DFD2C3] dark:border-[#44352C] text-[#6E6259] dark:text-[#B8A99B]'
                  }`}
                >
                  {TRAVEL_MODES[m].label}
                </button>
              ))}
            </div>

            <label className="block space-y-1 text-xs">
              <div className="flex justify-between text-[#6E6259] dark:text-[#B8A99B]">
                <span>Skala Lebar Dunia</span>
                <span className="font-mono tabular-nums">{project.atlas.worldWidthKm} km</span>
              </div>
              <input
                type="range"
                min={300}
                max={3200}
                step={100}
                value={project.atlas.worldWidthKm}
                onChange={(e) =>
                  onUpdateAtlas({ ...project.atlas, worldWidthKm: Number(e.target.value) })
                }
                className="w-full accent-[#8B3D27]"
              />
            </label>

            {journeyPoints.length >= 2 ? (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#E4D7C8] dark:border-[#3A2E28] bg-[#FFFDF9] dark:bg-[#241C18] p-3">
                  <div>
                    <span className="block text-[11px] text-[#6E6259] dark:text-[#B8A99B]">
                      Estimasi Waktu
                    </span>
                    <span className="font-mono text-lg font-semibold tabular-nums text-[#2A1F1A] dark:text-[#F5ECE4]">
                      {journey.totalDays.toFixed(1)} hari
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-[#6E6259] dark:text-[#B8A99B]">
                      Jarak Total
                    </span>
                    <span className="font-mono text-lg font-semibold tabular-nums text-[#2A1F1A] dark:text-[#F5ECE4]">
                      {Math.round(journey.totalKm)} km
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5 text-xs">
                  {journey.segments.map((seg, i) => (
                    <div key={i} className="flex items-start justify-between gap-2 py-1 border-b border-[#EFE5D8] dark:border-[#342822]">
                      <div className="min-w-0">
                        <span className="block font-medium text-[#2A1F1A] dark:text-[#F5ECE4] truncate">
                          {seg.fromLabel} → {seg.toLabel}
                        </span>
                        <span className="text-[11px] text-[#6E6259] dark:text-[#B8A99B]">
                          Dominan {seg.dominantTerrain}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] tabular-nums text-[#8B3D27] dark:text-[#DF977F] shrink-0">
                        {seg.days.toFixed(1)} hr
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between text-xs pt-1">
                  <button
                    type="button"
                    onClick={() => setJourneyPoints((p) => p.slice(0, -1))}
                    className="text-[#6E6259] hover:underline cursor-pointer"
                  >
                    Hapus titik terakhir
                  </button>
                  <button
                    type="button"
                    onClick={() => setJourneyPoints([])}
                    className="text-[#A63A24] hover:underline cursor-pointer"
                  >
                    Bersihkan rute
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-xs leading-relaxed text-[#6E6259] dark:text-[#B8A99B]">
                {journeyPoints.length === 1
                  ? `Titik awal: ${journeyPoints[0].label}. Klik lokasi tujuan berikutnya.`
                  : 'Pilih alat "Ukur Perjalanan", lalu klik dua titik atau lokasi untuk menghitung durasi dalam hari.'}
              </p>
            )}
          </section>

          {/* Pinned Places List (every place opens its Wiki card) */}
          <section className="p-4 space-y-3 flex-1">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#2A1F1A] dark:text-[#F5ECE4]">
                Lokasi Peta ({project.atlas.pins.length})
              </h2>
              <button
                type="button"
                onClick={() => setTool('pin')}
                className="text-xs font-medium text-[#8B3D27] dark:text-[#DF977F] hover:underline cursor-pointer"
              >
                + Tambah
              </button>
            </div>

            {project.atlas.pins.length === 0 ? (
              <p className="text-xs text-[#6E6259] dark:text-[#B8A99B]">
                Belum ada pin lokasi. Pilih "Tambah Pin Lokasi" lalu klik di daratan.
              </p>
            ) : (
              <ul className="divide-y divide-[#EFE5D8] dark:divide-[#342822]">
                {project.atlas.pins.map((pin) => (
                  <li
                    key={pin.id}
                    className="flex items-center justify-between gap-2 py-2.5 group"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPinId(pin.id);
                        onOpenWiki(pin.wikiId);
                      }}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <span className="block font-display text-sm font-semibold text-[#2A1F1A] dark:text-[#F5ECE4] group-hover:text-[#8B3D27] dark:group-hover:text-[#DF977F] truncate">
                        {pin.label}
                      </span>
                      <span className="block text-[11px] text-[#6E6259] dark:text-[#B8A99B]">
                        {PIN_KIND_LABELS[pin.kind]} · Buka Kartu Wiki
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Hapus pin ${pin.label}`}
                      onClick={() =>
                        onUpdateAtlas({
                          ...project.atlas,
                          pins: project.atlas.pins.filter((p) => p.id !== pin.id),
                        })
                      }
                      className="p-1.5 text-[#9B8B7E] hover:text-[#A63A24] opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>

      {/* Add Pin Modal / Mobile Bottom Sheet */}
      {pendingPin && (
        <div
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4"
          onClick={() => setPendingPin(null)}
        >
          <div
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border-t sm:border border-[#E4D7C8] dark:border-[#3A2E28] bg-[#FFFDF9] dark:bg-[#241C18] p-5 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden w-10 h-1 rounded-full bg-[#CBBBA8] dark:bg-[#4A3B32] mx-auto -mt-1" />
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg sm:text-xl font-semibold text-[#2A1F1A] dark:text-[#F5ECE4]">
                Tambah Pin Lokasi
              </h3>
              <button
                type="button"
                onClick={() => setPendingPin(null)}
                aria-label="Tutup"
                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-[#6E6259] hover:text-[#2A1F1A] dark:hover:text-[#F5ECE4] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-[#6E6259] dark:text-[#B8A99B] mb-1">
                  Hubungkan ke Entri Wiki
                </label>
                <select
                  value={newPinWikiId}
                  onChange={(e) => {
                    setNewPinWikiId(e.target.value);
                    const found = placeEntries.find((w) => w.id === e.target.value);
                    if (found) setNewPinName(found.title);
                  }}
                  className="w-full rounded-xl border border-[#DFD2C3] dark:border-[#44352C] bg-[#FBF6EE] dark:bg-[#1A1412] px-3 py-2.5 text-base sm:text-sm text-[#2A1F1A] dark:text-[#F5ECE4]"
                >
                  <option value="__new__">+ Buat entri Tempat baru di Wiki</option>
                  {placeEntries.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#6E6259] dark:text-[#B8A99B] mb-1">
                  Label di Peta
                </label>
                <input
                  type="text"
                  value={newPinName}
                  onChange={(e) => setNewPinName(e.target.value)}
                  placeholder="cth. Pelabuhan Senja"
                  className="w-full rounded-xl border border-[#DFD2C3] dark:border-[#44352C] bg-[#FBF6EE] dark:bg-[#1A1412] px-3 py-2.5 text-base sm:text-sm text-[#2A1F1A] dark:text-[#F5ECE4]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#6E6259] dark:text-[#B8A99B] mb-1">
                  Jenis Lokasi
                </label>
                <select
                  value={newPinKind}
                  onChange={(e) => setNewPinKind(e.target.value as MapPin['kind'])}
                  className="w-full rounded-xl border border-[#DFD2C3] dark:border-[#44352C] bg-[#FBF6EE] dark:bg-[#1A1412] px-3 py-2.5 text-base sm:text-sm text-[#2A1F1A] dark:text-[#F5ECE4]"
                >
                  {(Object.keys(PIN_KIND_LABELS) as MapPin['kind'][]).map((k) => (
                    <option key={k} value={k}>
                      {PIN_KIND_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingPin(null)}
                className="min-h-[42px] px-4 py-2 text-xs font-medium text-[#6E6259] dark:text-[#B8A99B] hover:underline cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmPin}
                className="min-h-[42px] px-5 py-2 text-xs font-medium text-white bg-[#8B3D27] hover:bg-[#73301E] dark:bg-[#B86A51] rounded-xl cursor-pointer"
              >
                Simpan Lokasi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Print for Book Modal / Mobile Bottom Sheet */}
      {showPrintModal && (
        <div
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
          onClick={() => setShowPrintModal(false)}
        >
          <div
            className="flex max-h-[92dvh] w-full max-w-5xl flex-col rounded-t-2xl sm:rounded-2xl border-t sm:border border-[#E4D7C8] dark:border-[#3A2E28] bg-[#FFFDF9] dark:bg-[#241C18] shadow-2xl overflow-hidden pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden w-10 h-1 rounded-full bg-[#CBBBA8] dark:bg-[#4A3B32] mx-auto mt-2.5 shrink-0" />
            <div className="flex items-center justify-between gap-3 border-b border-[#E4D7C8] dark:border-[#3A2E28] px-4 sm:px-6 py-3.5 shrink-0">
              <div className="min-w-0">
                <h3 className="font-display text-lg sm:text-xl font-semibold text-[#2A1F1A] dark:text-[#F5ECE4] truncate">
                  Pratinjau Cetak untuk Buku
                </h3>
                <p className="hidden sm:block text-xs text-[#6E6259] dark:text-[#B8A99B]">
                  Bingkai pelat ganda lengkap dengan kompas, skala jarak, dan indeks lokasi.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPrintModal(false)}
                aria-label="Tutup"
                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-[#6E6259] hover:text-[#2A1F1A] dark:hover:text-[#F5ECE4] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 sm:space-y-5 bg-[#F2E9DD] dark:bg-[#1A1412]">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
                <input
                  type="text"
                  value={project.atlas.mapTitle}
                  onChange={(e) =>
                    onUpdateAtlas({ ...project.atlas, mapTitle: e.target.value })
                  }
                  placeholder="Judul Peta"
                  className="rounded-xl border border-[#DFD2C3] dark:border-[#44352C] bg-[#FFFDF9] dark:bg-[#241C18] px-3 py-2.5 text-base sm:text-sm text-[#2A1F1A] dark:text-[#F5ECE4]"
                />
                <input
                  type="text"
                  value={project.atlas.mapSubtitle}
                  onChange={(e) =>
                    onUpdateAtlas({ ...project.atlas, mapSubtitle: e.target.value })
                  }
                  placeholder="Subjudul / Catatan Skala"
                  className="rounded-xl border border-[#DFD2C3] dark:border-[#44352C] bg-[#FFFDF9] dark:bg-[#241C18] px-3 py-2.5 text-base sm:text-sm text-[#2A1F1A] dark:text-[#F5ECE4]"
                />
                <div className="flex items-center gap-1 p-1 bg-[#E9DFD2] dark:bg-[#2E241E] rounded-xl">
                  {(Object.keys(MAP_STYLES) as MapStyle[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setPrintStyle(st)}
                      className={`flex-1 py-1.5 text-[11px] font-medium rounded-lg cursor-pointer ${
                        printStyle === st
                          ? 'bg-[#FFFDF9] dark:bg-[#3F3129] text-[#2A1F1A] dark:text-[#F5ECE4] shadow-xs'
                          : 'text-[#6E6259] dark:text-[#B8A99B]'
                      }`}
                    >
                      {MAP_STYLES[st].label.split(' ')[0]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-hidden rounded-xl border border-[#DFD2C3] dark:border-[#3A2E28] bg-white shadow-md">
                <canvas
                  ref={printCanvasRef}
                  className="block w-full h-auto"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:flex sm:flex-wrap sm:items-center sm:justify-end gap-2 sm:gap-3 border-t border-[#E4D7C8] dark:border-[#3A2E28] px-4 sm:px-6 py-3.5 shrink-0">
              <button
                type="button"
                onClick={handleDownloadPlatePNG}
                className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 py-2 text-xs font-medium rounded-xl border border-[#DFD2C3] dark:border-[#44352C] text-[#2A1F1A] dark:text-[#F5ECE4] hover:bg-[#F3EAE0] dark:hover:bg-[#342822] cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Unduh PNG (1600px)
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 py-2 text-xs font-medium rounded-xl bg-[#8B3D27] hover:bg-[#73301E] dark:bg-[#B86A51] text-white cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Cetak / Simpan PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hidden high-res image rendered strictly on @media print */}
      {printImgUrl && (
        <div className="print-only-plate">
          <img
            src={printImgUrl}
            alt={project.atlas.mapTitle}
            className="w-full h-auto object-contain"
          />
        </div>
      )}
    </div>
  );
}
