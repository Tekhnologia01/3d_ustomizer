import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown, Eye, EyeOff, FileDown, History, Image as ImageIcon, Layers,
  LayoutGrid, Loader2, LogOut, Mail, Redo2, Undo2,
} from 'lucide-react';
import type { SaveStatus } from './DesignHistoryDrawer';
import './StudioNavbar.css';

type ViewMode = '2d' | '3d' | 'video';

interface Props {
  brandName: string;
  productName: string;
  productId: number;
  presentationProducts?: { id: number; name: string }[];
  onPresentationProductChange?: (id: number) => void;
  onBack: () => void;

  viewMode: ViewMode;
  onViewChange: (mode: ViewMode) => void;
  canUse3DView: boolean;
  canUseVideoView: boolean;

  isEmbed: boolean;
  signedIn: boolean;
  userLabel?: string;
  userEmail?: string;
  onSignIn: () => void;
  onSignOut: () => void;

  showImprintArea: boolean;
  onToggleZones: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;

  historyOpen: boolean;
  historyCount: number;
  saveStatus: SaveStatus;
  onOpenHistory: () => void;

  ready: boolean;
  generatingPdf: boolean;
  onDownloadPdf: () => void;
  onDownloadImage: (which: '2d' | '3d' | 'both') => void;
  onEmail: () => void;
}

export default function StudioNavbar(props: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const choose = (action: () => void) => {
    setMenuOpen(false);
    action();
  };

  const views: { id: ViewMode; label: string; enabled: boolean }[] = [
    { id: '2d', label: '2D', enabled: true },
    { id: '3d', label: '3D', enabled: props.canUse3DView },
    { id: 'video', label: 'Video', enabled: props.canUseVideoView },
  ];

  const zonesLabel = props.showImprintArea ? 'Hide imprint zones' : 'Show imprint zones';

  return (
    <header className="snav">
      <div className="snav-left">
        <button type="button" className="snav-brand" onClick={props.onBack} title={props.brandName}>
          <span className="snav-logo"><Layers size={18} /></span>
          <strong>{props.brandName}</strong>
        </button>
        <span className="snav-divider" />
        {props.presentationProducts && props.onPresentationProductChange ? (
          <select
            className="snav-product-select"
            aria-label="Select a demo product"
            value={props.productId}
            onChange={e => props.onPresentationProductChange?.(Number(e.target.value))}
          >
            {props.presentationProducts.map(p => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        ) : (
          <span className="snav-product" title={props.productName}>{props.productName}</span>
        )}
      </div>

      <nav className="snav-views" aria-label="Preview mode">
        {views.filter(v => v.enabled).map(v => (
          <button
            key={v.id}
            type="button"
            className={props.viewMode === v.id ? 'is-active' : ''}
            aria-pressed={props.viewMode === v.id}
            onClick={() => props.onViewChange(v.id)}
          >
            {v.label}
          </button>
        ))}
      </nav>

      <div className="snav-right">
        <div className="snav-group">
          {props.viewMode === '2d' && (
            <button
              type="button"
              className={`snav-icon ${props.showImprintArea ? 'is-on' : ''}`}
              onClick={props.onToggleZones}
              aria-pressed={props.showImprintArea}
              aria-label={zonesLabel}
              title={zonesLabel}
            >
              {props.showImprintArea ? <Eye size={17} /> : <EyeOff size={17} />}
            </button>
          )}
          <button type="button" className="snav-icon" onClick={props.onUndo} disabled={!props.canUndo} aria-label="Undo" title="Undo (Ctrl+Z)">
            <Undo2 size={17} />
          </button>
          <button type="button" className="snav-icon" onClick={props.onRedo} disabled={!props.canRedo} aria-label="Redo" title="Redo (Ctrl+Y)">
            <Redo2 size={17} />
          </button>
        </div>

        {/* {props.isEmbed && props.signedIn && (
          <button
            type="button"
            className={`snav-icon snav-history ${props.historyOpen ? 'is-on' : ''}`}
            onClick={props.onOpenHistory}
            aria-label="Saved designs and videos"
            title="Saved designs and videos"
          >
            <History size={17} />
            {props.historyCount > 0 && <em>{props.historyCount}</em>}
            <i className={`is-${props.saveStatus}`} aria-hidden="true" />
          </button>
        )} */}

        {!props.isEmbed && (
          <button type="button" className="snav-icon" onClick={props.onBack} aria-label="Admin" title="Admin">
            <LayoutGrid size={17} />
          </button>
        )}

        {props.isEmbed && (props.signedIn ? (
          <button type="button" className="snav-icon" onClick={props.onSignOut} aria-label="Sign out" title={`Sign out (${props.userEmail})`}>
            <LogOut size={17} />
          </button>
        ) : (
          <button type="button" className="snav-btn" onClick={props.onSignIn}>Sign in</button>
        ))}

        <div className="snav-split" ref={menuRef}>
          <button
            type="button"
            className="snav-primary"
            onClick={props.onDownloadPdf}
            disabled={!props.ready || props.generatingPdf}
            title="Generate and download PDF"
          >
            {props.generatingPdf ? <Loader2 size={16} className="snav-spin" /> : <FileDown size={16} />}
            <span>{props.generatingPdf ? 'Generating…' : 'Download PDF'}</span>
          </button>
          <button
            type="button"
            className="snav-primary snav-caret"
            onClick={() => setMenuOpen(open => !open)}
            disabled={!props.ready}
            aria-label="More download and share options"
            aria-expanded={menuOpen}
          >
            <ChevronDown size={16} />
          </button>
          {menuOpen && (
            <div className="snav-menu">
              <button type="button" onClick={() => choose(() => props.onDownloadImage('2d'))}><ImageIcon size={15} />2D design (PNG)</button>
              {props.canUse3DView && (
                <>
                  <button type="button" onClick={() => choose(() => props.onDownloadImage('3d'))}><ImageIcon size={15} />3D preview (PNG)</button>
                  <button type="button" onClick={() => choose(() => props.onDownloadImage('both'))}><ImageIcon size={15} />Both images</button>
                </>
              )}
              <button type="button" onClick={() => choose(props.onEmail)}><Mail size={15} />Email design</button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}