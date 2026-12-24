import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  CheckCircle2,
  Clock,
  Film,
  History,
  Layers,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';

export interface SavedDesignSummary {
  id: number;
  product_id: number;
  name: string;
  is_autosave: boolean;
  color_name: string;
  imprint_method: string;
  imprint_color: string;
  pms_number: string;
  active_side: string;
  thumbnail: string | null;
  layer_count: number;
  sides: string[];
  created_at: string;
  updated_at: string;
  design_data?: {
    sideObjects?: Record<string, any[]>;
    imprintLocations?: Record<string, string>;
    imprintLocationCount?: number;
  };
}

export interface HistoryVideoJob {
  id: number;
  product_id: number;
  product_name: string;
  color_name: string;
  status: 'generating' | 'completed' | 'failed';
  video_url: string | null;
  error: string | null;
  created_at: string;
}

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

interface Props {
  open: boolean;
  onClose: () => void;
  productName: string;
  saveStatus: SaveStatus;
  lastSavedAt: string | null;
  autosave: SavedDesignSummary | null;
  snapshots: SavedDesignSummary[];
  videos: HistoryVideoJob[];
  loading: boolean;
  restoringId: number | null;
  savingSnapshot: boolean;
  getColorHex: (colorName: string) => string;
  getColorThumbnail: (colorName: string) => string;
  onSaveSnapshot: (name: string) => Promise<boolean>;
  onRestoreDesign: (design: SavedDesignSummary) => void;
  onDeleteDesign: (designId: number) => void;
  onWatchVideo: (job: HistoryVideoJob) => void;
  onRetryVideo: (colorName: string) => void;
  onOpenVideoStudio: () => void;
}

function formatRelativeTime(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffSec = Math.max(0, Math.round((Date.now() - date.getTime()) / 1000));
  if (diffSec < 15) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.round(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export default function DesignHistoryDrawer({
  open,
  onClose,
  productName,
  saveStatus,
  lastSavedAt,
  autosave,
  snapshots,
  videos,
  loading,
  restoringId,
  savingSnapshot,
  getColorHex,
  getColorThumbnail,
  onSaveSnapshot,
  onRestoreDesign,
  onDeleteDesign,
  onWatchVideo,
  onRetryVideo,
  onOpenVideoStudio,
}: Props) {
  const [tab, setTab] = useState<'designs' | 'videos'>('designs');
  const [snapshotName, setSnapshotName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const totalDesigns = (autosave ? 1 : 0) + snapshots.length;

  const handleSaveSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const ok = await onSaveSnapshot(snapshotName.trim());
    if (ok) setSnapshotName('');
  };

  const renderDesignCard = (design: SavedDesignSummary, isDraft = false) => {
    const colorName = design.color_name || 'Default';
    const colorHex = getColorHex(colorName);
    const thumb = design.thumbnail || getColorThumbnail(colorName);
    const isRestoring = restoringId === design.id;
    const isConfirmingDelete = confirmDeleteId === design.id;
    const sideSummary = design.sides.length > 0
      ? `${design.sides.length} side${design.sides.length === 1 ? '' : 's'} · ${design.layer_count} layer${design.layer_count === 1 ? '' : 's'}`
      : 'No placed layers';

    return (
      <article
        key={design.id}
        className={`dh-card ${isDraft ? 'is-draft' : ''}`}
      >
        <div className="dh-card-thumb">
          {thumb ? (
            <img src={thumb} alt={design.name} />
          ) : (
            <Layers size={20} />
          )}
          <span
            className="dh-card-swatch"
            style={{ backgroundColor: colorHex }}
            title={colorName}
          />
        </div>

        <div className="dh-card-body">
          <div className="dh-card-title-row">
            <strong title={design.name}>{design.name}</strong>
            {isDraft && <span className="dh-pill-latest">Latest</span>}
          </div>

          <div className="dh-card-meta">
            <span>{colorName}</span>
            {design.imprint_method && (
              <>
                <i aria-hidden="true">·</i>
                <span>{design.imprint_method}</span>
              </>
            )}
          </div>

          <div className="dh-card-sub">
            <span>{sideSummary}</span>
            <span className="dh-card-time">
              <Clock size={11} />
              {formatRelativeTime(design.updated_at)}
            </span>
          </div>

          <div className="dh-card-actions">
            <button
              type="button"
              className="dh-btn-restore"
              onClick={() => onRestoreDesign(design)}
              disabled={restoringId !== null}
            >
              {isRestoring
                ? <><Loader2 size={13} className="studio-video-spinner" /> Restoring...</>
                : <><RotateCcw size={13} /> Restore</>}
            </button>

            {isConfirmingDelete ? (
              <div className="dh-delete-confirm">
                <button
                  type="button"
                  className="dh-btn-danger"
                  onClick={() => {
                    onDeleteDesign(design.id);
                    setConfirmDeleteId(null);
                  }}
                >
                  Delete
                </button>
                <button
                  type="button"
                  className="dh-btn-ghost"
                  onClick={() => setConfirmDeleteId(null)}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="dh-btn-icon-danger"
                onClick={() => setConfirmDeleteId(design.id)}
                title={isDraft ? 'Clear saved draft' : 'Delete snapshot'}
                aria-label={isDraft ? 'Clear saved draft' : 'Delete snapshot'}
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="dh-backdrop" role="presentation" onMouseDown={event => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <aside className="dh-drawer" role="dialog" aria-modal="true" aria-labelledby="dh-title">
        <header className="dh-header">
          <div className="dh-header-left">
            <span className="dh-header-icon" aria-hidden="true">
              <History size={18} />
            </span>
            <div>
              <h2 id="dh-title">Design History</h2>
              <p>{productName}</p>
            </div>
          </div>
          <button type="button" className="dh-close" onClick={onClose} aria-label="Close history">
            <X size={18} />
          </button>
        </header>

        <div className={`dh-sync-bar is-${saveStatus}`}>
          {saveStatus === 'saving' && (
            <>
              <Loader2 size={13} className="studio-video-spinner" />
              <span>Saving your latest changes...</span>
            </>
          )}
          {saveStatus === 'saved' && (
            <>
              <CheckCircle2 size={13} />
              <span>Auto-saved{lastSavedAt ? ` · ${formatRelativeTime(lastSavedAt)}` : ''}</span>
            </>
          )}
          {saveStatus === 'error' && (
            <>
              <AlertCircle size={13} />
              <span>Could not auto-save. Try saving a snapshot below.</span>
            </>
          )}
          {saveStatus === 'idle' && (
            <>
              <Clock size={13} />
              <span>Changes are saved automatically to your account</span>
            </>
          )}
        </div>

        <div className="dh-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'designs'}
            className={tab === 'designs' ? 'active' : ''}
            onClick={() => setTab('designs')}
          >
            <Bookmark size={14} />
            Saved Designs
            <span>{totalDesigns}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'videos'}
            className={tab === 'videos' ? 'active' : ''}
            onClick={() => setTab('videos')}
          >
            <Film size={14} />
            Videos
            <span>{videos.length}</span>
          </button>
        </div>

        <div className="dh-content">
          {tab === 'designs' && (
            <>
              <form className="dh-save-form" onSubmit={handleSaveSubmit}>
                <input
                  type="text"
                  maxLength={120}
                  value={snapshotName}
                  onChange={event => setSnapshotName(event.target.value)}
                  placeholder="Name this version (optional)"
                  aria-label="Snapshot name"
                />
                <button type="submit" disabled={savingSnapshot}>
                  {savingSnapshot
                    ? <Loader2 size={14} className="studio-video-spinner" />
                    : <Bookmark size={14} />}
                  Save
                </button>
              </form>

              {loading ? (
                <div className="dh-empty">
                  <Loader2 size={24} className="studio-video-spinner" />
                  <strong>Loading your saved designs...</strong>
                </div>
              ) : !autosave && snapshots.length === 0 ? (
                <div className="dh-empty">
                  <Layers size={26} />
                  <strong>No saved designs yet</strong>
                  <span>Place a logo or text on this product and your work will automatically save here for your next visit.</span>
                </div>
              ) : (
                <div className="dh-list">
                  {autosave && (
                    <section className="dh-section">
                      <span className="dh-section-label">Auto-saved draft</span>
                      {renderDesignCard(autosave, true)}
                    </section>
                  )}
                  {snapshots.length > 0 && (
                    <section className="dh-section">
                      <span className="dh-section-label">Saved versions ({snapshots.length})</span>
                      {snapshots.map(snapshot => renderDesignCard(snapshot, false))}
                    </section>
                  )}
                </div>
              )}
            </>
          )}

          {tab === 'videos' && (
            <>
              {videos.length === 0 ? (
                <div className="dh-empty">
                  <Film size={26} />
                  <strong>No videos generated yet</strong>
                  <span>Create a personalized video for any color of this product and it will appear here.</span>
                  <button type="button" className="dh-btn-restore" onClick={onOpenVideoStudio}>
                    <Film size={14} />
                    Open Video Studio
                  </button>
                </div>
              ) : (
                <div className="dh-list">
                  {videos.map(job => {
                    const colorName = job.color_name || 'Default';
                    const hex = getColorHex(colorName);
                    const thumb = getColorThumbnail(colorName);
                    return (
                      <article key={job.id} className="dh-card">
                        <div className="dh-card-thumb">
                          {thumb ? (
                            <img src={thumb} alt={colorName} />
                          ) : (
                            <Film size={20} />
                          )}
                          <span
                            className="dh-card-swatch"
                            style={{ backgroundColor: hex }}
                            title={colorName}
                          />
                        </div>

                        <div className="dh-card-body">
                          <div className="dh-card-title-row">
                            <strong>{colorName}</strong>
                            <span className={`dh-video-status is-${job.status}`}>
                              {job.status === 'completed' && <CheckCircle2 size={11} />}
                              {job.status === 'generating' && <Loader2 size={11} className="studio-video-spinner" />}
                              {job.status === 'failed' && <AlertCircle size={11} />}
                              {job.status === 'completed' ? 'Ready' : job.status === 'generating' ? 'Generating' : 'Failed'}
                            </span>
                          </div>

                          <div className="dh-card-sub">
                            <span>{job.product_name}</span>
                            <span className="dh-card-time">
                              <Clock size={11} />
                              {formatRelativeTime(job.created_at)}
                            </span>
                          </div>

                          <div className="dh-card-actions">
                            {job.status === 'failed' ? (
                              <button
                                type="button"
                                className="dh-btn-restore is-retry"
                                onClick={() => onRetryVideo(colorName)}
                              >
                                <RefreshCw size={13} /> Retry video
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="dh-btn-restore"
                                onClick={() => onWatchVideo(job)}
                              >
                                <Play size={13} />
                                {job.status === 'completed' ? 'Watch video' : 'View progress'}
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
