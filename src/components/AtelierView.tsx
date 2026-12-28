import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppView,
  Chapter,
  ChapterRevision,
  ChapterStatus,
  WikiEntry,
  WorldProject,
  WritingMode,
} from '../types';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bold,
  BookMarked,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileText,
  Flag,
  History,
  Italic,
  Link2,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  PanelLeft,
  Pencil,
  Plus,
  Printer,
  Quote,
  Redo2,
  RotateCcw,
  Save,
  Search,
  SeparatorHorizontal,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { WIKI_CATEGORIES, countWords, extractWikilinks, uid } from '../lib/labels';
import { downloadTextFile, exportProjectMarkdown } from '../lib/storage';
import { RichWikiText } from './RichWikiText';
import { FlowNextBanner } from './FlowNextBanner';

interface AtelierViewProps {
  project: WorldProject;
  initialChapterId?: string | null;
  focusMode: boolean;
  onToggleFocusMode: (next: boolean) => void;
  onUpdateChapter: (chapter: Chapter) => void;
  onAddChapter: (chapter: Chapter) => void;
  onDeleteChapter: (chapterId: string) => void;
  onReorderChapter: (chapterId: string, dir: 'up' | 'down') => void;
  onChangeWritingMode: (mode: WritingMode) => void;
  onUpdateTargets: (patch: {
    targetWords?: number;
    dailyGoalWords?: number;
  }) => void;
  onRecordWritingDelta: (dateKey: string, deltaWords: number) => void;
  onOpenWiki: (entryId: string) => void;
  onNavigate?: (view: AppView) => void;
}

function getTodayKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function AtelierView({
  project,
  initialChapterId,
  focusMode,
  onToggleFocusMode,
  onUpdateChapter,
  onAddChapter,
  onDeleteChapter,
  onReorderChapter,
  onChangeWritingMode,
  onUpdateTargets,
  onRecordWritingDelta,
  onOpenWiki,
  onNavigate,
}: AtelierViewProps) {
  const [screen, setScreen] = useState<'home' | 'editor'>(
    initialChapterId ? 'editor' : 'home'
  );
  const [activeId, setActiveId] = useState<string>(
    initialChapterId || project.chapters[0]?.id || ''
  );
  const [showSidebar, setShowSidebar] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [range, setRange] = useState<'week' | 'month' | 'year'>('year');
  const [year, setYear] = useState<number>(() => new Date().getFullYear());
  const [editingTarget, setEditingTarget] = useState(false);
  const [targetDraft, setTargetDraft] = useState(
    String(project.targetWords || 50000)
  );
  const [editingDaily, setEditingDaily] = useState(false);
  const [dailyDraft, setDailyDraft] = useState(
    String(project.dailyGoalWords || 500)
  );
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [showRefSheet, setShowRefSheet] = useState(false);
  const [refSearch, setRefSearch] = useState('');
  const [showRevisions, setShowRevisions] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Per-session Undo / Redo stacks for active chapter
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);
  const lastChapterIdRef = useRef<string>('');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (initialChapterId) {
      setActiveId(initialChapterId);
      setScreen('editor');
    }
  }, [initialChapterId]);

  useEffect(() => {
    if (activeId !== lastChapterIdRef.current) {
      lastChapterIdRef.current = activeId;
      setUndoStack([]);
      setRedoStack([]);
      setPreviewMode(false);
      setMentionQuery(null);
    }
  }, [activeId]);

  // Turn off focus mode if returning to Atelier home
  useEffect(() => {
    if (screen === 'home' && focusMode) {
      onToggleFocusMode(false);
    }
  }, [screen, focusMode, onToggleFocusMode]);

  const activeChapter =
    project.chapters.find((c) => c.id === activeId) || project.chapters[0];

  const totalWords = useMemo(
    () => project.chapters.reduce((s, c) => s + countWords(c.content), 0),
    [project.chapters]
  );

  const todayKey = getTodayKey();
  const writingLog = project.writingLog || {};
  const todayWords = Math.max(0, writingLog[todayKey] || 0);

  const stats = useMemo(() => {
    const activeDates = Object.entries(writingLog)
      .filter(([, count]) => count > 0)
      .map(([d]) => d)
      .sort();

    let currentStreak = 0;
    const cursor = new Date();
    while (true) {
      const k = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(
        2,
        '0'
      )}-${String(cursor.getDate()).padStart(2, '0')}`;
      if ((writingLog[k] || 0) > 0) {
        currentStreak++;
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }

    let longestStreak = 0;
    let run = 0;
    let prevTime: number | null = null;
    for (const dStr of activeDates) {
      const t = new Date(`${dStr}T00:00:00`).getTime();
      if (prevTime !== null && Math.round((t - prevTime) / 86400000) === 1) {
        run++;
      } else {
        run = 1;
      }
      if (run > longestStreak) longestStreak = run;
      prevTime = t;
    }

    const avgPerDoc =
      project.chapters.length > 0
        ? Math.round(totalWords / project.chapters.length)
        : 0;

    return {
      currentStreak,
      longestStreak,
      activeDays: activeDates.length,
      avgPerDoc,
    };
  }, [writingLog, project.chapters.length, totalWords]);

  const heatmapCells = useMemo(() => {
    const totalDays = range === 'week' ? 7 : range === 'month' ? 28 : 168;
    const cols = range === 'week' ? 7 : range === 'month' ? 7 : 24;
    const cells: { key: string; count: number; level: number }[] = [];
    const end = new Date();
    end.setFullYear(year);
    for (let i = totalDays - 1; i >= 0; i--) {
      const dt = new Date(end);
      dt.setDate(end.getDate() - i);
      const k = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(
        2,
        '0'
      )}-${String(dt.getDate()).padStart(2, '0')}`;
      const c = Math.max(0, writingLog[k] || 0);
      const level = c === 0 ? 0 : c < 200 ? 1 : c < 500 ? 2 : c < 1000 ? 3 : 4;
      cells.push({ key: k, count: c, level });
    }
    return { cells, cols };
  }, [writingLog, range, year]);

  const handleCreateDocument = (act: 1 | 2 | 3 = 1) => {
    const num = project.chapters.length + 1;
    const ch: Chapter = {
      id: uid('ch'),
      title: `Bab ${num}`,
      act,
      status: 'draft',
      content: '',
      notes: '',
      linkedEntryIds: [],
      revisions: [],
      updatedAt: new Date().toISOString(),
    };
    onAddChapter(ch);
    setActiveId(ch.id);
    setScreen('editor');
    setShowSidebar(false);
  };

  const applyChapterText = (nextText: string, recordUndo = true) => {
    if (!activeChapter) return;
    if (recordUndo && nextText !== activeChapter.content) {
      setUndoStack((prev) => [...prev.slice(-29), activeChapter.content]);
      setRedoStack([]);
    }
    const prevWords = countWords(activeChapter.content);
    const nextWords = countWords(nextText);
    const delta = nextWords - prevWords;
    onUpdateChapter({
      ...activeChapter,
      content: nextText,
      updatedAt: new Date().toISOString(),
    });
    if (delta !== 0) onRecordWritingDelta(todayKey, delta);
  };

  const handleContentChange = (nextText: string) => {
    applyChapterText(nextText, true);
    const cursorPos = textareaRef.current?.selectionStart ?? nextText.length;
    const before = nextText.slice(0, cursorPos);
    const match = before.match(/\[\[([^\]]*)$/);
    setMentionQuery(match ? match[1] : null);
  };

  const handleUndo = () => {
    if (!activeChapter || undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, activeChapter.content]);
    applyChapterText(prev, false);
  };

  const handleRedo = () => {
    if (!activeChapter || redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((s) => [...s, activeChapter.content]);
    applyChapterText(next, false);
  };

  const wrapSelection = (before: string, after: string, fallback = '') => {
    if (!activeChapter || !textareaRef.current) return;
    const ta = textareaRef.current;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const content = activeChapter.content;
    const sel = content.slice(start, end) || fallback;
    const next =
      content.slice(0, start) + before + sel + after + content.slice(end);
    applyChapterText(next, true);
    window.requestAnimationFrame(() => {
      ta.focus();
      const pos = start + before.length + sel.length;
      ta.setSelectionRange(pos, pos);
    });
  };

  const insertAtCursor = (snippet: string) => {
    if (!activeChapter) return;
    const ta = textareaRef.current;
    const pos = ta ? ta.selectionStart : activeChapter.content.length;
    const next =
      activeChapter.content.slice(0, pos) +
      snippet +
      activeChapter.content.slice(pos);
    applyChapterText(next, true);
    window.requestAnimationFrame(() => {
      ta?.focus();
      ta?.setSelectionRange(pos + snippet.length, pos + snippet.length);
    });
  };

  const insertWikilink = (entry: WikiEntry) => {
    if (!activeChapter || !textareaRef.current) return;
    const pos = textareaRef.current.selectionStart;
    const text = activeChapter.content;
    const before = text.slice(0, pos);
    const after = text.slice(pos);
    const replaced = before.replace(/\[\[([^\]]*)$/, `[[${entry.title}]]`);
    applyChapterText(replaced + after, true);
    setMentionQuery(null);
  };

  const handleSaveSnapshot = () => {
    if (!activeChapter) return;
    const revs = activeChapter.revisions || [];
    const snap: ChapterRevision = {
      id: uid('rev'),
      label: `Revisi ${revs.length + 1}`,
      content: activeChapter.content,
      wordCount: countWords(activeChapter.content),
      savedAt: new Date().toISOString(),
    };
    onUpdateChapter({
      ...activeChapter,
      revisions: [snap, ...revs].slice(0, 15),
    });
    setSavedNotice('Draf revisi disimpan.');
    window.setTimeout(() => setSavedNotice(null), 2000);
  };

  const handleRestoreSnapshot = (rev: ChapterRevision) => {
    if (!activeChapter) return;
    applyChapterText(rev.content, true);
    setShowRevisions(false);
    setSavedNotice(`${rev.label} dipulihkan.`);
    window.setTimeout(() => setSavedNotice(null), 2000);
  };

  const handlePrintPdf = () => {
    setShowMenu(false);
    window.print();
  };

  const mentionMatches = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.trim().toLowerCase();
    return project.wiki
      .filter((w) => (w.title || '').toLowerCase().includes(q))
      .slice(0, 6);
  }, [mentionQuery, project.wiki]);

  // Extract linked wiki items appearing in active chapter
  const chapterLinks = useMemo(() => {
    if (!activeChapter) return [];
    const names = extractWikilinks(activeChapter.content).map((s) =>
      s.toLowerCase()
    );
    return project.wiki.filter(
      (w) =>
        activeChapter.linkedEntryIds.includes(w.id) ||
        (w.title && names.includes(w.title.toLowerCase()))
    );
  }, [activeChapter, project.wiki]);

  const refList = useMemo(() => {
    const q = refSearch.trim().toLowerCase();
    return project.wiki.filter((w) => {
      if (!q) return true;
      return (
        (w.title || '').toLowerCase().includes(q) ||
        (w.summary || '').toLowerCase().includes(q) ||
        (w.subtitle || '').toLowerCase().includes(q)
      );
    });
  }, [project.wiki, refSearch]);

  const progressPct =
    project.targetWords && project.targetWords > 0
      ? Math.min(100, Math.round((totalWords / project.targetWords) * 100))
      : 0;

  return (
    <>
      <main
        className={`no-print mx-auto transition-all ${
          focusMode
            ? 'max-w-3xl px-0 pt-0 pb-0 min-h-[100dvh]'
            : 'max-w-4xl px-3 sm:px-6 pt-3 pb-8'
        }`}
      >
        <div
          className={`overflow-hidden flex flex-col bg-white dark:bg-[#221A16] ${
            focusMode
              ? 'min-h-[100dvh] rounded-none border-0'
              : 'rounded-3xl border border-[#EAE0D5] dark:border-[#342822] shadow-[0_6px_28px_rgba(42,31,26,0.05)] min-h-[calc(100dvh-160px)]'
          }`}
        >
          {/* Inner Atelier Top Bar */}
          <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 border-b border-[#F1E9E0] dark:border-[#30241E]">
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => {
                  if (focusMode) {
                    onToggleFocusMode(false);
                    return;
                  }
                  if (screen === 'editor') setScreen('home');
                  else setShowSidebar((v) => !v);
                }}
                aria-label={
                  screen === 'editor'
                    ? 'Kembali ke Beranda Atelier'
                    : 'Daftar dokumen'
                }
                className="w-9 h-9 rounded-lg hover:bg-[#F7F1EB] dark:hover:bg-[#2E231D] flex items-center justify-center text-[#5C4E43] dark:text-[#C4B5A7] cursor-pointer"
              >
                {screen === 'editor' ? (
                  <ArrowLeft className="w-4 h-4" />
                ) : (
                  <ChevronLeft className="w-4 h-4" />
                )}
              </button>
              {!focusMode && (
                <button
                  type="button"
                  onClick={() => setShowSidebar((v) => !v)}
                  aria-label="Panel daftar bab"
                  className="w-9 h-9 rounded-lg hover:bg-[#F7F1EB] dark:hover:bg-[#2E231D] flex items-center justify-center text-[#5C4E43] dark:text-[#C4B5A7] cursor-pointer"
                >
                  <PanelLeft className="w-4 h-4" />
                </button>
              )}
              <span className="font-display text-base font-medium text-[#2A1F1A] dark:text-[#F5ECE4] truncate">
                {screen === 'home'
                  ? 'Beranda'
                  : activeChapter?.title || 'Dokumen'}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {screen === 'editor' && activeChapter && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowRefSheet(true)}
                    aria-label="Panel referensi cepat"
                    title="Referensi Wiki & Tokoh"
                    className="inline-flex items-center gap-1 px-2.5 h-9 rounded-lg bg-[#F5E9E3] dark:bg-[#34211B] text-[#8B3D27] dark:text-[#DF977F] text-xs font-semibold cursor-pointer"
                  >
                    <BookMarked className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Referensi</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode((p) => !p)}
                    aria-label={previewMode ? 'Mode ketik' : 'Mode pratinjau'}
                    title={previewMode ? 'Edit' : 'Baca & Klik Tautan'}
                    className={`w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer ${
                      previewMode
                        ? 'bg-[#8B3D27] text-white'
                        : 'text-[#5C4E43] dark:text-[#C4B5A7] hover:bg-[#F7F1EB]'
                    }`}
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRevisions(true)}
                    aria-label="Riwayat draf revisi"
                    title="Riwayat Draf"
                    className="w-9 h-9 rounded-lg text-[#5C4E43] dark:text-[#C4B5A7] hover:bg-[#F7F1EB] flex items-center justify-center cursor-pointer"
                  >
                    <History className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleFocusMode(!focusMode)}
                    aria-label={focusMode ? 'Keluar mode fokus' : 'Mode fokus'}
                    title={focusMode ? 'Keluar Mode Fokus' : 'Mode Fokus'}
                    className="w-9 h-9 rounded-lg text-[#5C4E43] dark:text-[#C4B5A7] hover:bg-[#F7F1EB] flex items-center justify-center cursor-pointer"
                  >
                    {focusMode ? (
                      <Minimize2 className="w-4 h-4" />
                    ) : (
                      <Maximize2 className="w-4 h-4" />
                    )}
                  </button>
                </>
              )}

              {!focusMode && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowMenu((v) => !v)}
                    aria-label="Menu Atelier"
                    className="w-9 h-9 rounded-lg hover:bg-[#F7F1EB] dark:hover:bg-[#2E231D] flex items-center justify-center text-[#7D6F63] cursor-pointer"
                  >
                    <MoreHorizontal className="w-4 h-4" />
                  </button>
                  {showMenu && (
                    <div className="absolute right-0 mt-1.5 w-52 rounded-xl border border-[#EAE0D5] dark:border-[#3A2E28] bg-white dark:bg-[#261D18] shadow-xl py-1.5 z-30">
                      <button
                        type="button"
                        onClick={() => {
                          handleCreateDocument(1);
                          setShowMenu(false);
                        }}
                        className="w-full text-left px-3.5 py-2 text-xs font-medium hover:bg-[#F8EFEA] dark:hover:bg-[#34211B] flex items-center gap-2 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Dokumen Baru
                      </button>
                      <div className="my-1 border-t border-[#F0E8DE] dark:border-[#342822]" />
                      {(['novel', 'campaign', 'script'] as WritingMode[]).map(
                        (m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => {
                              onChangeWritingMode(m);
                              setShowMenu(false);
                            }}
                            className={`w-full text-left px-3.5 py-2 text-xs cursor-pointer ${
                              project.writingMode === m
                                ? 'font-bold text-[#8B3D27]'
                                : 'text-[#6E6259] dark:text-[#C4B5A7]'
                            }`}
                          >
                            Mode:{' '}
                            {m === 'novel'
                              ? 'Novel'
                              : m === 'campaign'
                              ? 'Kampanye'
                              : 'Skenario'}
                          </button>
                        )
                      )}
                      <div className="my-1 border-t border-[#F0E8DE] dark:border-[#342822]" />
                      <button
                        type="button"
                        onClick={handlePrintPdf}
                        className="w-full text-left px-3.5 py-2 text-xs text-[#6E6259] dark:text-[#C4B5A7] hover:bg-[#F8EFEA] flex items-center gap-2 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" /> Cetak / Ekspor PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const md = exportProjectMarkdown(project);
                          downloadTextFile(
                            `${project.title.toLowerCase().replace(/\s+/g, '-')}.md`,
                            md
                          );
                          setShowMenu(false);
                        }}
                        className="w-full text-left px-3.5 py-2 text-xs text-[#6E6259] dark:text-[#C4B5A7] hover:bg-[#F8EFEA] flex items-center gap-2 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" /> Ekspor Naskah (.md)
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Slide-Over Chapter Outline organized by Act I-III with Reorder */}
          {showSidebar && !focusMode && (
            <div className="border-b border-[#EFE7DE] dark:border-[#342822] bg-[#FAF6F0] dark:bg-[#1D1613] p-4 space-y-4 max-h-80 overflow-y-auto">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#8C7B6E]">
                  Kerangka Bab ({project.chapters.length})
                </span>
                <button
                  type="button"
                  onClick={() => handleCreateDocument(1)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#8B3D27] text-white text-[11px] font-semibold cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Bab Baru
                </button>
              </div>
              {project.chapters.length === 0 ? (
                <p className="text-xs italic text-[#9C8B7D] py-2">
                  Belum ada bab atau dokumen. Tekan Bab Baru untuk mulai menulis.
                </p>
              ) : (
                ([1, 2, 3] as const).map((act) => {
                  const list = project.chapters.filter((c) => c.act === act);
                  if (list.length === 0) return null;
                  return (
                    <div key={act} className="space-y-1.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#8B3D27] dark:text-[#DF977F]">
                        Babak {act === 1 ? 'I' : act === 2 ? 'II' : 'III'}
                      </div>
                      {list.map((ch) => {
                        const globalIdx = project.chapters.findIndex(
                          (x) => x.id === ch.id
                        );
                        const linkedEvCount = project.wiki.filter(
                          (w) =>
                            w.category === 'event' && w.linkedChapterId === ch.id
                        ).length;
                        return (
                          <div
                            key={ch.id}
                            className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                              ch.id === activeChapter?.id
                                ? 'bg-[#F8EFEA] dark:bg-[#34211B] border-[#DFB5A5]'
                                : 'bg-white dark:bg-[#261D18] border-[#E7DCD0] dark:border-[#3A2E28]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setActiveId(ch.id);
                                setScreen('editor');
                                setShowSidebar(false);
                              }}
                              className="flex-1 text-left min-w-0 cursor-pointer"
                            >
                              <div className="font-display text-sm font-semibold truncate">
                                {ch.title}
                              </div>
                              <div className="text-[11px] text-[#9C8B7D] tabular-nums">
                                {countWords(ch.content)} kata
                                {linkedEvCount > 0
                                  ? ` · ${linkedEvCount} peristiwa`
                                  : ''}
                              </div>
                            </button>
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                disabled={globalIdx <= 0}
                                onClick={() => onReorderChapter(ch.id, 'up')}
                                aria-label="Pindah ke atas"
                                className="p-1 text-[#9C8B7D] hover:text-[#8B3D27] disabled:opacity-25 cursor-pointer"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={globalIdx >= project.chapters.length - 1}
                                onClick={() => onReorderChapter(ch.id, 'down')}
                                aria-label="Pindah ke bawah"
                                className="p-1 text-[#9C8B7D] hover:text-[#8B3D27] disabled:opacity-25 cursor-pointer"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteChapter(ch.id)}
                                aria-label="Hapus bab"
                                className="p-1 text-[#CBBBA8] hover:text-[#A63A24] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {screen === 'home' ? (
            <div className="flex-1 overflow-y-auto px-5 sm:px-8 py-7 space-y-6">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#9A8A7D] mb-2">
                  Selamat Datang Kembali
                </p>
                <h1 className="font-display text-[32px] sm:text-[38px] leading-[1.08] font-medium text-[#A69B92] dark:text-[#C5B7AC]">
                  Selamat datang di Atelier!
                </h1>
                <p className="mt-3 font-display italic text-sm text-[#9A8A7D] leading-relaxed max-w-md">
                  Menulis adalah seni perlahan mengenal dirimu sendiri, satu
                  kalimat demi satu kalimat.
                </p>
              </div>

              {/* Σ MANUSCRIPT Word Count Card */}
              <section className="rounded-2xl border border-[#EDE4DA] dark:border-[#362A24] bg-white dark:bg-[#261D18] p-5">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#8E7D70] truncate">
                    Σ Naskah
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {project.chapters.length > 0 && (
                      <button
                        type="button"
                        onClick={handlePrintPdf}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#EAE0D5] dark:border-[#3E312B] text-xs font-medium text-[#4A3D34] dark:text-[#D9C9BC] hover:border-[#8B3D27] whitespace-nowrap cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        PDF
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setEditingTarget((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#EAE0D5] dark:border-[#3E312B] text-xs font-medium text-[#4A3D34] dark:text-[#D9C9BC] hover:border-[#8B3D27] whitespace-nowrap cursor-pointer"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      Target
                    </button>
                  </div>
                </div>

                <div className="font-display text-[40px] leading-none font-medium text-[#8B3D27] dark:text-[#DF977F] tabular-nums mb-4">
                  {totalWords.toLocaleString('id-ID')}
                </div>

                {project.targetWords ? (
                  <div className="w-full h-1.5 rounded-full bg-[#F1E9E0] dark:bg-[#382B25] mb-3 overflow-hidden">
                    <div
                      className="h-full bg-[#8B3D27] dark:bg-[#DF977F] rounded-full transition-all"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center gap-2 mb-4">
                  <span className="text-xs font-semibold text-[#6E6259] dark:text-[#B5A598]">
                    Tetapkan target
                  </span>
                  {[50000, 80000, 100000].map((val) => {
                    const active = project.targetWords === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => onUpdateTargets({ targetWords: val })}
                        className={`px-3 py-1 rounded-lg border text-xs font-semibold tabular-nums cursor-pointer ${
                          active
                            ? 'bg-[#8B3D27] text-white border-[#8B3D27]'
                            : 'border-[#E6DCD1] dark:border-[#3E312B] text-[#4A3D34] dark:text-[#D9C9BC]'
                        }`}
                      >
                        {val / 1000}k
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setEditingTarget((v) => !v)}
                    aria-label="Target khusus"
                    className="w-7 h-7 rounded-lg border border-[#E6DCD1] dark:border-[#3E312B] flex items-center justify-center text-[#7D6F63] cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                </div>

                {editingTarget && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      onUpdateTargets({
                        targetWords: Math.max(0, Number(targetDraft) || 0),
                      });
                      setEditingTarget(false);
                    }}
                    className="flex items-center gap-2 mb-4"
                  >
                    <input
                      type="number"
                      min={0}
                      value={targetDraft}
                      onChange={(e) => setTargetDraft(e.target.value)}
                      placeholder="Jumlah kata target..."
                      className="w-40 px-3 py-1.5 text-sm rounded-lg border border-[#DFD2C3] dark:border-[#3E312B] bg-transparent tabular-nums"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg bg-[#8B3D27] text-white text-xs font-semibold cursor-pointer"
                    >
                      Simpan
                    </button>
                  </form>
                )}

                <div className="flex flex-wrap items-center gap-3 text-xs pt-2 border-t border-[#F4ECE4] dark:border-[#322620]">
                  <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#9A8A7D]">
                    Hari Ini
                  </span>
                  <span className="font-display text-base font-medium text-[#2A1F1A] dark:text-[#F5ECE4] tabular-nums">
                    +{todayWords}
                  </span>
                  {editingDaily ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        onUpdateTargets({
                          dailyGoalWords: Math.max(0, Number(dailyDraft) || 0),
                        });
                        setEditingDaily(false);
                      }}
                      className="inline-flex items-center gap-1.5"
                    >
                      <input
                        type="number"
                        min={0}
                        value={dailyDraft}
                        onChange={(e) => setDailyDraft(e.target.value)}
                        className="w-24 px-2 py-1 text-xs rounded border border-[#DFD2C3] dark:border-[#3E312B] bg-transparent tabular-nums"
                      />
                      <button
                        type="submit"
                        className="text-xs font-semibold text-[#8B3D27] cursor-pointer"
                      >
                        OK
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditingDaily(true)}
                      className="text-[#9A8A7D] hover:text-[#8B3D27] cursor-pointer"
                    >
                      {project.dailyGoalWords
                        ? `Target harian: ${project.dailyGoalWords} kata`
                        : 'Tetapkan target harian'}
                    </button>
                  )}
                </div>
              </section>

              {/* DAILY ACTIVITY */}
              <section className="rounded-2xl border border-[#EDE4DA] dark:border-[#362A24] bg-white dark:bg-[#261D18] p-5">
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-[#8E7D70] mb-3">
                  <CalendarDays className="w-3.5 h-3.5" />
                  Aktivitas Harian
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 mb-4">
                  <div className="inline-flex p-1 rounded-xl bg-[#F2EFEA] dark:bg-[#312620]">
                    {(
                      [
                        ['week', 'Minggu'],
                        ['month', 'Bulan'],
                        ['year', 'Tahun'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setRange(id)}
                        className={`px-3 py-1 text-xs font-medium rounded-lg cursor-pointer ${
                          range === id
                            ? 'bg-white dark:bg-[#40322A] text-[#2A1F1A] dark:text-[#F5ECE4] shadow-sm'
                            : 'text-[#8C7B6E]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {range === 'year' && (
                    <div className="inline-flex items-center gap-2 px-2 py-1 rounded-xl border border-[#EAE0D5] dark:border-[#3E312B] text-xs font-medium tabular-nums">
                      <button
                        type="button"
                        onClick={() => setYear((y) => y - 1)}
                        className="p-0.5 text-[#8C7B6E] cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <span>{year}</span>
                      <button
                        type="button"
                        onClick={() => setYear((y) => y + 1)}
                        className="p-0.5 text-[#8C7B6E] cursor-pointer"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="overflow-x-auto pb-2">
                  <div
                    className="grid gap-1.5 min-w-max mx-auto"
                    style={{
                      gridTemplateColumns: `repeat(${heatmapCells.cols}, 10px)`,
                    }}
                  >
                    {heatmapCells.cells.map((cell) => {
                      const bg =
                        cell.level === 0
                          ? 'bg-[#ECE9E4] dark:bg-[#352B25]'
                          : cell.level === 1
                          ? 'bg-[#DFB2A2]'
                          : cell.level === 2
                          ? 'bg-[#C9856E]'
                          : cell.level === 3
                          ? 'bg-[#A65A42]'
                          : 'bg-[#8B3D27]';
                      return (
                        <div
                          key={cell.key}
                          title={`${cell.key}: ${cell.count} kata`}
                          className={`w-2.5 h-2.5 rounded-full ${bg}`}
                        />
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-center gap-1.5 my-3 text-[10px] font-bold uppercase tracking-wider text-[#9A8A7D]">
                  <span>Sedikit</span>
                  <span className="w-3 h-3 rounded-full bg-[#ECE9E4] dark:bg-[#352B25]" />
                  <span className="w-3 h-3 rounded-full bg-[#DFB2A2]" />
                  <span className="w-3 h-3 rounded-full bg-[#C9856E]" />
                  <span className="w-3 h-3 rounded-full bg-[#A65A42]" />
                  <span className="w-3 h-3 rounded-full bg-[#8B3D27]" />
                  <span>Banyak</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4">
                  {[
                    {
                      value: stats.currentStreak,
                      unit: 'hari',
                      label: 'Runtunan Saat Ini',
                      accent: true,
                    },
                    {
                      value: stats.longestStreak,
                      unit: 'hari',
                      label: 'Runtunan Terpanjang',
                    },
                    {
                      value: stats.activeDays,
                      unit: 'hari',
                      label: 'Hari Aktif',
                    },
                    {
                      value: stats.avgPerDoc.toLocaleString('id-ID'),
                      unit: 'kata',
                      label: 'Rata-rata / Dok',
                    },
                  ].map((st) => (
                    <div
                      key={st.label}
                      className="rounded-xl border border-[#EDE4DA] dark:border-[#362A24] bg-[#FFFDFA] dark:bg-[#221A16] px-2.5 py-3.5 text-center"
                    >
                      <div
                        className={`font-display text-xl font-medium tabular-nums ${
                          st.accent
                            ? 'text-[#8B3D27] dark:text-[#DF977F]'
                            : 'text-[#2A1F1A] dark:text-[#F5ECE4]'
                        }`}
                      >
                        {st.value}
                      </div>
                      <div className="text-[11px] text-[#9A8A7D]">{st.unit}</div>
                      <div className="text-[9px] font-bold uppercase tracking-wider text-[#9A8A7D] mt-1">
                        {st.label}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* CONTINUE EDITING */}
              <section>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#8E7D70]">
                    Lanjutkan Menulis
                  </h2>
                  {project.chapters.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleCreateDocument(1)}
                      className="text-xs font-semibold text-[#8B3D27] dark:text-[#DF977F] cursor-pointer"
                    >
                      + Bab Baru
                    </button>
                  )}
                </div>
                {project.chapters.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => handleCreateDocument(1)}
                    className="w-full rounded-2xl border-2 border-dashed border-[#E6DCD1] dark:border-[#3E312B] bg-[#FCF9F5] dark:bg-[#211A16] p-6 flex items-center justify-center gap-3 text-[#9A8A7D] hover:border-[#8B3D27] hover:text-[#8B3D27] transition-colors cursor-pointer"
                  >
                    <Plus className="w-5 h-5" />
                    <span className="font-display text-base">
                      Buat Dokumen Pertama
                    </span>
                  </button>
                ) : (
                  <div className="space-y-2.5">
                    {project.chapters.map((ch, idx) => (
                      <div
                        key={ch.id}
                        className="rounded-2xl border border-[#EDE4DA] dark:border-[#362A24] bg-white dark:bg-[#261D18] p-4 flex items-center gap-3 hover:border-[#C47A63] transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setActiveId(ch.id);
                            setScreen('editor');
                          }}
                          className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <span className="w-11 h-11 rounded-xl border border-[#EDE4DA] dark:border-[#3E312B] bg-[#FAF6F0] dark:bg-[#2E231D] flex items-center justify-center text-[#8B3D27] dark:text-[#DF977F] shrink-0">
                            <FileText className="w-5 h-5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#9A8A7D]">
                              Babak {ch.act === 2 ? 'II' : ch.act === 3 ? 'III' : 'I'}
                            </div>
                            <div className="font-display text-base font-medium text-[#2A1F1A] dark:text-[#F5ECE4] truncate">
                              {ch.title}
                            </div>
                            <div className="text-[11px] text-[#9A8A7D] tabular-nums">
                              {countWords(ch.content).toLocaleString('id-ID')} kata
                            </div>
                          </div>
                        </button>
                        <div className="flex flex-col gap-0.5 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => onReorderChapter(ch.id, 'up')}
                            aria-label="Naikkan urutan bab"
                            className="p-1 text-[#9C8B7D] hover:text-[#8B3D27] disabled:opacity-25 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === project.chapters.length - 1}
                            onClick={() => onReorderChapter(ch.id, 'down')}
                            aria-label="Turunkan urutan bab"
                            className="p-1 text-[#9C8B7D] hover:text-[#8B3D27] disabled:opacity-25 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {onNavigate && (
                <FlowNextBanner
                  stepLabel="Langkah 5 → 6 (Opsional)"
                  hint="Ingin melihat peta dunia ceritamu, menaruh pin lokasi, atau menghitung hari perjalanan?"
                  ctaLabel="Buka Atlas"
                  onAction={() => onNavigate('atlas')}
                />
              )}
            </div>
          ) : activeChapter ? (
            /* Enhanced Mobile-First Editor */
            <div className="flex-1 flex flex-col px-4 sm:px-8 pt-4 pb-3 relative">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 pb-3 border-b border-[#F2EAE1] dark:border-[#30241E]">
                <input
                  value={activeChapter.title}
                  onChange={(e) =>
                    onUpdateChapter({
                      ...activeChapter,
                      title: e.target.value,
                      updatedAt: new Date().toISOString(),
                    })
                  }
                  className="flex-1 min-w-0 font-display text-2xl font-bold bg-transparent text-[#2A1F1A] dark:text-[#F5ECE4] focus:outline-none"
                />
                <div className="flex items-center gap-1.5 shrink-0">
                  <select
                    aria-label="Babak"
                    value={activeChapter.act}
                    onChange={(e) =>
                      onUpdateChapter({
                        ...activeChapter,
                        act: Number(e.target.value) as 1 | 2 | 3,
                      })
                    }
                    className="px-2 py-1.5 rounded-lg border border-[#EAE0D5] dark:border-[#3E312B] bg-transparent text-xs font-medium text-[#6E6259] dark:text-[#D9C9BC]"
                  >
                    <option value={1}>Babak I</option>
                    <option value={2}>Babak II</option>
                    <option value={3}>Babak III</option>
                  </select>
                  <select
                    aria-label="Status bab"
                    value={activeChapter.status}
                    onChange={(e) =>
                      onUpdateChapter({
                        ...activeChapter,
                        status: e.target.value as ChapterStatus,
                      })
                    }
                    className="px-2 py-1.5 rounded-lg border border-[#EAE0D5] dark:border-[#3E312B] bg-transparent text-xs font-medium text-[#6E6259] dark:text-[#D9C9BC]"
                  >
                    <option value="draft">Draf</option>
                    <option value="revision">Revisi</option>
                    <option value="done">Selesai</option>
                  </select>
                </div>
              </div>

              {/* Linked Wiki/Character Quick-Open Chips */}
              {chapterLinks.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-2.5 mb-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#9A8A7D] shrink-0">
                    Tautan:
                  </span>
                  {chapterLinks.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => onOpenWiki(entry.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F5E9E3] dark:bg-[#34211B] text-[#8B3D27] dark:text-[#DF977F] text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Link2 className="w-3 h-3" />
                      {entry.title}
                    </button>
                  ))}
                </div>
              )}

              {activeChapter.notes && !previewMode && (
                <div className="mb-3 px-3 py-2 rounded-xl bg-[#FAF4EC] dark:bg-[#2A201B] text-xs italic text-[#7D6F63] dark:text-[#C4B5A7]">
                  Catatan adegan: {activeChapter.notes}
                </div>
              )}

              {/* Editor vs Interactive Preview (clickable [[wikilinks]]) */}
              {previewMode ? (
                <div className="flex-1 overflow-y-auto min-h-[360px] py-2 font-display text-[16.5px] leading-[1.9] text-[#2A1F1A] dark:text-[#F5ECE4]">
                  {activeChapter.content.trim() ? (
                    <RichWikiText
                      text={activeChapter.content}
                      wiki={project.wiki}
                      onOpenWiki={onOpenWiki}
                    />
                  ) : (
                    <p className="italic text-[#B5A598]">
                      Naskah bab ini masih kosong.
                    </p>
                  )}
                </div>
              ) : (
                <textarea
                  ref={textareaRef}
                  value={activeChapter.content}
                  onChange={(e) => handleContentChange(e.target.value)}
                  placeholder="Mulai menulis... ketik [[ untuk menautkan karakter, lokasi, atau catatan wiki."
                  className={`flex-1 w-full min-h-[340px] resize-none bg-transparent text-base leading-[1.85] text-[#2A1F1A] dark:text-[#F5ECE4] placeholder:text-[#C5B8AC] focus:outline-none ${
                    project.writingMode === 'script'
                      ? 'font-mono text-sm'
                      : 'font-display'
                  }`}
                />
              )}

              {/* [[ Autocomplete Dropdown */}
              {mentionQuery !== null && mentionMatches.length > 0 && !previewMode && (
                <div className="absolute left-4 bottom-24 w-64 rounded-xl border border-[#DFD2C3] dark:border-[#3E312B] bg-white dark:bg-[#261D18] shadow-xl py-1 z-30">
                  {mentionMatches.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between px-3 py-2 text-xs hover:bg-[#F8EFEA] dark:hover:bg-[#34211B]"
                    >
                      <button
                        type="button"
                        onClick={() => insertWikilink(entry)}
                        className="flex-1 text-left font-medium truncate cursor-pointer"
                      >
                        {entry.title || 'Tanpa Judul'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenWiki(entry.id)}
                        className="text-[10px] text-[#8B3D27] ml-2 cursor-pointer"
                      >
                        Kartu
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Thumb-Friendly Mobile Formatting Toolbar */}
              {!previewMode && (
                <div className="mt-2 pt-2 border-t border-[#F2EAE1] dark:border-[#30241E] flex items-center gap-1 overflow-x-auto no-scrollbar">
                  <button
                    type="button"
                    disabled={undoStack.length === 0}
                    onClick={handleUndo}
                    aria-label="Urungkan"
                    className="w-9 h-9 rounded-lg border border-[#EAE0D5] dark:border-[#3E312B] flex items-center justify-center text-[#5C4E43] dark:text-[#D9C9BC] disabled:opacity-35 shrink-0 cursor-pointer"
                  >
                    <Undo2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={redoStack.length === 0}
                    onClick={handleRedo}
                    aria-label="Ulangi"
                    className="w-9 h-9 rounded-lg border border-[#EAE0D5] dark:border-[#3E312B] flex items-center justify-center text-[#5C4E43] dark:text-[#D9C9BC] disabled:opacity-35 shrink-0 cursor-pointer"
                  >
                    <Redo2 className="w-4 h-4" />
                  </button>
                  <span className="h-5 w-px bg-[#EAE0D5] dark:bg-[#3E312B] mx-0.5 shrink-0" />
                  <button
                    type="button"
                    onClick={() => wrapSelection('**', '**', 'teks')}
                    aria-label="Tebal"
                    className="w-9 h-9 rounded-lg hover:bg-[#F5E9E3] dark:hover:bg-[#34211B] flex items-center justify-center text-[#5C4E43] dark:text-[#D9C9BC] shrink-0 cursor-pointer"
                  >
                    <Bold className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => wrapSelection('*', '*', 'miring')}
                    aria-label="Miring"
                    className="w-9 h-9 rounded-lg hover:bg-[#F5E9E3] dark:hover:bg-[#34211B] flex items-center justify-center text-[#5C4E43] dark:text-[#D9C9BC] shrink-0 cursor-pointer"
                  >
                    <Italic className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => wrapSelection('“', '”', 'dialog')}
                    aria-label="Tanda kutip dialog"
                    className="w-9 h-9 rounded-lg hover:bg-[#F5E9E3] dark:hover:bg-[#34211B] flex items-center justify-center text-[#5C4E43] dark:text-[#D9C9BC] shrink-0 cursor-pointer"
                  >
                    <Quote className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertAtCursor('\n\n***\n\n')}
                    aria-label="Pemisah adegan"
                    title="Pemisah Adegan ***"
                    className="w-9 h-9 rounded-lg hover:bg-[#F5E9E3] dark:hover:bg-[#34211B] flex items-center justify-center text-[#5C4E43] dark:text-[#D9C9BC] shrink-0 cursor-pointer"
                  >
                    <SeparatorHorizontal className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      insertAtCursor('[[');
                      setMentionQuery('');
                    }}
                    aria-label="Sisipkan tautan wiki"
                    title="Tautan Wiki [["
                    className="px-2.5 h-9 rounded-lg bg-[#F5E9E3] dark:bg-[#34211B] text-[#8B3D27] dark:text-[#DF977F] text-xs font-mono font-bold shrink-0 cursor-pointer"
                  >
                    [[
                  </button>
                </div>
              )}

              <div className="pt-2 flex items-center justify-between text-xs text-[#9A8A7D] tabular-nums">
                <span>{countWords(activeChapter.content)} kata</span>
                <span>{savedNotice || 'Tersimpan lokal otomatis'}</span>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center gap-4">
              <p className="font-display italic text-[#9A8A7D]">
                Belum ada dokumen dipilih.
              </p>
              <button
                type="button"
                onClick={() => handleCreateDocument(1)}
                className="px-5 py-2.5 rounded-xl bg-[#8B3D27] text-white text-xs font-semibold cursor-pointer"
              >
                + Buat Dokumen Pertama
              </button>
            </div>
          )}
        </div>
      </main>

      {/* Quick Reference Bottom Sheet (keeps writer in flow!) */}
      {showRefSheet && (
        <div
          className="no-print fixed inset-0 z-[80] flex items-end md:items-stretch md:justify-end bg-black/40"
          onClick={() => setShowRefSheet(false)}
        >
          <aside
            className="flex flex-col w-full md:max-w-sm max-h-[78dvh] md:max-h-full rounded-t-3xl md:rounded-none bg-[#FFFDF9] dark:bg-[#241C18] border-t md:border-l border-[#E4D7C8] dark:border-[#3A2E28] shadow-2xl pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="md:hidden w-10 h-1 rounded-full bg-[#CBBBA8] mx-auto mt-2.5 shrink-0" />
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#EFE5D8] dark:border-[#342822]">
              <h2 className="font-display text-base font-semibold">
                Referensi Cepat
              </h2>
              <button
                type="button"
                onClick={() => setShowRefSheet(false)}
                className="p-1.5 text-[#8C7B6E] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-4 py-2.5 border-b border-[#F2EAE1] dark:border-[#30241E]">
              <div className="relative">
                <Search className="w-4 h-4 text-[#B5A598] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={refSearch}
                  onChange={(e) => setRefSearch(e.target.value)}
                  placeholder="Cari tokoh, lokasi, peristiwa..."
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-[#EAE0D5] dark:border-[#3A2E28] bg-white dark:bg-[#1E1714] focus:outline-none focus:border-[#8B3D27]"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {refList.length === 0 ? (
                <p className="text-xs italic text-[#9A8A7D] text-center py-8">
                  Belum ada catatan karakter atau wiki.
                </p>
              ) : (
                refList.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-[#EAE0D5] dark:border-[#3A2E28] bg-white dark:bg-[#2A201B] p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onOpenWiki(item.id);
                        }}
                        className="font-display text-sm font-semibold text-left truncate hover:text-[#8B3D27] cursor-pointer"
                      >
                        {item.title || 'Tanpa Judul'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          insertAtCursor(`[[${item.title}]]`);
                          setShowRefSheet(false);
                        }}
                        className="px-2 py-1 rounded-md bg-[#F5E9E3] dark:bg-[#3A251E] text-[#8B3D27] dark:text-[#DF977F] text-[10px] font-semibold shrink-0 cursor-pointer"
                      >
                        Sisipkan
                      </button>
                    </div>
                    <div className="text-[10px] text-[#9A8A7D]">
                      {WIKI_CATEGORIES[item.category].label}
                    </div>
                    {item.summary && (
                      <p className="text-xs text-[#6E6259] dark:text-[#B5A598] line-clamp-2">
                        {item.summary}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Chapter Revisions / Draft Snapshots Modal */}
      {showRevisions && activeChapter && (
        <div
          className="no-print fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4"
          onClick={() => setShowRevisions(false)}
        >
          <div
            className="w-full max-w-md max-h-[80dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#FFFDF9] dark:bg-[#241C18] border border-[#E4D7C8] dark:border-[#3A2E28] overflow-hidden pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#EFE5D8] dark:border-[#342822]">
              <h2 className="font-display text-lg font-semibold">
                Riwayat Draf Revisi
              </h2>
              <button
                type="button"
                onClick={() => setShowRevisions(false)}
                className="p-1.5 text-[#8C7B6E] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 border-b border-[#F2EAE1] dark:border-[#30241E]">
              <button
                type="button"
                onClick={handleSaveSnapshot}
                className="w-full py-2.5 rounded-xl bg-[#8B3D27] hover:bg-[#73301E] text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Simpan Titik Revisi Saat Ini ({countWords(activeChapter.content)}{' '}
                kata)
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {(activeChapter.revisions || []).length === 0 ? (
                <p className="font-display italic text-xs text-[#9A8A7D] text-center py-6">
                  Belum ada titik revisi tersimpan untuk bab ini.
                </p>
              ) : (
                (activeChapter.revisions || []).map((rev) => (
                  <div
                    key={rev.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#EAE0D5] dark:border-[#3A2E28] bg-white dark:bg-[#2A201B] p-3"
                  >
                    <div className="min-w-0">
                      <div className="font-display text-sm font-semibold">
                        {rev.label}
                      </div>
                      <div className="text-[11px] text-[#9A8A7D] tabular-nums">
                        {rev.wordCount} kata ·{' '}
                        {new Date(rev.savedAt).toLocaleString('id-ID', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRestoreSnapshot(rev)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#DFD2C3] text-xs font-medium text-[#8B3D27] hover:bg-[#F5E9E3] shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Pulihkan
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Printable Book Manuscript Layout (triggered by window.print() for PDF export) */}
      <div className="print-manuscript-plate">
        <div className="min-h-[90vh] flex flex-col items-center justify-center text-center px-12">
          <div className="text-xs uppercase tracking-[0.25em] text-[#7D6F63] mb-6">
            {project.genre || 'Novel'}
          </div>
          <h1 className="text-5xl font-bold text-[#2A1F1A] mb-4">
            {project.title}
          </h1>
          {project.subtitle && (
            <p className="italic text-lg text-[#5C4E43] max-w-xl mb-10">
              {project.subtitle}
            </p>
          )}
          <div className="text-base text-[#2A1F1A]">
            {project.author || 'Penulis'}
          </div>
        </div>

        {project.chapters.length > 0 && (
          <div className="manuscript-page-break px-12 py-10">
            <h2 className="text-2xl font-bold mb-6 border-b border-[#DDD] pb-2">
              Daftar Isi
            </h2>
            <ol className="space-y-2 text-sm">
              {project.chapters.map((ch, i) => (
                <li key={ch.id} className="flex justify-between">
                  <span>
                    {i + 1}. {ch.title}
                  </span>
                  <span className="text-[#7D6F63]">
                    {countWords(ch.content)} kata
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}

        {project.chapters.map((ch) => (
          <article key={ch.id} className="manuscript-page-break px-12 py-10">
            <div className="text-xs uppercase tracking-[0.2em] text-[#7D6F63] mb-2">
              Babak {ch.act === 2 ? 'II' : ch.act === 3 ? 'III' : 'I'}
            </div>
            <h2 className="text-3xl font-bold mb-8">{ch.title}</h2>
            <div className="text-[12pt] leading-[1.9] whitespace-pre-wrap text-[#1F1916]">
              {ch.content}
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
