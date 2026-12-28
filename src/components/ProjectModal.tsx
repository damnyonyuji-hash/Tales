import React, { useRef, useState } from 'react';
import {
  Copy,
  Download,
  Lock,
  Moon,
  Plus,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { WorldProject, WorkspaceState } from '../types';
import { uid } from '../lib/labels';
import {
  createBlankProject,
  downloadTextFile,
  exportProjectMarkdown,
} from '../lib/storage';

interface ProjectModalProps {
  open: boolean;
  workspace: WorkspaceState;
  activeProject: WorldProject;
  onClose: () => void;
  onSelectProject: (id: string) => void;
  onCreateProject: (proj: WorldProject) => void;
  onDeleteProject: (id: string) => void;
  onUpdateProjectMeta: (
    patch: Partial<Pick<WorldProject, 'title' | 'subtitle' | 'author' | 'genre'>>
  ) => void;
  onImportWorkspace: (ws: WorkspaceState) => void;
  onToggleTheme: () => void;
  onClearActiveProject: () => void;
  onResetAllEmpty: () => void;
  onLoadSampleWorld: () => void;
}

export function ProjectModal({
  open,
  workspace,
  activeProject,
  onClose,
  onSelectProject,
  onCreateProject,
  onDeleteProject,
  onUpdateProjectMeta,
  onImportWorkspace,
  onToggleTheme,
  onClearActiveProject,
  onResetAllEmpty,
  onLoadSampleWorld,
}: ProjectModalProps) {
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newGenre, setNewGenre] = useState('Fantasi');
  const [newAuthor, setNewAuthor] = useState(activeProject.author);
  const [importError, setImportError] = useState<string | null>(null);
  const [confirmMode, setConfirmMode] = useState<
    null | 'clear_project' | 'reset_all'
  >(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const proj = createBlankProject(newTitle, newGenre, newAuthor);
    onCreateProject(proj);
    setNewTitle('');
    setCreating(false);
    onClose();
  };

  const normalizeProject = (p: WorldProject): WorldProject => ({
    ...p,
    wiki: Array.isArray(p.wiki) ? p.wiki : [],
    edges: Array.isArray(p.edges) ? p.edges : [],
    moodboardItems: Array.isArray(p.moodboardItems) ? p.moodboardItems : [],
    moodboardStrokes: Array.isArray(p.moodboardStrokes) ? p.moodboardStrokes : [],
    todos: Array.isArray(p.todos) ? p.todos : [],
    quickNotes: Array.isArray(p.quickNotes) ? p.quickNotes : [],
    writingLog: p.writingLog && typeof p.writingLog === 'object' ? p.writingLog : {},
    customTemplates: Array.isArray(p.customTemplates) ? p.customTemplates : [],
    chapters: Array.isArray(p.chapters)
      ? p.chapters.map((c) => ({
          ...c,
          linkedEntryIds: Array.isArray(c.linkedEntryIds) ? c.linkedEntryIds : [],
          revisions: Array.isArray(c.revisions) ? c.revisions : [],
        }))
      : [],
  });

  const handleDuplicateProject = (proj: WorldProject) => {
    const cloned = normalizeProject(JSON.parse(JSON.stringify(proj)) as WorldProject);
    cloned.id = uid('proj');
    cloned.title = `${proj.title || 'Proyek'} (Salinan)`;
    cloned.updatedAt = new Date().toISOString();
    onCreateProject(cloned);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Record<string, unknown>;
        if (
          parsed &&
          Array.isArray(parsed.projects) &&
          parsed.projects.length > 0
        ) {
          const normalizedProjects = (parsed.projects as WorldProject[]).map(normalizeProject);
          const requestedActive = String(parsed.activeProjectId || '');
          const nextActive = normalizedProjects.some((p) => p.id === requestedActive)
            ? requestedActive
            : normalizedProjects[0].id;
          onImportWorkspace({
            ...(parsed as unknown as WorkspaceState),
            projects: normalizedProjects,
            activeProjectId: nextActive,
            theme: parsed.theme === 'dark' ? 'dark' : 'light',
          });
          setImportError(null);
          onClose();
        } else if (
          parsed &&
          typeof parsed.title === 'string' &&
          (Array.isArray(parsed.wiki) || Array.isArray(parsed.chapters))
        ) {
          const imported = normalizeProject(parsed as unknown as WorldProject);
          imported.id = uid('proj');
          imported.updatedAt = new Date().toISOString();
          onCreateProject(imported);
          setImportError(null);
          onClose();
        } else {
          setImportError('Format berkas cadangan tidak valid.');
        }
      } catch {
        setImportError('Gagal membaca berkas JSON.');
      } finally {
        if (fileRef.current) fileRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Pengaturan & Kelola Proyek"
    >
      <div
        className="flex flex-col w-full max-w-xl max-h-[92dvh] sm:max-h-[90vh] overflow-hidden rounded-t-3xl sm:rounded-2xl border-t sm:border border-[#E4D7C8] dark:border-[#3A2E28] bg-[#FFFDF9] dark:bg-[#241C18] shadow-2xl pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1 rounded-full bg-[#CBBBA8] dark:bg-[#4A3B32] mx-auto mt-2.5 shrink-0" />
        <div className="flex items-center justify-between border-b border-[#E4D7C8] dark:border-[#3A2E28] px-5 sm:px-6 py-3.5 shrink-0">
          <h2 className="font-display text-lg sm:text-xl font-semibold text-[#2A1F1A] dark:text-[#F5ECE4]">
            Pengaturan &amp; Proyek
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] text-[#6E6259] hover:text-[#2A1F1A] dark:text-[#B8A99B] dark:hover:text-[#F5ECE4] rounded-xl cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {/* Local privacy note */}
          <div className="flex items-start gap-2.5 rounded-xl border border-[#E4D7C8] dark:border-[#3A2E28] bg-[#FBF6EE] dark:bg-[#1A1412] p-3.5 text-xs text-[#5C4E43] dark:text-[#C2B3A6]">
            <Lock className="w-4 h-4 shrink-0 text-[#8B3D27] dark:text-[#DF977F] mt-0.5" />
            <p className="leading-relaxed">
              Seluruh naskah, Wiki, karakter, moodboard, alur plot, to-do, dan
              peta disimpan langsung di perangkat Anda tanpa data bawaan wajib.
            </p>
          </div>

          {/* Theme Switch */}
          <div className="flex items-center justify-between py-2 border-b border-[#EFE5D8] dark:border-[#342822]">
            <div>
              <p className="text-sm font-medium text-[#2A1F1A] dark:text-[#F5ECE4]">
                Tampilan Tema
              </p>
              <p className="text-xs text-[#6E6259] dark:text-[#B8A99B]">
                Pilih mode terang kertas atau mode gelap nyaman mata.
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-2 min-h-[40px] rounded-xl border border-[#DFD2C3] dark:border-[#44352C] px-3.5 py-2 text-xs font-medium text-[#2A1F1A] dark:text-[#F5ECE4] hover:bg-[#F3EAE0] dark:hover:bg-[#342822] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {workspace.theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5" />
                  Terang
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" />
                  Gelap
                </>
              )}
            </button>
          </div>

          {/* Active Project Info */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-[#6E6259] dark:text-[#B8A99B]">
              Detail Proyek Aktif
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={activeProject.title}
                onChange={(e) => onUpdateProjectMeta({ title: e.target.value })}
                placeholder="Judul novel"
                className="rounded-xl border border-[#DFD2C3] dark:border-[#44352C] bg-[#FBF6EE] dark:bg-[#1A1412] px-3 py-2.5 text-base sm:text-sm text-[#2A1F1A] dark:text-[#F5ECE4] focus:outline-none focus:border-[#8B3D27]"
              />
              <input
                type="text"
                value={activeProject.author}
                onChange={(e) => onUpdateProjectMeta({ author: e.target.value })}
                placeholder="Nama penulis"
                className="rounded-xl border border-[#DFD2C3] dark:border-[#44352C] bg-[#FBF6EE] dark:bg-[#1A1412] px-3 py-2.5 text-base sm:text-sm text-[#2A1F1A] dark:text-[#F5ECE4] focus:outline-none focus:border-[#8B3D27]"
              />
            </div>
            <input
              type="text"
              value={activeProject.subtitle}
              onChange={(e) => onUpdateProjectMeta({ subtitle: e.target.value })}
              placeholder="Deskripsi singkat / premis"
              className="w-full rounded-xl border border-[#DFD2C3] dark:border-[#44352C] bg-[#FBF6EE] dark:bg-[#1A1412] px-3 py-2.5 text-base sm:text-sm text-[#2A1F1A] dark:text-[#F5ECE4] focus:outline-none focus:border-[#8B3D27]"
            />
          </div>

          {/* Switch / Create / Delete Project */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#6E6259] dark:text-[#B8A99B]">
                Daftar Proyek ({workspace.projects.length})
              </h3>
              <button
                type="button"
                onClick={() => setCreating((c) => !c)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#8B3D27] dark:text-[#DF977F] hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Proyek Baru
              </button>
            </div>

            {creating && (
              <form
                onSubmit={handleCreate}
                className="rounded-xl border border-[#DFD2C3] dark:border-[#44352C] p-3.5 space-y-2.5 bg-[#FBF6EE] dark:bg-[#1A1412]"
              >
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Judul novel atau dunia baru..."
                  className="w-full rounded-xl border border-[#DFD2C3] dark:border-[#44352C] bg-[#FFFDF9] dark:bg-[#241C18] px-3 py-2 text-base sm:text-sm text-[#2A1F1A] dark:text-[#F5ECE4]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={newGenre}
                    onChange={(e) => setNewGenre(e.target.value)}
                    placeholder="Genre"
                    className="rounded-xl border border-[#DFD2C3] dark:border-[#44352C] bg-[#FFFDF9] dark:bg-[#241C18] px-3 py-2 text-base sm:text-xs text-[#2A1F1A] dark:text-[#F5ECE4]"
                  />
                  <input
                    type="text"
                    value={newAuthor}
                    onChange={(e) => setNewAuthor(e.target.value)}
                    placeholder="Penulis"
                    className="rounded-xl border border-[#DFD2C3] dark:border-[#44352C] bg-[#FFFDF9] dark:bg-[#241C18] px-3 py-2 text-base sm:text-xs text-[#2A1F1A] dark:text-[#F5ECE4]"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCreating(false)}
                    className="min-h-[40px] px-3 text-xs text-[#6E6259] dark:text-[#B8A99B] cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="min-h-[40px] px-4 py-1.5 text-xs font-medium text-white bg-[#8B3D27] hover:bg-[#73301E] rounded-xl cursor-pointer"
                  >
                    Buat Proyek
                  </button>
                </div>
              </form>
            )}

            <div className="divide-y divide-[#EFE5D8] dark:divide-[#342822] border border-[#E4D7C8] dark:border-[#3A2E28] rounded-xl overflow-hidden">
              {workspace.projects.map((p) => (
                <div
                  key={p.id}
                  className={`flex items-center justify-between px-4 py-2.5 text-sm transition-colors ${
                    p.id === activeProject.id
                      ? 'bg-[#F5E9E3] dark:bg-[#34211B] font-medium text-[#8B3D27] dark:text-[#DF977F]'
                      : 'hover:bg-[#FBF6EE] dark:hover:bg-[#2D231E] text-[#2A1F1A] dark:text-[#F5ECE4]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectProject(p.id);
                      onClose();
                    }}
                    className="flex-1 text-left truncate cursor-pointer py-1"
                  >
                    {p.title}
                  </button>
                  <div className="flex items-center gap-1.5 shrink-0 ml-3">
                    <span className="text-xs text-[#6E6259] dark:text-[#B8A99B]">
                      {p.id === activeProject.id
                        ? 'Aktif'
                        : `${p.chapters.length} bab`}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDuplicateProject(p)}
                      aria-label="Duplikat proyek"
                      title="Duplikat proyek"
                      className="p-1.5 text-[#A99A8D] hover:text-[#8B3D27] cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    {workspace.projects.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteProject(p.id)}
                        aria-label="Hapus proyek"
                        title="Hapus proyek"
                        className="p-1.5 text-[#A99A8D] hover:text-[#A63A24] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Delete Data & Reset Section (Explicitly requested by user!) */}
          <div className="space-y-3 pt-3 border-t border-[#EFE5D8] dark:border-[#342822]">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#A63A24] dark:text-[#E28570]">
              Hapus Data &amp; Reset
            </h3>

            {confirmMode === null ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmMode('clear_project')}
                  className="inline-flex items-center justify-center gap-2 min-h-[42px] rounded-xl border border-[#E5BFB5] dark:border-[#5C342B] bg-[#FDF5F3] dark:bg-[#2F1E1A] px-3.5 py-2 text-xs font-semibold text-[#A63A24] dark:text-[#E88B76] hover:bg-[#FAE8E4] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Kosongkan Isi Proyek Ini
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmMode('reset_all')}
                  className="inline-flex items-center justify-center gap-2 min-h-[42px] rounded-xl bg-[#A63A24] hover:bg-[#8E2F1C] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Hapus Semua Data &amp; Reset
                </button>
              </div>
            ) : (
              <div className="rounded-xl border border-[#E5BFB5] dark:border-[#5C342B] bg-[#FDF5F3] dark:bg-[#2F1E1A] p-4 space-y-3">
                <p className="text-xs text-[#6B2618] dark:text-[#F2C3B7] leading-relaxed">
                  {confirmMode === 'clear_project'
                    ? `Hapus semua karakter, wiki, moodboard, alur plot, bab, to-do, dan peta di "${activeProject.title}"? Tindakan ini tidak dapat dibatalkan.`
                    : 'Hapus seluruh proyek dan semua data lokal di perangkat ini lalu kembali ke 1 buku kosong? Tindakan ini tidak dapat dibatalkan.'}
                </p>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmMode(null)}
                    className="px-3.5 py-2 text-xs font-medium text-[#5C4E43] dark:text-[#D9C9BC] cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (confirmMode === 'clear_project') {
                        onClearActiveProject();
                      } else {
                        onResetAllEmpty();
                      }
                      setConfirmMode(null);
                      onClose();
                    }}
                    className="px-4 py-2 rounded-xl bg-[#A63A24] text-white text-xs font-semibold cursor-pointer"
                  >
                    Ya, Hapus Sekarang
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Backup & Export */}
          <div className="space-y-3 pt-3 border-t border-[#EFE5D8] dark:border-[#342822]">
            <h3 className="text-xs font-semibold text-[#6E6259] dark:text-[#B8A99B]">
              Cadangkan &amp; Ekspor
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `forgetales-backup-${new Date().toISOString().slice(0, 10)}.json`,
                    JSON.stringify(workspace, null, 2),
                    'application/json'
                  )
                }
                className="inline-flex items-center justify-center gap-1.5 min-h-[42px] rounded-xl border border-[#DFD2C3] dark:border-[#44352C] px-3 py-2 text-xs font-medium text-[#2A1F1A] dark:text-[#F5ECE4] hover:bg-[#F3EAE0] dark:hover:bg-[#342822] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Cadangkan Semua (.json)
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `${(activeProject.title || 'proyek').toLowerCase().replace(/\s+/g, '-')}.json`,
                    JSON.stringify(activeProject, null, 2),
                    'application/json'
                  )
                }
                className="inline-flex items-center justify-center gap-1.5 min-h-[42px] rounded-xl border border-[#DFD2C3] dark:border-[#44352C] px-3 py-2 text-xs font-medium text-[#2A1F1A] dark:text-[#F5ECE4] hover:bg-[#F3EAE0] dark:hover:bg-[#342822] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Ekspor Proyek Ini (.json)
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `${activeProject.title.toLowerCase().replace(/\s+/g, '-')}.md`,
                    exportProjectMarkdown(activeProject),
                    'text/markdown;charset=utf-8'
                  )
                }
                className="inline-flex items-center justify-center gap-1.5 min-h-[42px] rounded-xl border border-[#DFD2C3] dark:border-[#44352C] px-3 py-2 text-xs font-medium text-[#2A1F1A] dark:text-[#F5ECE4] hover:bg-[#F3EAE0] dark:hover:bg-[#342822] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Ekspor Naskah (.md)
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 min-h-[42px] rounded-xl border border-[#DFD2C3] dark:border-[#44352C] px-3 py-2 text-xs font-medium text-[#2A1F1A] dark:text-[#F5ECE4] hover:bg-[#F3EAE0] dark:hover:bg-[#342822] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Impor JSON
              </button>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportFile}
              className="hidden"
            />
            {importError && <p className="text-xs text-[#A63A24]">{importError}</p>}

            <div className="pt-1">
              <button
                type="button"
                onClick={() => {
                  onLoadSampleWorld();
                  onClose();
                }}
                className="text-xs text-[#8C7B6E] dark:text-[#B8A99B] hover:text-[#8B3D27] hover:underline cursor-pointer"
              >
                Ingin melihat contoh? Muat proyek contoh (opsional)
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
