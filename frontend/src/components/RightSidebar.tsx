import React, { useState } from 'react';
import {
  AlignCenter,
  Download,
  FlipHorizontal,
  FlipVertical,
  ImageDown,
  Maximize2,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Wand2,
  Layers,
  ChevronUp,
  ChevronDown,
  Lock,
  Unlock,
} from 'lucide-react';
import type { Product, DesignZone } from '../types';
import { getSideImageUrl, resolveImageUrl } from '../utils/productImages';

interface Props {
  product: Product;
  zones: DesignZone[];
  currentSide: string;
  onSideChange: (side: string) => void;
  selectedObject: any;
  opacity: number;
  onOpacityChange: (v: number) => void;
  removeBgEnabled: boolean;
  isRemovingBg?: boolean;
  onToggleRemoveBg: () => void;
  onFlipHorizontal: () => void;
  onFlipVertical: () => void;
  onCenterSelected: () => void;
  onFitSelected: () => void;
  onDeleteObject: () => void;
  onDownload3D: () => void;
  onDownload2D: () => void;
  onClearSide: () => void;
  onResetAll: () => void;
  layers: { id: string; name: string; type: string; isSelected: boolean }[];
  onSelectLayer: (id: string) => void;
  onDeleteLayer: (id: string) => void;
  onMoveLayer: (id: string, dir: 'up' | 'down') => void;
  getPhysicalStats?: (actualZoneW: number, actualZoneH: number) => { width: number; height: number; left: number; top: number } | null;
  setPhysicalSize?: (w: number, h: number, lockProportions: boolean, actualZoneW: number, actualZoneH: number) => void;
  setPhysicalPlacement?: (left: number, top: number, actualZoneW: number, actualZoneH: number) => void;
  viewMode?: '2d' | '3d';
  imprintMethod: string;
  selectedZoneId: string | null;
  onZoneSelect: (zoneId: string) => void;
}

function readNumber(value: unknown, fallback: number) {
  const next = Number(value);
  return Number.isFinite(next) ? Math.round(next) : fallback;
}

export default function RightSidebar({
  product,
  zones,
  currentSide,
  onSideChange,
  selectedObject,
  opacity,
  onOpacityChange,
  removeBgEnabled,
  isRemovingBg = false,
  onToggleRemoveBg,
  onFlipHorizontal,
  onFlipVertical,
  onCenterSelected,
  onFitSelected,
  onDeleteObject,
  onDownload3D,
  onDownload2D,
  onClearSide,
  onResetAll,
  layers = [],
  onSelectLayer,
  onDeleteLayer,
  onMoveLayer,
  getPhysicalStats,
  setPhysicalSize,
  setPhysicalPlacement,
  viewMode = '2d',
  imprintMethod,
  selectedZoneId,
  onZoneSelect,
}: Props) {
  const [proportionsLocked, setProportionsLocked] = useState(true);
  const [, forceRender] = useState(0);

  // Derive zone actual sizes
  let actualZoneW = 12.0;
  let actualZoneH = 12.0;

  let currentZoneConfig: DesignZone | undefined;
  if (selectedZoneId) {
    currentZoneConfig = zones.find(z => String(z.id) === String(selectedZoneId));
  } else {
    currentZoneConfig = zones.find(z => {
      const key = (z.name && z.name.trim()) ? z.name.trim() : z.side;
      return key === currentSide;
    });
  }

  if (currentZoneConfig) {
    actualZoneW = currentZoneConfig.actual_width ?? 12.0;
    actualZoneH = currentZoneConfig.actual_height ?? 12.0;
  }

  const stats = selectedObject && getPhysicalStats ? getPhysicalStats(actualZoneW, actualZoneH) : null;
  const statW = stats ? Number(stats.width.toFixed(2)) : (selectedObject ? actualZoneW : 0);
  const statH = stats ? Number(stats.height.toFixed(2)) : (selectedObject ? actualZoneH : 0);
  const statLeft = stats ? Number(stats.left.toFixed(2)) : 0;
  const statTop = stats ? Number(stats.top.toFixed(2)) : 0;

  const handleWChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let v = parseFloat(e.target.value) || 0.01;
    if (v > actualZoneW) v = actualZoneW;
    let newH = statH;
    if (proportionsLocked && statW > 0) {
      newH = (v / statW) * statH;
      if (newH > actualZoneH) { newH = actualZoneH; v = (newH / statH) * statW; }
    }
    setPhysicalSize?.(v, newH, proportionsLocked, actualZoneW, actualZoneH);
    forceRender(x => x + 1);
  };

  const handleHChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let v = parseFloat(e.target.value) || 0.01;
    if (v > actualZoneH) v = actualZoneH;
    let newW = statW;
    if (proportionsLocked && statH > 0) {
      newW = (v / statH) * statW;
      if (newW > actualZoneW) { newW = actualZoneW; v = (newW / statW) * statH; }
    }
    setPhysicalSize?.(newW, v, proportionsLocked, actualZoneW, actualZoneH);
    forceRender(x => x + 1);
  };

  const handleLeftChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPhysicalPlacement?.(parseFloat(e.target.value) || 0, statTop, actualZoneW, actualZoneH);
    forceRender(x => x + 1);
  };

  const handleTopChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPhysicalPlacement?.(statLeft, parseFloat(e.target.value) || 0, actualZoneW, actualZoneH);
    forceRender(x => x + 1);
  };

  // Build view tabs
  const filteredZones = zones.filter(z => viewMode === '3d' ? z.source === '3d' : z.source !== '3d');
  const tabs: { key: string; label: string; physicalSide: string }[] = [];
  const seen = new Set<string>();
  filteredZones.forEach(z => {
    const label = (z.name && z.name.trim()) ? z.name.trim() : z.side.charAt(0).toUpperCase() + z.side.slice(1);
    const key = (z.name && z.name.trim()) ? z.name.trim() : z.side;
    if (!seen.has(key)) { seen.add(key); tabs.push({ key, label, physicalSide: z.side }); }
  });
  if (tabs.length === 0) tabs.push({ key: 'front', label: 'Front', physicalSide: 'front' });

  // Multi-zone picker on same side
  let relevantZones = zones.filter(z => {
    const zoneName = z.name && z.name.trim() ? z.name.trim() : z.side;
    return z.side === currentSide || zoneName === currentSide;
  });
  const true2DZones = relevantZones.filter(z => z.source !== '3d');

  return (
    <aside className="sb2-right-sidebar">

      {/* ── VIEWS section ── */}
      <div className="sb2-rs-section">
        <div className="sb2-rs-label">VIEWS</div>
        <div className="sb2-view-grid">
          {tabs.map(({ key, label, physicalSide }) => {
            const imageUrl = resolveImageUrl(getSideImageUrl(product, physicalSide), `${product.name} ${physicalSide}`);
            return (
              <button
                key={key}
                type="button"
                className={`sb2-view-tile ${currentSide === key ? 'active' : ''}`}
                onClick={() => onSideChange(key)}
              >
                <span className="sb2-view-thumb">
                  <img src={imageUrl} alt={`${label} view`} />
                </span>
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Zone Picker (multi-zone) ── */}
      {true2DZones.length > 1 && (
        <div className="sb2-rs-section">
          <div className="sb2-rs-label">IMPRINT AREA</div>
          <div className="sb2-zone-pills">
            {true2DZones.map((z, idx) => (
              <button
                key={z.id}
                type="button"
                className={`sb2-zone-pill ${(selectedZoneId || String(true2DZones[0].id)) === String(z.id) ? 'active' : ''}`}
                onClick={() => onZoneSelect(String(z.id))}
              >
                {z.name ? z.name : `Zone ${idx + 1}`}
                <small>{z.actual_width}″×{z.actual_height}″</small>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── Sizing & Placement ── */}
      {selectedObject && (
        <div className="sb2-rs-section">
          <div className="sb2-rs-label">
            SIZE &amp; PLACEMENT
            <span className={`sb2-mode-badge ${viewMode === '3d' ? 'mode-3d' : 'mode-2d'}`}>
              {viewMode === '3d' ? '3D' : '2D'}
            </span>
          </div>

          <div className="sb2-size-row">
            <div className="sb2-size-field">
              <label>H″</label>
              <input type="number" step="0.01" min="0.01" max={actualZoneH} value={statH} onChange={handleHChange} />
            </div>
            <div className="sb2-size-field">
              <label>W″</label>
              <input type="number" step="0.01" min="0.01" max={actualZoneW} value={statW} onChange={handleWChange} />
            </div>
            <button
              type="button"
              className={`sb2-lock-btn ${proportionsLocked ? 'locked' : ''}`}
              onClick={() => setProportionsLocked(!proportionsLocked)}
              title={proportionsLocked ? 'Unlock proportions' : 'Lock proportions'}
            >
              {proportionsLocked ? <Lock size={13} /> : <Unlock size={13} />}
            </button>
          </div>
          <div className="sb2-zone-max-hint">Max {actualZoneW}″ × {actualZoneH}″</div>
          {imprintMethod.toLowerCase().includes('embroidery') && stats && (
            <div style={{
              marginTop: 12,
              padding: '10px 12px',
              border: '1px solid #e2e8f0',
              borderRadius: 8,
              background: '#f8fafc',
            }}>
              <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', color: '#64748b' }}>
                ESTIMATED STITCH COUNT
              </div>
              <strong style={{ display: 'block', marginTop: 4, fontSize: 15, color: '#1e293b' }}>
                {Math.round(statW * statH * 1200).toLocaleString()}–{Math.round(statW * statH * 2200).toLocaleString()} stitches
              </strong>
              <small style={{ display: 'block', marginTop: 4, color: '#64748b', lineHeight: 1.4 }}>
                Approximate range from the placed area; final count depends on embroidery digitizing.
              </small>
            </div>
          )}

          <div className="sb2-placement-field">
            <div className="sb2-placement-label">
              <span>Left / Right — {statLeft}″</span>
              <button
                type="button"
                className="sb2-reset-btn"
                onClick={() => { setPhysicalPlacement?.(0, statTop, actualZoneW, actualZoneH); forceRender(x => x + 1); }}
                disabled={actualZoneW - statW <= 0.1}
              >Reset</button>
            </div>
            <input
              type="range"
              min={-Math.max(0, (actualZoneW - statW) / 2)}
              max={Math.max(0, (actualZoneW - statW) / 2)}
              step="0.1"
              value={statLeft}
              onChange={handleLeftChange}
              disabled={actualZoneW - statW <= 0.1}
              style={{ opacity: actualZoneW - statW <= 0.1 ? 0.4 : 1 }}
            />
          </div>

          <div className="sb2-placement-field">
            <div className="sb2-placement-label">
              <span>Up / Down — {statTop}″</span>
              <button
                type="button"
                className="sb2-reset-btn"
                onClick={() => { setPhysicalPlacement?.(statLeft, 0, actualZoneW, actualZoneH); forceRender(x => x + 1); }}
                disabled={actualZoneH - statH <= 0.1}
              >Reset</button>
            </div>
            <input
              type="range"
              min={-Math.max(0, (actualZoneH - statH) / 2)}
              max={Math.max(0, (actualZoneH - statH) / 2)}
              step="0.1"
              value={statTop}
              onChange={handleTopChange}
              disabled={actualZoneH - statH <= 0.1}
              style={{ opacity: actualZoneH - statH <= 0.1 ? 0.4 : 1 }}
            />
          </div>
        </div>
      )}

      {/* ── Layers ── */}
      <div className="sb2-rs-section">
        <div className="sb2-rs-label">LAYERS ({layers.length})</div>
        <div className="sb2-layers-list">
          {layers.length === 0 ? (
            <div className="sb2-layers-empty">
              <Layers size={20} style={{ opacity: 0.3 }} />
              <span>No objects on this view</span>
            </div>
          ) : (
            layers.map((layer, idx) => (
              <div key={layer.id} className={`sb2-layer-item ${layer.isSelected ? 'active' : ''}`}>
                <div className="sb2-layer-info" onClick={() => onSelectLayer(layer.id)}>
                  <Layers size={13} style={{ color: layer.isSelected ? '#6366f1' : '#94a3b8', flexShrink: 0 }} />
                  <span>{layer.name}</span>
                </div>
                <div className="sb2-layer-btns">
                  <button type="button" onClick={() => onMoveLayer(layer.id, 'up')} disabled={idx === 0} title="Move Up">
                    <ChevronUp size={12} />
                  </button>
                  <button type="button" onClick={() => onMoveLayer(layer.id, 'down')} disabled={idx === layers.length - 1} title="Move Down">
                    <ChevronDown size={12} />
                  </button>
                  <button type="button" className="danger" onClick={() => onDeleteLayer(layer.id)} title="Delete">
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* ── Quick Actions ── */}
      <div className="sb2-rs-section">
        <div className="sb2-rs-label">QUICK ACTIONS</div>
        <div className="sb2-action-grid">
          <button type="button" className="sb2-action-btn" onClick={onFlipHorizontal}>
            <FlipHorizontal size={15} /><span>Flip H</span>
          </button>
          <button type="button" className="sb2-action-btn" onClick={onFlipVertical}>
            <FlipVertical size={15} /><span>Flip V</span>
          </button>
          <button type="button" className="sb2-action-btn" onClick={onCenterSelected}>
            <AlignCenter size={15} /><span>Center</span>
          </button>
          <button type="button" className="sb2-action-btn" onClick={onFitSelected}>
            <Maximize2 size={15} /><span>Fit Area</span>
          </button>
          <button
            type="button"
            className={`sb2-action-btn ${removeBgEnabled && !selectedObject ? 'active' : ''}`}
            onClick={onToggleRemoveBg}
            disabled={isRemovingBg}
            title={selectedObject?.type === 'image'
              ? 'Remove background from the selected image'
              : selectedObject
                ? 'Select an image layer to remove its background'
                : 'Toggle automatic removal for the next uploaded logo'}
          >
            <Wand2 size={15} /><span>{isRemovingBg ? 'Processing…' : 'Remove BG'}</span>
          </button>
          <button type="button" className="sb2-action-btn danger" onClick={onDeleteObject}>
            <Trash2 size={15} /><span>Delete</span>
          </button>
        </div>
      </div>

      {/* ── Output ── */}
      <div className="sb2-rs-section sb2-output-section">
        <div className="sb2-rs-label">EXPORT</div>
        <div className="sb2-output-stack">
          <button type="button" className="sb2-export-btn primary" onClick={onDownload3D}>
            <ImageDown size={15} /> Export 3D
          </button>
          <button type="button" className="sb2-export-btn" onClick={onDownload2D}>
            <Download size={15} /> Export 2D
          </button>
          <div className="sb2-row-2">
            <button type="button" className="sb2-outline-btn2" onClick={onClearSide}>Clear Side</button>
            <button type="button" className="sb2-outline-btn2" onClick={onResetAll}>
              <RotateCcw size={12} /> Reset
            </button>
          </div>
        </div>
        {selectedObject && (
          <div className="sb2-hint-row">
            <SlidersHorizontal size={12} />
            <span>Layer properties synced from canvas</span>
          </div>
        )}
      </div>
    </aside>
  );
}
