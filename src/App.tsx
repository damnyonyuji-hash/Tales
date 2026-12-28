/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppView,
  AtlasData,
  Chapter,
  CustomTemplate,
  MoodboardItem,
  MoodboardStroke,
  PlotEdge,
  QuickNote,
  TodoItem,
  WikiEntry,
  WorldProject,
  WorkspaceState,
  WritingMode,
} from './types';
import { createSeedProject } from './data/seedWorld';
import {
  clearProjectContent,
  createBlankProject,
  createDefaultCharacterPages,
  createDefaultWikiPages,
  createEmptyWorkspace,
  loadWorkspace,
  purgeAllLocalStorage,
  saveWorkspace,
} from './lib/storage';
import { CATEGORY_ATTRIBUTE_TEMPLATES, uid } from './lib/labels';
import {
  BookOpen,
  ChevronLeft,
  Clock,
  Globe,
  Home,
  Image as ImageIcon,
  Lightbulb,
  Map as MapIcon,
  Search,
  Users,
} from 'lucide-react';
import { BookshelfView } from './components/BookshelfView';
import { OverviewView } from './components/OverviewView';
import { CharactersView } from './components/CharactersView';
import { GalleryView } from './components/GalleryView';
import { WikiView } from './components/WikiView';
import { PlotView } from './components/PlotView';
import { AtelierView } from './components/AtelierView';
import { AtlasView } from './components/AtlasView';
import { WikiCardDrawer } from './components/WikiCardDrawer';
import { ProjectModal } from './components/ProjectModal';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { QuickIdeaModal } from './components/QuickIdeaModal';
import { TUTORIAL_STEPS, TutorialOverlay } from './components/TutorialOverlay';

const DOCK_ITEMS: {
  id: Exclude<AppView, 'bookshelf'>;
  label: string;
  breadcrumb: string;
  icon: typeof Home;
}[] = [
  { id: 'overview', label: 'Beranda', breadcrumb: '', icon: Home },
  { id: 'characters', label: 'Tokoh', breadcrumb: 'Lembar Karakter', icon: Users },
  { id: 'gallery', label: 'Moodboard', breadcrumb: 'Moodboard', icon: ImageIcon },
  { id: 'plot', label: 'Alur', breadcrumb: 'Alur & Plot', icon: Clock },
  { id: 'wiki', label: 'Wiki', breadcrumb: 'Wiki', icon: Globe },
  { id: 'atelier', label: 'Atelier', breadcrumb: 'Atelier', icon: BookOpen },
  { id: 'atlas', label: 'Atlas', breadcrumb: 'Atlas', icon: MapIcon },
];

export default function App() {
  const [workspace, setWorkspace] = useState<WorkspaceState>(() => loadWorkspace());
  const [view, setView] = useState<AppView>('bookshelf');
  const [openWikiState, setOpenWikiState] = useState<{
    id: string;
    edit?: boolean;
  } | null>(null);
  const [atelierJumpChapterId, setAtelierJumpChapterId] = useState<string | null>(null);
  const [atlasFocusWikiId, setAtlasFocusWikiId] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showGlobalSearch, setShowGlobalSearch] = useState(false);
  const [showQuickIdeas, setShowQuickIdeas] = useState(false);
  const [atelierFocusMode, setAtelierFocusMode] = useState(false);

  // Tutorial is opt-in via ? button (no blocking arrival popup)
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStep, setTourStep] = useState(0);
  const [inputFocused, setInputFocused] = useState(false);

  // Hide floating mobile bottom dock while typing in forms/fields so it never covers inputs or submit buttons
  useEffect(() => {
    const isTextControl = (el: EventTarget | null): boolean => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName;
      if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
      if (tag === 'INPUT') {
        const type = ((el as HTMLInputElement).type || 'text').toLowerCase();
        return !['checkbox', 'radio', 'range', 'color', 'file', 'button', 'submit', 'reset'].includes(type);
      }
      return el.isContentEditable;
    };
    const onFocusIn = (e: FocusEvent) => {
      if (isTextControl(e.target)) setInputFocused(true);
    };
    const onFocusOut = () => {
      window.setTimeout(() => {
        setInputFocused(isTextControl(document.activeElement));
      }, 60);
    };
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
    };
  }, []);

  const handleCloseTour = useCallback(() => {
    setTourOpen(false);
  }, []);

  const handleChangeTourStep = useCallback((nextIdx: number) => {
    const clamped = Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, nextIdx));
    setTourStep(clamped);
    setView(TUTORIAL_STEPS[clamped].view);
  }, []);

  const handleStartTour = useCallback(() => {
    const currentIdx = TUTORIAL_STEPS.findIndex((s) => s.view === view);
    const startIdx = currentIdx >= 0 ? currentIdx : 0;
    setTourStep(startIdx);
    setView(TUTORIAL_STEPS[startIdx].view);
    setTourOpen(true);
  }, [view]);

  // Sync Tailwind dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (workspace.theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
  }, [workspace.theme]);

  // Global search keyboard shortcut (Cmd/Ctrl + K)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowGlobalSearch((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Automatically exit Atelier focus mode when navigating away
  useEffect(() => {
    if (view !== 'atelier' && atelierFocusMode) {
      setAtelierFocusMode(false);
    }
  }, [view, atelierFocusMode]);

  // Debounced local-only persistence
  const saveTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveWorkspace(workspace);
    }, 220);
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [workspace]);

  const activeProject = useMemo(
    () =>
      workspace.projects.find((p) => p.id === workspace.activeProjectId) ||
      workspace.projects[0],
    [workspace.projects, workspace.activeProjectId]
  );

  const updateActiveProject = useCallback(
    (updater: (p: WorldProject) => WorldProject) => {
      setWorkspace((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === prev.activeProjectId
            ? { ...updater(p), updatedAt: new Date().toISOString() }
            : p
        ),
      }));
    },
    []
  );

  const handleOpenWiki = useCallback((entryId: string, edit = false) => {
    setOpenWikiState({ id: entryId, edit });
  }, []);

  const handleSaveWikiEntry = useCallback(
    (updated: WikiEntry) => {
      updateActiveProject((p) => ({
        ...p,
        wiki: p.wiki.map((w) => (w.id === updated.id ? updated : w)),
        atlas: {
          ...p.atlas,
          pins: p.atlas.pins.map((pin) =>
            pin.wikiId === updated.id ? { ...pin, label: updated.title || pin.label } : pin
          ),
        },
      }));
    },
    [updateActiveProject]
  );

  const handleCreateWikiEntry = useCallback(
    (entry: WikiEntry) => {
      updateActiveProject((p) => ({ ...p, wiki: [...p.wiki, entry] }));
    },
    [updateActiveProject]
  );

  const handleCreatePlaceWiki = useCallback(
    (title: string, summary: string): WikiEntry => {
      const attributes: Record<string, string> = {};
      for (const k of CATEGORY_ATTRIBUTE_TEMPLATES.place) attributes[k] = '';
      const entry: WikiEntry = {
        id: uid('w'),
        title,
        category: 'place',
        wikiCategory: 'locations',
        subtitle: 'Lokasi Peta Atlas',
        summary,
        body: '',
        attributes,
        graphX: 160 + Math.round(Math.random() * 240),
        graphY: 160 + Math.round(Math.random() * 180),
        updatedAt: new Date().toISOString(),
      };
      updateActiveProject((p) => ({ ...p, wiki: [...p.wiki, entry] }));
      return entry;
    },
    [updateActiveProject]
  );

  const handleDeleteWikiEntry = useCallback(
    (entryId: string) => {
      updateActiveProject((p) => ({
        ...p,
        wiki: p.wiki.filter((w) => w.id !== entryId),
        edges: p.edges.filter((e) => e.fromId !== entryId && e.toId !== entryId),
        worldBoardIds: (p.worldBoardIds || []).filter((id) => id !== entryId),
        atlas: {
          ...p.atlas,
          pins: p.atlas.pins.filter((pin) => pin.wikiId !== entryId),
        },
      }));
    },
    [updateActiveProject]
  );

  const handleSaveTemplate = useCallback(
    (tpl: CustomTemplate) => {
      updateActiveProject((p) => ({
        ...p,
        customTemplates: [tpl, ...(p.customTemplates || [])],
      }));
    },
    [updateActiveProject]
  );

  const handleDeleteTemplate = useCallback(
    (tplId: string) => {
      updateActiveProject((p) => ({
        ...p,
        customTemplates: (p.customTemplates || []).filter((t) => t.id !== tplId),
      }));
    },
    [updateActiveProject]
  );

  const handleMoveNode = useCallback(
    (entryId: string, x: number, y: number) => {
      updateActiveProject((p) => ({
        ...p,
        wiki: p.wiki.map((w) =>
          w.id === entryId ? { ...w, graphX: x, graphY: y } : w
        ),
      }));
    },
    [updateActiveProject]
  );

  const handleAddEdge = useCallback(
    (edge: PlotEdge) => {
      updateActiveProject((p) => {
        const dup = p.edges.some(
          (e) =>
            e.fromId === edge.fromId &&
            e.toId === edge.toId &&
            e.relation === edge.relation
        );
        if (dup) return p;
        return { ...p, edges: [...p.edges, edge] };
      });
    },
    [updateActiveProject]
  );

  const handleDeleteEdge = useCallback(
    (edgeId: string) => {
      updateActiveProject((p) => ({
        ...p,
        edges: p.edges.filter((e) => e.id !== edgeId),
      }));
    },
    [updateActiveProject]
  );

  const handleUpdateMoodboard = useCallback(
    (items: MoodboardItem[], strokes: MoodboardStroke[]) => {
      updateActiveProject((p) => ({
        ...p,
        moodboardItems: items,
        moodboardStrokes: strokes,
      }));
    },
    [updateActiveProject]
  );

  const handleUpdateChapter = useCallback(
    (chapter: Chapter) => {
      updateActiveProject((p) => ({
        ...p,
        chapters: p.chapters.map((c) => (c.id === chapter.id ? chapter : c)),
      }));
    },
    [updateActiveProject]
  );

  const handleAddChapter = useCallback(
    (chapter: Chapter) => {
      updateActiveProject((p) => ({
        ...p,
        chapters: [...p.chapters, chapter],
      }));
    },
    [updateActiveProject]
  );

  const handleDeleteChapter = useCallback(
    (chapterId: string) => {
      updateActiveProject((p) => ({
        ...p,
        chapters: p.chapters.filter((c) => c.id !== chapterId),
      }));
    },
    [updateActiveProject]
  );

  const handleReorderChapter = useCallback(
    (chapterId: string, dir: 'up' | 'down') => {
      updateActiveProject((p) => {
        const idx = p.chapters.findIndex((c) => c.id === chapterId);
        if (idx === -1) return p;
        const swap = dir === 'up' ? idx - 1 : idx + 1;
        if (swap < 0 || swap >= p.chapters.length) return p;
        const next = [...p.chapters];
        [next[idx], next[swap]] = [next[swap], next[idx]];
        return { ...p, chapters: next };
      });
    },
    [updateActiveProject]
  );

  const handleUpdateTargets = useCallback(
    (patch: { targetWords?: number; dailyGoalWords?: number }) => {
      updateActiveProject((p) => ({ ...p, ...patch }));
    },
    [updateActiveProject]
  );

  const handleRecordWritingDelta = useCallback(
    (dateKey: string, deltaWords: number) => {
      updateActiveProject((p) => {
        const log = { ...(p.writingLog || {}) };
        log[dateKey] = Math.max(0, (log[dateKey] || 0) + deltaWords);
        return { ...p, writingLog: log };
      });
    },
    [updateActiveProject]
  );

  const handleChangeWritingMode = useCallback(
    (mode: WritingMode) => {
      updateActiveProject((p) => ({ ...p, writingMode: mode }));
    },
    [updateActiveProject]
  );

  const handleUpdateAtlas = useCallback(
    (atlas: AtlasData) => {
      updateActiveProject((p) => ({ ...p, atlas }));
    },
    [updateActiveProject]
  );

  const handleJumpToChapter = useCallback((chapterId: string) => {
    setAtelierJumpChapterId(chapterId);
    setView('atelier');
  }, []);

  const handleJumpToMapPin = useCallback((wikiId: string) => {
    setAtlasFocusWikiId(wikiId);
    setView('atlas');
  }, []);

  const handleUpdateTodos = useCallback(
    (projectId: string, todos: TodoItem[]) => {
      setWorkspace((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === projectId ? { ...p, todos } : p
        ),
      }));
    },
    []
  );

  const handleAddQuickNote = useCallback(
    (note: QuickNote) => {
      updateActiveProject((p) => ({
        ...p,
        quickNotes: [note, ...(p.quickNotes || [])],
      }));
    },
    [updateActiveProject]
  );

  const handleDeleteQuickNote = useCallback(
    (noteId: string) => {
      updateActiveProject((p) => ({
        ...p,
        quickNotes: (p.quickNotes || []).filter((n) => n.id !== noteId),
      }));
    },
    [updateActiveProject]
  );

  const handlePromoteQuickNote = useCallback(
    (note: QuickNote, target: 'character' | 'wiki' | 'event' | 'chapter') => {
      const firstLine = (note.text.split('\n')[0] || '').trim();
      const shortTitle =
        firstLine.length > 40 ? `${firstLine.slice(0, 40).trim()}…` : firstLine;
      const now = new Date().toISOString();

      if (target === 'character') {
        const entry: WikiEntry = {
          id: uid('w'),
          title: shortTitle || 'Tokoh dari Ide',
          category: 'character',
          subtitle: '',
          summary: note.text,
          body: '',
          attributes: {},
          sheetPages: createDefaultCharacterPages(),
          graphX: 160 + Math.round(Math.random() * 240),
          graphY: 160 + Math.round(Math.random() * 180),
          updatedAt: now,
        };
        updateActiveProject((p) => ({
          ...p,
          wiki: [...p.wiki, entry],
          quickNotes: (p.quickNotes || []).filter((n) => n.id !== note.id),
        }));
        setShowQuickIdeas(false);
        setView('characters');
        setOpenWikiState({ id: entry.id, edit: true });
        return;
      }

      if (target === 'wiki') {
        const entry: WikiEntry = {
          id: uid('w'),
          title: shortTitle || 'Catatan Wiki dari Ide',
          category: 'lore',
          wikiCategory: 'lore',
          subtitle: '',
          summary: note.text,
          body: '',
          attributes: {},
          sheetPages: createDefaultWikiPages('lore'),
          graphX: 160 + Math.round(Math.random() * 240),
          graphY: 160 + Math.round(Math.random() * 180),
          updatedAt: now,
        };
        updateActiveProject((p) => ({
          ...p,
          wiki: [...p.wiki, entry],
          quickNotes: (p.quickNotes || []).filter((n) => n.id !== note.id),
        }));
        setShowQuickIdeas(false);
        setView('wiki');
        setOpenWikiState({ id: entry.id, edit: true });
        return;
      }

      if (target === 'event') {
        const entry: WikiEntry = {
          id: uid('w'),
          title: shortTitle || 'Peristiwa dari Ide',
          category: 'event',
          wikiCategory: 'history',
          subtitle: '',
          summary: note.text,
          body: '',
          act: 1,
          attributes: {},
          graphX: 160 + Math.round(Math.random() * 240),
          graphY: 160 + Math.round(Math.random() * 180),
          updatedAt: now,
        };
        updateActiveProject((p) => ({
          ...p,
          wiki: [...p.wiki, entry],
          quickNotes: (p.quickNotes || []).filter((n) => n.id !== note.id),
        }));
        setShowQuickIdeas(false);
        setView('plot');
        return;
      }

      const nextChapterNum = activeProject.chapters.length + 1;
      const chapter: Chapter = {
        id: uid('ch'),
        title: shortTitle || `Bab ${nextChapterNum}`,
        content: note.text,
        notes: 'Dibuat dari Ide Cepat',
        act: 1,
        status: 'draft',
        linkedEntryIds: [],
        revisions: [],
        updatedAt: now,
      };
      updateActiveProject((p) => ({
        ...p,
        chapters: [...p.chapters, chapter],
        quickNotes: (p.quickNotes || []).filter((n) => n.id !== note.id),
      }));
      setShowQuickIdeas(false);
      setAtelierJumpChapterId(chapter.id);
      setView('atelier');
    },
    [activeProject.chapters.length, updateActiveProject]
  );

  const openWikiEntry = openWikiState
    ? activeProject.wiki.find((w) => w.id === openWikiState.id) || null
    : null;

  const activeDock = DOCK_ITEMS.find((n) => n.id === view) || DOCK_ITEMS[0];
  const isBookshelf = view === 'bookshelf';
  const hideOuterChrome = isBookshelf || (atelierFocusMode && view === 'atelier');

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#FFFDFA] dark:bg-[#1A1412] text-[#2A1F1A] dark:text-[#F0E6DC]">
      {/* Breadcrumb header matching screenshots (hidden on Bookshelf home & Atelier focus mode) */}
      {!hideOuterChrome && (
        <header className="no-print sticky top-0 z-30 pt-safe bg-[#FFFDFA]/95 dark:bg-[#1A1412]/95 backdrop-blur-sm">
          <div className="flex h-12 lg:h-[58px] items-center justify-between gap-3 px-4 md:px-6 lg:border-b lg:border-[#EFE8DF] lg:dark:border-[#342822]">
            {/* Left: < KEMBALI ◆ Module */}
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() =>
                  setView(view === 'overview' ? 'bookshelf' : 'overview')
                }
                className="inline-flex items-center gap-0.5 min-h-[38px] pr-1 text-[11px] font-bold tracking-[0.08em] uppercase text-[#8B3D27] dark:text-[#DF977F] hover:opacity-80 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4 -ml-1" />
                Kembali
              </button>
              {activeDock.breadcrumb && (
                <>
                  <span
                    aria-hidden="true"
                    className="text-[9px] text-[#C8B7A6] dark:text-[#665246]"
                  >
                    ◆
                  </span>
                  <span className="text-[12px] font-medium text-[#8C7E73] dark:text-[#B5A598] truncate">
                    {activeDock.breadcrumb}
                  </span>
                </>
              )}
            </div>

            {/* Center: Desktop inline nav */}
            <nav
              aria-label="Navigasi Desktop"
              className="hidden lg:flex items-center gap-5"
            >
              {DOCK_ITEMS.map((item) => {
                const active = view === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setView(item.id)}
                    className={`relative py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'text-[#8B3D27] dark:text-[#DF977F]'
                        : 'text-[#6E6259] hover:text-[#2A1F1A] dark:text-[#B5A598] dark:hover:text-[#F5ECE4]'
                    }`}
                  >
                    {item.label}
                    {active && (
                      <span className="absolute inset-x-0 bottom-0 h-[2.5px] rounded-t bg-[#8B3D27] dark:bg-[#C47A63]" />
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Right: Search, Quick Ideas & Desktop Settings */}
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setShowGlobalSearch(true)}
                aria-label="Cari global"
                title="Cari global (Ctrl+K)"
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl text-[#8C7E73] hover:text-[#8B3D27] dark:text-[#B5A598] dark:hover:text-[#DF977F] hover:bg-[#F5E9E3] dark:hover:bg-[#34211B] transition-colors cursor-pointer"
              >
                <Search className="w-[18px] h-[18px]" />
              </button>
              <button
                type="button"
                onClick={() => setShowQuickIdeas(true)}
                aria-label="Ide cepat"
                title="Ide cepat"
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl text-[#8C7E73] hover:text-[#8B3D27] dark:text-[#B5A598] dark:hover:text-[#DF977F] hover:bg-[#F5E9E3] dark:hover:bg-[#34211B] transition-colors cursor-pointer"
              >
                <Lightbulb className="w-[18px] h-[18px]" />
              </button>
              <button
                type="button"
                onClick={() => setShowSettings(true)}
                className="hidden lg:inline-flex items-center ml-1 px-3.5 py-1.5 text-xs font-semibold rounded-xl border border-[#EAE0D5] dark:border-[#3A2E28] text-[#5C4E43] dark:text-[#D9C9BC] hover:border-[#8B3D27] cursor-pointer"
              >
                Pengaturan
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Active Workspace Screen */}
      <div
        className={`flex-1 no-print ${
          hideOuterChrome ? '' : 'pb-[calc(104px+env(safe-area-inset-bottom,0px))] lg:pb-0'
        }`}
      >
        {view === 'bookshelf' && (
          <BookshelfView
            projects={workspace.projects}
            activeProject={activeProject}
            onOpenProject={(id) => {
              setWorkspace((prev) => ({ ...prev, activeProjectId: id }));
              setView('overview');
            }}
            onCreateProject={(title, genre, color) => {
              const proj = createBlankProject(title, genre, '');
              proj.spineColor = color;
              setWorkspace((prev) => ({
                ...prev,
                projects: [...prev.projects, proj],
                activeProjectId: proj.id,
              }));
            }}
            onUpdateTodos={handleUpdateTodos}
            onOpenSettings={() => setShowSettings(true)}
            onOpenTour={handleStartTour}
            onOpenSearch={() => setShowGlobalSearch(true)}
            onOpenQuickIdeas={() => setShowQuickIdeas(true)}
          />
        )}

        {view === 'overview' && (
          <OverviewView
            project={activeProject}
            onNavigate={setView}
            onOpenWiki={(id) => handleOpenWiki(id)}
            onOpenChapter={handleJumpToChapter}
            onUpdateProjectMeta={(patch) =>
              updateActiveProject((p) => ({ ...p, ...patch }))
            }
            onOpenSettings={() => setShowSettings(true)}
          />
        )}

        {view === 'characters' && (
          <CharactersView
            project={activeProject}
            onOpenWiki={handleOpenWiki}
            onCreateEntry={handleCreateWikiEntry}
            onSaveEntry={handleSaveWikiEntry}
            onDeleteEntry={handleDeleteWikiEntry}
            onSaveTemplate={handleSaveTemplate}
            onDeleteTemplate={handleDeleteTemplate}
            onJumpToChapter={handleJumpToChapter}
            onJumpToMapPin={handleJumpToMapPin}
            onNavigate={setView}
          />
        )}

        {view === 'gallery' && (
          <GalleryView
            project={activeProject}
            onUpdateMoodboard={handleUpdateMoodboard}
            onOpenWiki={(id) => handleOpenWiki(id)}
          />
        )}

        {view === 'wiki' && (
          <WikiView
            project={activeProject}
            onOpenWiki={handleOpenWiki}
            onCreateEntry={handleCreateWikiEntry}
            onSaveEntry={handleSaveWikiEntry}
            onDeleteEntry={handleDeleteWikiEntry}
            onSaveTemplate={handleSaveTemplate}
            onJumpToChapter={handleJumpToChapter}
            onJumpToMapPin={handleJumpToMapPin}
            onOpenSettings={() => setShowSettings(true)}
            onNavigate={setView}
          />
        )}

        {view === 'plot' && (
          <PlotView
            project={activeProject}
            onOpenWiki={handleOpenWiki}
            onMoveNode={handleMoveNode}
            onAddEdge={handleAddEdge}
            onDeleteEdge={handleDeleteEdge}
            onCreateEvent={handleCreateWikiEntry}
            onUpdateEntry={handleSaveWikiEntry}
            onDeleteEntry={handleDeleteWikiEntry}
            onAddChapter={handleAddChapter}
            onJumpToChapter={handleJumpToChapter}
            onNavigate={setView}
          />
        )}

        {view === 'atelier' && (
          <AtelierView
            project={activeProject}
            initialChapterId={atelierJumpChapterId}
            focusMode={atelierFocusMode}
            onToggleFocusMode={setAtelierFocusMode}
            onUpdateChapter={handleUpdateChapter}
            onAddChapter={handleAddChapter}
            onDeleteChapter={handleDeleteChapter}
            onReorderChapter={handleReorderChapter}
            onChangeWritingMode={handleChangeWritingMode}
            onUpdateTargets={handleUpdateTargets}
            onRecordWritingDelta={handleRecordWritingDelta}
            onOpenWiki={(id) => handleOpenWiki(id)}
            onNavigate={setView}
          />
        )}

        {view === 'atlas' && (
          <AtlasView
            project={activeProject}
            focusWikiId={atlasFocusWikiId}
            onUpdateAtlas={handleUpdateAtlas}
            onOpenWiki={(id) => handleOpenWiki(id)}
            onCreatePlaceWiki={handleCreatePlaceWiki}
          />
        )}
      </div>

      {/* Quick Wiki Card Drawer (used from Atlas pins, Atelier wikilinks, Plot links) */}
      <WikiCardDrawer
        entry={openWikiEntry}
        project={activeProject}
        startInEdit={Boolean(openWikiState?.edit)}
        onClose={() => setOpenWikiState(null)}
        onOpenWiki={(id) => handleOpenWiki(id, false)}
        onSaveEntry={handleSaveWikiEntry}
        onDeleteEntry={handleDeleteWikiEntry}
        onJumpToChapter={handleJumpToChapter}
        onJumpToMapPin={handleJumpToMapPin}
      />

      {/* Settings & Local Data / Delete / Reset Modal */}
      <ProjectModal
        open={showSettings}
        workspace={workspace}
        activeProject={activeProject}
        onClose={() => setShowSettings(false)}
        onSelectProject={(id) =>
          setWorkspace((prev) => ({ ...prev, activeProjectId: id }))
        }
        onCreateProject={(proj) =>
          setWorkspace((prev) => ({
            ...prev,
            projects: [proj, ...prev.projects],
            activeProjectId: proj.id,
          }))
        }
        onDeleteProject={(id) =>
          setWorkspace((prev) => {
            if (prev.projects.length <= 1) return prev;
            const remaining = prev.projects.filter((p) => p.id !== id);
            return {
              ...prev,
              projects: remaining,
              activeProjectId:
                prev.activeProjectId === id
                  ? remaining[0].id
                  : prev.activeProjectId,
            };
          })
        }
        onUpdateProjectMeta={(patch) =>
          updateActiveProject((p) => ({ ...p, ...patch }))
        }
        onImportWorkspace={(ws) => setWorkspace(ws)}
        onToggleTheme={() =>
          setWorkspace((prev) => ({
            ...prev,
            theme: prev.theme === 'dark' ? 'light' : 'dark',
          }))
        }
        onClearActiveProject={() => {
          updateActiveProject((p) => clearProjectContent(p));
        }}
        onResetAllEmpty={() => {
          purgeAllLocalStorage();
          setWorkspace(createEmptyWorkspace(workspace.theme));
          setView('bookshelf');
        }}
        onLoadSampleWorld={() => {
          const sample = createSeedProject();
          setWorkspace((prev) => ({
            ...prev,
            projects: [sample, ...prev.projects],
            activeProjectId: sample.id,
          }));
          setView('overview');
        }}
      />

      {/* Global Search Modal (Ctrl/Cmd+K) */}
      <GlobalSearchModal
        open={showGlobalSearch}
        project={activeProject}
        onClose={() => setShowGlobalSearch(false)}
        onOpenWiki={(id) => handleOpenWiki(id, false)}
        onOpenChapter={handleJumpToChapter}
        onOpenMapPin={handleJumpToMapPin}
        onOpenQuickIdeas={() => setShowQuickIdeas(true)}
      />

      {/* Quick Idea Capture Modal */}
      <QuickIdeaModal
        open={showQuickIdeas}
        notes={activeProject.quickNotes || []}
        onClose={() => setShowQuickIdeas(false)}
        onAddNote={handleAddQuickNote}
        onDeleteNote={handleDeleteQuickNote}
        onPromote={handlePromoteQuickNote}
      />

      {/* Opt-in Guided Tutorial */}
      <TutorialOverlay
        open={tourOpen}
        stepIndex={tourStep}
        onChangeStep={handleChangeTourStep}
        onClose={handleCloseTour}
      />

      {/* Floating 7-Icon Terracotta Bottom Dock (matching screenshots, hidden on Bookshelf & Atelier focus mode) */}
      {!hideOuterChrome && (
        <nav
          aria-label="Navigasi Utama Ponsel"
          className={`lg:hidden fixed bottom-[calc(14px+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 no-print transition-all duration-200 ${
            tourOpen ? 'z-[45]' : 'z-40'
          } ${
            inputFocused && !tourOpen
              ? 'translate-y-24 opacity-0 pointer-events-none'
              : 'translate-y-0 opacity-100'
          }`}
        >
          <div className="flex items-center gap-0.5 sm:gap-1 rounded-2xl bg-[#8B3D27] dark:bg-[#5E281A] px-2 py-1.5 shadow-[0_10px_28px_rgba(64,24,14,0.3)] border border-[#A04F37]/50">
            {DOCK_ITEMS.map((item) => {
              const active = view === item.id;
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-label={item.label}
                  title={item.label}
                  onClick={() => {
                    setView(item.id);
                    if (tourOpen) {
                      const idx = TUTORIAL_STEPS.findIndex((s) => s.view === item.id);
                      if (idx >= 0) setTourStep(idx);
                    }
                  }}
                  className={`relative flex items-center justify-center w-[42px] h-[42px] sm:w-[46px] sm:h-[46px] rounded-xl transition-all duration-200 cursor-pointer ${
                    active
                      ? 'bg-[#C4826E] text-white shadow-[0_4px_12px_rgba(196,130,110,0.45)] -translate-y-0.5 scale-[1.06]'
                      : 'text-[#EACBC1]/80 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Icon
                    className="w-[19px] h-[19px] sm:w-[20px] sm:h-[20px]"
                    strokeWidth={active ? 2.2 : 1.9}
                  />
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
