import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import type { Product, SetupZone } from '../types';
import { getSideImageUrl, resolveImageUrl, preloadProductImages } from '../utils/productImages';
import SetupThreePreview from './SetupThreePreview';
import { Loader2, Redo2, Undo2 } from 'lucide-react';
import { apiFetch, resolveMediaUrl } from '../utils/apiConfig';
import { prefetchGLB } from '../utils/modelLoader';
import InteractiveZone2D from './InteractiveZone2D';

interface Props {
  products: Product[];
  showToast: (msg: string) => void;
  onBack: () => void;
}

// ── Types ────────────────────────────────────────────────────────────────────

type SaveState = 'idle' | 'saving' | 'saved' | 'error';
type SetupViewMode = 'both' | '2d' | '3d';
type ZoneMode = 'logo' | 'text' | 'combined';
type ZoneFilter = 'all' | '2d' | '3d';

const SIDES = ['front', 'back', 'left', 'right', 'top'] as const;
const MODE_OPTIONS: { value: ZoneMode; label: string }[] = [
  { value: 'combined', label: 'Combined' },
];

const GLOBAL_KEY = '__global__';
const RESULT_CAP = 40;
const HISTORY_LIMIT = 100;

// ── Component ────────────────────────────────────────────────────────────────

const CornerBrackets = () => {
  const size = '20%';
  const thick = '2px';
  const innerC = '#0D6E63';
  const outerShadow = '0 0 0 2px #ffffff';
  return (
    <>
      <div style={{ position: 'absolute', top: 0, left: 0, width: size, maxWidth: 32, minWidth: 12, height: thick, background: innerC, boxShadow: outerShadow }} />
      <div style={{ position: 'absolute', top: 0, left: 0, height: size, maxHeight: 32, minHeight: 12, width: thick, background: innerC, boxShadow: outerShadow }} />

      <div style={{ position: 'absolute', top: 0, right: 0, width: size, maxWidth: 32, minWidth: 12, height: thick, background: innerC, boxShadow: outerShadow }} />
      <div style={{ position: 'absolute', top: 0, right: 0, height: size, maxHeight: 32, minHeight: 12, width: thick, background: innerC, boxShadow: outerShadow }} />

      <div style={{ position: 'absolute', bottom: 0, right: 0, width: size, maxWidth: 32, minWidth: 12, height: thick, background: innerC, boxShadow: outerShadow }} />
      <div style={{ position: 'absolute', bottom: 0, right: 0, height: size, maxHeight: 32, minHeight: 12, width: thick, background: innerC, boxShadow: outerShadow }} />

      <div style={{ position: 'absolute', bottom: 0, left: 0, width: size, maxWidth: 32, minWidth: 12, height: thick, background: innerC, boxShadow: outerShadow }} />
      <div style={{ position: 'absolute', bottom: 0, left: 0, height: size, maxHeight: 32, minHeight: 12, width: thick, background: innerC, boxShadow: outerShadow }} />
    </>
  );
};

export default function SetupPage({ products, showToast, onBack }: Props) {
  const [selectedId, setSelectedId] = useState<number | ''>('');
  const [currentSide, setCurrentSide] = useState<string>('front');
  const [mode, setMode] = useState<ZoneMode>('combined');
  const [zones, setZones] = useState<SetupZone[]>([]);
  const zonesRef = useRef<SetupZone[]>([]);
  const undoStackRef = useRef<SetupZone[][]>([]);
  const redoStackRef = useRef<SetupZone[][]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [hasPersistedZones, setHasPersistedZones] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [imagesReady, setImagesReady] = useState(false);
  const [isProductLoading, setIsProductLoading] = useState(false);
  const [is3DReady, setIs3DReady] = useState(false);
  const [dominantColor, setDominantColor] = useState<string | null>(null);
  const [preloadedImages, setPreloadedImages] = useState<Record<string, HTMLImageElement>>({});
  const [zoneFilter, setZoneFilter] = useState<ZoneFilter>('all');
  const [activeZoneIndex, setActiveZoneIndex] = useState<number | null>(null);
  // Track whether the user is actively dragging a 2D zone handle.
  // While true, SetupThreePreview will skip expensive DecalGeometry rebuilds.
  const isDragging2DRef = useRef(false);

  const replaceZones = (nextZones: SetupZone[]) => {
    zonesRef.current = nextZones;
    setZones(nextZones);
  };

  const resetZoneHistory = (nextZones: SetupZone[]) => {
    undoStackRef.current = [];
    redoStackRef.current = [];
    setCanUndo(false);
    setCanRedo(false);
    replaceZones(nextZones);
  };

  const commitZones = (update: (current: SetupZone[]) => SetupZone[]) => {
    const current = zonesRef.current;
    const next = update(current);
    if (next === current) return;

    undoStackRef.current.push(current.map((zone) => ({ ...zone })));
    if (undoStackRef.current.length > HISTORY_LIMIT) undoStackRef.current.shift();
    redoStackRef.current = [];
    setCanUndo(true);
    setCanRedo(false);
    setSaveState('idle');
    replaceZones(next);
  };

  const undoZoneChange = () => {
    const previous = undoStackRef.current.pop();
    if (!previous) return;

    redoStackRef.current.push(zonesRef.current.map((zone) => ({ ...zone })));
    setCanUndo(undoStackRef.current.length > 0);
    setCanRedo(true);
    replaceZones(previous);
    setSaveState('idle');
  };

  const redoZoneChange = () => {
    const next = redoStackRef.current.pop();
    if (!next) return;

    undoStackRef.current.push(zonesRef.current.map((zone) => ({ ...zone })));
    setCanUndo(true);
    setCanRedo(redoStackRef.current.length > 0);
    replaceZones(next);
    setSaveState('idle');
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.isContentEditable || target?.matches('input, textarea, select')) return;

      const key = event.key.toLowerCase();
      if (key === 'z' && event.shiftKey) {
        if (!canRedo) return;
        event.preventDefault();
        redoZoneChange();
      } else if (key === 'y') {
        if (!canRedo) return;
        event.preventDefault();
        redoZoneChange();
      } else if (key === 'z') {
        if (!canUndo) return;
        event.preventDefault();
        undoZoneChange();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [canUndo, canRedo]);

  // ── Client list + scalable product picker state ────────────────────────────
  const [clients, setClients] = useState<{ id: number; name: string; slug: string }[]>([]);
  const [pickerClientKey, setPickerClientKey] = useState<string>('');
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerDropdownOpen, setPickerDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setPickerDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    apiFetch('/api/clients/')
      .then((res) => res.ok ? res.json() : [])
      .then((data) => setClients(Array.isArray(data) ? data : []))
      .catch((err) => {
        console.error('Failed to load clients:', err);
      });
  }, []);

  const clientsBySlug = useMemo(() => new Map(clients.map((c) => [c.slug, c])), [clients]);

  // Product counts per client " cheap to compute, used to label the client
  // dropdown and to warn the user before they search a huge catalogue.
  const clientOptions = useMemo(() => {
    const counts = new Map<string, number>();
    products.forEach((p) => {
      const key = (p as any).client_slug || GLOBAL_KEY;
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    const known = clients
      .map((c) => ({ key: c.slug, label: c.name, count: counts.get(c.slug) || 0 }));
    const unknown = Array.from(counts.keys())
      .filter((k) => k !== GLOBAL_KEY && !clientsBySlug.has(k))
      .map((slug) => ({ key: slug, label: slug, count: counts.get(slug) || 0 }));
    const all = [...known, ...unknown].sort((a, b) => a.label.localeCompare(b.label));
    if (counts.has(GLOBAL_KEY)) {
      all.push({ key: GLOBAL_KEY, label: 'Unassigned / Global', count: counts.get(GLOBAL_KEY) || 0 });
    }
    return all;
  }, [products, clients, clientsBySlug]);

  // Only compute + render matching products once the search is scoped enough.
  // For superusers with many clients we require a scope; for client users who
  // only see their own products we show everything immediately.
  const pickerHasScope = Boolean(pickerClientKey) || pickerSearch.trim().length >= 2 || clients.length <= 1;

  const pickerMatches = useMemo(() => {
    if (!pickerHasScope) return [];
    let list = products;
    if (pickerClientKey === GLOBAL_KEY) list = list.filter((p) => !(p as any).client_slug);
    else if (pickerClientKey) list = list.filter((p) => (p as any).client_slug === pickerClientKey);
    if (pickerSearch.trim()) {
      const q = pickerSearch.trim().toLowerCase();
      list = list.filter((p) => p.name.toLowerCase().includes(q));
    }
    return [...list].sort((a, b) => a.name.localeCompare(b.name));
  }, [products, pickerClientKey, pickerSearch, pickerHasScope]);

  const pickerVisible = pickerMatches.slice(0, RESULT_CAP);
  const pickerTruncated = pickerMatches.length - pickerVisible.length;

  // ── 3D Selector state ──────────────────────────────────────────────────────
  const [select3DMode, setSelect3DMode] = useState(false);
  const [move3DMode, setMove3DMode] = useState(false);
  const [selectedZoneIndex, setSelectedZoneIndex] = useState<number | null>(null);
  const [zone3DWidth] = useState(30);
  const [zone3DHeight] = useState(30);

  const selectedProduct = products.find((p) => p.id === selectedId) ?? null;
  const selectedProductClientLabel = selectedProduct
    ? ((selectedProduct as any).client_slug
      ? clientsBySlug.get((selectedProduct as any).client_slug)?.name || (selectedProduct as any).client_slug
      : 'Unassigned / Global')
    : '';

  // ── Data loading ───────────────────────────────────────────────────────────

  const loadProductZones = useCallback(async (productId: number) => {
    try {
      const res = await apiFetch(`/api/zones/${productId}/`);
      const data = await res.json();
      const loadedZones = (data.zones || []).map((z: {
        side: string;
        zone_type: string;
        x_percent: number;
        y_percent: number;
        width_percent: number;
        height_percent: number;
        angle: number;
        source?: '2d' | '3d';
        name?: string;
      }) => ({
        side: (z.side || 'front') as string,
        type: z.zone_type as 'logo' | 'text' | 'combined',
        x: z.x_percent,
        y: z.y_percent,
        w: z.width_percent,
        h: z.height_percent,
        angle: z.angle || 0,
        source: z.source ?? '2d',
        actual_width: (z as any).actual_width ?? 12.0,
        actual_height: (z as any).actual_height ?? 12.0,
        name: z.name || '',
        point3d: (z as any).point3d,
        normal3d: (z as any).normal3d,
        size3d: (z as any).size3d,
        decoration_methods: (z as any).decoration_methods ?? [],
      }));
      resetZoneHistory(loadedZones);
      setHasPersistedZones(loadedZones.length > 0);
    } catch {
      resetZoneHistory([]);
      setHasPersistedZones(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedProduct) {
      setImagesReady(false);
      setIsProductLoading(false);
      setIs3DReady(false);
      setPreloadedImages({});
      setDominantColor(null);
      return;
    }
    setImagesReady(false);
    setIsProductLoading(true);
    setIs3DReady(false);
    preloadProductImages(selectedProduct).then(({ images, dominantColor: color }) => {
      setPreloadedImages(images);
      setDominantColor(color);
      // Use setTimeout(0) to guarantee React flushes the loading state
      // before marking images as ready (cached images resolve synchronously
      // so without the timeout both state updates get batched into one render
      // and the spinner is never visible).
      setTimeout(() => {
        setImagesReady(true);
        setIsProductLoading(false);
      }, 0);
    });
  }, [selectedProduct]);

  // ── Product / side selection ───────────────────────────────────────────────

  const handleProductChange = (id: number | '') => {
    setSelectedId(id);
    setCurrentSide('front');
    setSaveState('idle');
    setHasPersistedZones(false);
    setSelect3DMode(false);
    if (id) loadProductZones(id as number);
    else resetZoneHistory([]);
  };

  const selectProductFromPicker = (p: Product) => {
    handleProductChange(p.id);
    setPickerSearch('');
  };

  const changeProduct = () => {
    handleProductChange('');
    setPickerSearch('');
  };

  const handleSideChange = (side: string) => {
    setCurrentSide(side);
    // 3D rotation is handled inside SetupThreePreview via currentSide prop
  };

  // ── Zone manipulation ──────────────────────────────────────────────────────

  const deleteZone = (index: number) => {
    commitZones((prev) => prev.filter((_, i) => i !== index));
    setSaveState('idle');
  };

  const updateZoneProp = (index: number, prop: keyof SetupZone, val: number) => {
    commitZones((prev) => {
      const next = [...prev];
      const z = { ...next[index], [prop]: val };
      if (prop === 'x' || prop === 'w') z.x = Math.max(0, Math.min(100 - z.w, z.x));
      if (prop === 'y' || prop === 'h') z.y = Math.max(0, Math.min(100 - z.h, z.y));
      next[index] = z;
      return next;
    });
    setSaveState('idle');
  };

  const updateZoneAngle = (index: number, val: number) => {
    commitZones((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], angle: val };
      return next;
    });
    setSaveState('idle');
  };

  const updateZoneName = (index: number, val: string) => {
    commitZones((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], name: val };
      return next;
    });
    setSaveState('idle');
  };

  const clearAllZones = () => {
    commitZones(() => []);
    setSaveState('idle');
    showToast('All zones cleared.');
  };

  const handleZonePlacedFrom3D = useCallback(
    (
      side: string, x: number, y: number, w: number, h: number,
      point3d?: [number, number, number],
      normal3d?: [number, number, number],
      size3d?: [number, number, number]
    ) => {
      const newZ = {
        side, type: mode, x, y, w, h, angle: 0,
        source: '3d' as const,
        actual_width: 12.0, actual_height: 12.0,
        point3d, normal3d, size3d,
        id: `zone-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        name: `${side.toUpperCase()} ${mode === 'logo' ? 'Imprint Area' : mode === 'combined' ? 'Combined Area' : 'Text Zone'}`,
      };
      commitZones((prev) => {
        showToast(`${mode === 'logo' ? 'Imprint' : mode === 'text' ? 'Text' : 'Combined'} zone placed on ${side.toUpperCase()}.`);
        return [...prev, newZ];
      });
      setSaveState('idle');
    },
    [mode, showToast]
  );

  const handleZoneMovedFrom3D = useCallback(
    (
      zoneIndex: number,
      x: number, y: number,
      point3d?: [number, number, number],
      normal3d?: [number, number, number]
    ) => {
      commitZones((prev) => {
        const next = [...prev];
        // zoneIndex is the index in the filtered 3D zones array, so we need to find the corresponding zone in the full array
        const zones3D = prev.filter(z => z.source === '3d');
        const targetZone = zones3D[zoneIndex];
        if (targetZone) {
          const originalIndex = prev.indexOf(targetZone);
          if (originalIndex !== -1) {
            next[originalIndex] = {
              ...next[originalIndex],
              x, y,
              point3d, normal3d,
            };
          }
        }
        return next;
      });
      setSaveState('idle');
    },
    []
  );

  // ── Viewport & 2D drawing state ───────────────────────────────────────────
  const [setupViewMode, setSetupViewMode] = useState<SetupViewMode>('2d');
  const [isDrawing2D, setIsDrawing2D] = useState(false);
  const [drawStart, setDrawStart] = useState<{ x: number; y: number } | null>(null);
  const [drawCurrent, setDrawCurrent] = useState<{ x: number; y: number } | null>(null);
  const imgContainerRef = useRef<HTMLDivElement>(null);

  // ── 2D Image Drag-to-Draw Handler ──────────────────────────────────────────
  const handle2DMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!imgContainerRef.current) return;

    // Clear active zone selection when clicking on the background
    setActiveZoneIndex(null);

    const rect = imgContainerRef.current.getBoundingClientRect();
    const startX = ((e.clientX - rect.left) / rect.width) * 100;
    const startY = ((e.clientY - rect.top) / rect.height) * 100;
    setIsDrawing2D(true);
    setDrawStart({ x: startX, y: startY });
    setDrawCurrent({ x: startX, y: startY });
  };

  const handle2DMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDrawing2D || !imgContainerRef.current) return;
    const rect = imgContainerRef.current.getBoundingClientRect();
    const currentX = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const currentY = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    setDrawCurrent({ x: currentX, y: currentY });
  };

  const handle2DMouseUp = () => {
    if (!isDrawing2D || !drawStart || !drawCurrent) return;
    setIsDrawing2D(false);
    const x = Math.min(drawStart.x, drawCurrent.x);
    const y = Math.min(drawStart.y, drawCurrent.y);
    const w = Math.abs(drawCurrent.x - drawStart.x);
    const h = Math.abs(drawCurrent.y - drawStart.y);

    if (w > 3 && h > 3) {
      const newZ = {
        side: currentSide,
        type: mode,
        x,
        y,
        w,
        h,
        angle: 0,
        source: '2d' as const,
        actual_width: 12.0,
        actual_height: 12.0,
        name: `${currentSide.toUpperCase()} ${mode === 'logo' ? 'Imprint Area' : mode === 'combined' ? 'Combined Area' : 'Text Zone'}`
      };
      commitZones((prev) => [...prev, newZ]);
      setSaveState('idle');
      showToast(`Drawn 2D setup zone on ${currentSide.toUpperCase()}`);
    }
    setDrawStart(null);
    setDrawCurrent(null);
  };

  // ── Save ───────────────────────────────────────────────────────────────────

  const saveZones = async () => {
    if (!selectedId) {
      showToast('Select a product first');
      return;
    }
    setSaveState('saving');
    try {
      const res = await apiFetch('/api/save-zones/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: selectedId,
          zones: zones.map((z) => ({
            side: z.side,
            zone_type: z.type,
            x_percent: z.x,
            y_percent: z.y,
            width_percent: z.w,
            height_percent: z.h,
            angle: z.angle ?? 0,
            source: z.source ?? '2d',
            name: z.name || '',
            actual_width: z.actual_width ?? 12.0,
            actual_height: z.actual_height ?? 12.0,
            point3d: z.point3d,
            normal3d: z.normal3d,
            size3d: z.size3d,
            decoration_methods: z.decoration_methods ?? [],
          })),
        }),
      });
      const data = await res.json();
      if (data.success) {
        setHasPersistedZones(zones.length > 0);
        setSaveState('saved');
        showToast(`${data.count} zone(s) saved.`);
      } else {
        setSaveState('error');
        showToast(`Error: ${data.error}`);
      }
    } catch {
      setSaveState('error');
      showToast('Network error saving zones');
    }
  };

  // ── Derived values ─────────────────────────────────────────────────────────

  const sideZones = zones.filter((z) => z.side === currentSide);
  const zones2D = sideZones.filter((z) => z.source !== '3d');
  const zones3D = sideZones.filter((z) => z.source === '3d');
  const filteredZones = zoneFilter === 'all' ? sideZones : zoneFilter === '2d' ? zones2D : zones3D;

  const isSaveDisabled =
    !selectedId ||
    (zones.length === 0 && !hasPersistedZones) ||
    saveState === 'saving' ||
    saveState === 'saved';

  const saveLabel =
    saveState === 'saving' ? 'Saving...' :
      saveState === 'saved' ? 'Saved' :
        'Save zones';

  const currentImageUrl = selectedProduct ? getSideImageUrl(selectedProduct, currentSide) : '';

  // ── Render helpers ─────────────────────────────────────────────────────────

  const zoneTypeLabel = (t: string) => t === 'logo' ? 'Imprint area' : t === 'combined' ? 'Combined area' : 'Text zone';

  // ── Decoration method helpers ───────────────────────────────────────────────
  // Pre-defined list of common decoration methods — the admin picks any subset.
  const DECORATION_METHOD_OPTIONS = [
    'Silkscreen / Screen Print',
    'Pad Print',
    '4 color Process',
    'Embroidery',
    'Engraving / Laser Engrave',
    'Deboss',
    'Emboss',
    'Full Color',
    'Etched',
    'Sublimation',
    'Heat Transfer',
    'Digital Print',
    'Foil Print',
    'N/A',
  ];

  const toggleDecorationMethod = (globalIndex: number, method: string) => {
    commitZones(prev => prev.map((z, i) => {
      if (i !== globalIndex) return z;
      const current = z.decoration_methods ?? [];
      const next = current.includes(method)
        ? current.filter(m => m !== method)
        : [...current, method];
      return { ...z, decoration_methods: next };
    }));
    setSaveState('idle');
  };

  const renderZoneCard = (z: SetupZone, globalIndex: number) => (
    <div
      key={globalIndex}
      className={`sp-zone-card ${activeZoneIndex === globalIndex ? 'is-renaming' : ''}`}
      onClick={() => setActiveZoneIndex(globalIndex)}
    >
      <div className="sp-zone-card-header">
        <span className={`sp-zone-dot ${z.type}`} />
        <span className="sp-zone-title">{zoneTypeLabel(z.type)}</span>
        <span className={`pm-tag ${z.source === '3d' ? 'pm-tag-accent' : ''}`}>{z.source === '3d' ? '3D' : '2D'}</span>
        <button type="button" className="pm-icon-btn sm danger" onClick={() => deleteZone(globalIndex)} aria-label="Delete zone">
          <CloseIcon />
        </button>
      </div>

      <div className="pm-field sp-zone-field">
        <input
          type="text"
          placeholder="View name (optional), e.g. Left chest"
          value={z.name || ''}
          onChange={(e) => updateZoneName(globalIndex, e.target.value)}
          className="pm-input pm-input-xs"
          onFocus={() => setActiveZoneIndex(globalIndex)}
        />
      </div>

      <div className="sp-zone-numrow">
        <div>
          <label className="pm-label">Angle</label>
          <input
            type="number"
            value={z.angle ?? 0}
            className="pm-input pm-input-xs"
            onChange={(e) => updateZoneAngle(globalIndex, parseFloat(e.target.value) || 0)}
          />
        </div>
        <div>
          <label className="pm-label">W (in)</label>
          <input
            type="number"
            value={z.actual_width ?? 12.0}
            className="pm-input pm-input-xs"
            onChange={(e) => updateZoneProp(globalIndex, 'actual_width', parseFloat(e.target.value) || 0)}
          />
        </div>
        <div>
          <label className="pm-label">H (in)</label>
          <input
            type="number"
            value={z.actual_height ?? 12.0}
            className="pm-input pm-input-xs"
            onChange={(e) => updateZoneProp(globalIndex, 'actual_height', parseFloat(e.target.value) || 0)}
          />
        </div>
      </div>

      {/* Decoration Methods multi-select - Only for 2D zones */}
      {z.source !== '3d' && (
        <div className="pm-field" style={{ marginTop: 10 }}>
          <label className="pm-label" style={{ marginBottom: 6, display: 'block' }}>Decoration Methods</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {DECORATION_METHOD_OPTIONS.map(method => {
              const active = (z.decoration_methods ?? []).includes(method);
              return (
                <button
                  key={method}
                  type="button"
                  onClick={() => toggleDecorationMethod(globalIndex, method)}
                  style={{
                    padding: '3px 9px',
                    borderRadius: 20,
                    border: `1.5px solid ${active ? '#0D6E63' : 'var(--pm-border)'}`,
                    background: active ? '#0D6E63' : 'transparent',
                    color: active ? '#fff' : 'var(--pm-text-muted)',
                    fontSize: '0.68rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    transition: 'all 0.15s',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {method}
                </button>
              );
            })}
          </div>
          {(z.decoration_methods ?? []).length === 0 && (
            <p style={{ fontSize: '0.68rem', color: 'var(--pm-text-muted)', marginTop: 5 }}>
              No methods selected — all will be allowed.
            </p>
          )}
        </div>
      )}
    </div>
  );

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="pm-root">
      <style>{SP_STYLES}</style>

      {/* ── Top bar ───────────────────────────── */}
      <header className="pm-topbar">
        <div className="pm-topbar-left">
          <div className="pm-topbar-title">
            <h1>Zone setup</h1>
            <p>{selectedProduct ? `${selectedProduct.name} - ${zones.length} zone${zones.length !== 1 ? 's' : ''}` : 'Select a product to begin'}</p>
          </div>
        </div>
        <div className="pm-topbar-right">
          <button
            type="button"
            className="pm-btn pm-btn-ghost"
            onClick={undoZoneChange}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
          >
            <Undo2 size={16} />
            Undo
          </button>
          <button
            type="button"
            className="pm-btn pm-btn-ghost"
            onClick={redoZoneChange}
            disabled={!canRedo}
            title="Redo (Ctrl+Y or Ctrl+Shift+Z)"
            aria-label="Redo"
          >
            <Redo2 size={16} />
            Redo
          </button>
          <button type="button" className="pm-btn pm-btn-ghost" onClick={clearAllZones} disabled={zones.length === 0}>
            <TrashIcon />
            Clear all
          </button>
          <button
            type="button"
            className="pm-btn pm-btn-primary"
            disabled={isSaveDisabled}
            onClick={saveZones}
          >
            {saveState === 'saving' && <Spinner />}
            {saveLabel}
          </button>
        </div>
      </header>

      {/* ── Shell: control sidebar + viewport main ───────────────────────────── */}
      <div className="pm-shell">
        <aside className="pm-sidebar sp-sidebar">
          <div className="sp-sidebar-scroll">

            {/* Product picker — scales to thousands of products per client */}
            <div className="sp-section">
              <label className="pm-label">Product</label>

              {selectedProduct ? (
                <div className="sp-selected-chip">
                  <div className="sp-selected-chip-info">
                    <div className="sp-selected-chip-name" title={selectedProduct.name}>{selectedProduct.name}</div>
                    <div className="sp-selected-chip-client">{selectedProductClientLabel}</div>
                  </div>
                  <button type="button" className="pm-btn pm-btn-ghost sm" onClick={changeProduct}>
                    Change
                  </button>
                </div>
              ) : (
                <>
                  {/* Client filter dropdown — only shown when there are multiple clients */}
                  {clients.length > 1 && (
                    <div className="sp-client-dropdown" ref={dropdownRef}>
                      <button
                        type="button"
                        className="sp-client-dropdown-trigger"
                        onClick={() => setPickerDropdownOpen(o => !o)}
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
                        <span>
                          {pickerClientKey
                            ? clientOptions.find(c => c.key === pickerClientKey)?.label || pickerClientKey
                            : 'All clients'}
                        </span>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ marginLeft: 'auto', transition: 'transform 0.2s', transform: pickerDropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}><polyline points="6 9 12 15 18 9" /></svg>
                      </button>

                      {pickerDropdownOpen && (
                        <div className="sp-client-dropdown-menu">
                          <button
                            type="button"
                            className={`sp-client-option ${!pickerClientKey ? 'active' : ''}`}
                            onClick={() => { setPickerClientKey(''); setPickerDropdownOpen(false); }}
                          >
                            <span>All clients</span>
                            <span className="sp-client-option-count">{products.length}</span>
                          </button>
                          {clientOptions.map((c) => (
                            <button
                              key={c.key}
                              type="button"
                              className={`sp-client-option ${pickerClientKey === c.key ? 'active' : ''}`}
                              onClick={() => { setPickerClientKey(c.key); setPickerDropdownOpen(false); }}
                            >
                              <span>{c.label}</span>
                              <span className="sp-client-option-count">{c.count}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="sp-picker-search">
                    <SearchIcon />
                    <input
                      placeholder="Search products by name..."
                      value={pickerSearch}
                      onChange={(e) => setPickerSearch(e.target.value)}
                    />
                    {pickerSearch && (
                      <button className="pm-search-clear" onClick={() => setPickerSearch('')} aria-label="Clear search">
                        <CloseIcon />
                      </button>
                    )}
                  </div>

                  {pickerHasScope ? (
                    <div className="sp-result-list">
                      {pickerVisible.length === 0 ? (
                        <p className="sp-zone-empty">No products match. Try a different search or client.</p>
                      ) : (
                        <>
                          {pickerVisible.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              className="sp-result-item"
                              onClick={() => selectProductFromPicker(p)}
                              onMouseEnter={() => {
                                const u = (p as any).model_3d_url || (p as any).model_3d || (p as any).tripo_model_url;
                                if (u) prefetchGLB(resolveMediaUrl(u));
                              }}
                            >
                              <span className="sp-result-name">{p.name}</span>
                              {!pickerClientKey && (
                                <span className="sp-result-client">
                                  {(p as any).client_slug ? (clientsBySlug.get((p as any).client_slug)?.name || (p as any).client_slug) : 'Global'}
                                </span>
                              )}
                            </button>
                          ))}
                          {pickerTruncated > 0 && (
                            <p className="sp-result-truncated">+{pickerTruncated.toLocaleString()} more — keep typing to narrow it down</p>
                          )}
                        </>
                      )}
                    </div>
                  ) : (
                    <p className="pm-field-help sp-hint-inline">
                      {clients.length > 1
                        ? 'Pick a client above, or type at least 2 characters to search.'
                        : 'Type at least 2 characters to search products.'}
                    </p>
                  )}
                </>
              )}
            </div>

            {/* Drawing mode — compact row */}
            <div className="sp-section" style={{ display: 'none' }}>
              <label className="pm-label">Zone mode</label>
              <div className="sp-mode-row">
                {MODE_OPTIONS.map(opt => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`sp-mode-chip-sm ${mode === opt.value ? 'active' : ''}`}
                    onClick={() => setMode(opt.value)}
                    title={opt.label}
                  >
                    <span className={`sp-zone-dot ${opt.value}`} />
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 3D selector — compact switch */}
            <div className="sp-section">
              <div className="sp-toggle-row">
                <div>
                  <div className="sp-toggle-label">3D placement</div>
                  <p className="pm-field-help">Click the 3D model to drop a zone</p>
                </div>
                <button
                  type="button"
                  className={`sp-switch ${select3DMode ? 'on' : ''}`}
                  role="switch"
                  aria-checked={select3DMode}
                  onClick={() => {
                    const next = !select3DMode;
                    setSelect3DMode(next);
                    setMove3DMode(false);
                    setSelectedZoneIndex(null);
                    if (next) showToast(`Click on the 3D model to place the ${zoneTypeLabel(mode).toLowerCase()}.`);
                  }}
                >
                  <span className="sp-switch-knob" />
                </button>
              </div>
            </div>

            {/* Merged, filterable zone list */}
            <div className="sp-section">
              <div className="sp-zones-header">
                <label className="pm-label">Zones - {currentSide}</label>
                <div className="sp-filter-row">
                  <button className={`sp-filter-chip ${zoneFilter === 'all' ? 'active' : ''}`} onClick={() => setZoneFilter('all')}>All</button>
                  <button className={`sp-filter-chip ${zoneFilter === '2d' ? 'active' : ''}`} onClick={() => setZoneFilter('2d')}>2D</button>
                  <button className={`sp-filter-chip ${zoneFilter === '3d' ? 'active' : ''}`} onClick={() => setZoneFilter('3d')}>3D</button>
                </div>
              </div>
              <div className="sp-zone-list">
                {filteredZones.length === 0 ? (
                  <p className="sp-zone-empty">
                    {zoneFilter === '3d'
                      ? `No 3D zones for ${currentSide} yet. Use the 3D placement switch above.`
                      : zoneFilter === '2d'
                        ? `No 2D zones for ${currentSide} yet. Drag on the 2D image to draw one.`
                        : `No zones for ${currentSide} yet.`}
                  </p>
                ) : (
                  filteredZones.map((z) => renderZoneCard(z, zones.indexOf(z)))
                )}
              </div>
            </div>

            {/* How to use " collapsed by default */}
            <details className="sp-howto">
              <summary>How to use</summary>
              <ol>
                <li>Pick a client and/or search to find a product</li>
                <li>Choose a zone mode</li>
                <li>Drag on the 2D image or use 3D placement</li>
                <li>Click Save zones</li>
              </ol>
            </details>
          </div>
        </aside>

        {/* â"€â"€ Main viewport area â"€â"€ */}
        <main className="pm-main sp-main">
          {!selectedProduct ? (
            <div className="pm-empty">
              <div className="pm-empty-icon"><ImageIcon /></div>
              <h3>No product selected</h3>
              <p>Filter by client or search by name in the sidebar to find a product.</p>
            </div>
          ) : (
            <>
              <div className="sp-main-header">
                <div className="sp-side-tabs">
                  {SIDES.map((v) => {
                    const hasZones = zones.some(z => z.side === v);
                    return (
                      <button
                        key={v}
                        type="button"
                        className={`sp-side-tab ${currentSide === v ? 'active' : ''}`}
                        onClick={() => handleSideChange(v)}
                      >
                        {v.charAt(0).toUpperCase() + v.slice(1)}
                        {hasZones && <span className="sp-side-tab-dot" />}
                      </button>
                    );
                  })}
                </div>

                <div className="pm-view-toggle sp-view-toggle">
                  <button className={setupViewMode === '2d' ? 'active' : ''} onClick={() => setSetupViewMode('2d')}>2D</button>
                  <button className={setupViewMode === 'both' ? 'active' : ''} onClick={() => setSetupViewMode('both')}>Both</button>
                  <button className={setupViewMode === '3d' ? 'active' : ''} onClick={() => setSetupViewMode('3d')}>3D</button>
                </div>
              </div>

              <div className="sp-viewports">

                {/* â"€â"€ 2D Image Editor Viewport â"€â"€ */}
                {(setupViewMode === 'both' || setupViewMode === '2d') && (
                  <div className="sp-viewport-panel">
                    <div className="sp-viewport-panel-header">
                      <span>2D setup canvas - {currentSide.toUpperCase()}</span>
                    </div>
                    <div className="sp-canvas-frame sp-canvas-frame-loading">
                      {!imagesReady && (
                        <div className="sp-viewport-loader" role="status" aria-live="polite">
                          <Loader2 className="sp-loader-icon" size={36} />
                          <span>Loading product images...</span>
                        </div>
                      )}
                      <div
                        ref={imgContainerRef}
                        onMouseDown={handle2DMouseDown}
                        onMouseMove={handle2DMouseMove}
                        onMouseUp={handle2DMouseUp}
                        className="sp-canvas"
                      >
                        {currentImageUrl ? (
                          <img
                            src={resolveImageUrl(currentImageUrl)}
                            alt={currentSide}
                            style={{ width: '100%', height: '100%', objectFit: 'contain', pointerEvents: 'none' }}
                          />
                        ) : (
                          <div className="sp-canvas-empty">No image</div>
                        )}

                        {isDrawing2D && drawStart && drawCurrent && (
                          <div
                            style={{
                              position: 'absolute',
                              left: `${Math.min(drawStart.x, drawCurrent.x)}%`,
                              top: `${Math.min(drawStart.y, drawCurrent.y)}%`,
                              width: `${Math.abs(drawCurrent.x - drawStart.x)}%`,
                              height: `${Math.abs(drawCurrent.y - drawStart.y)}%`,
                              background: 'rgba(13,110,99,0.12)',
                              pointerEvents: 'none',
                              zIndex: 20,
                            }}
                          >
                            <CornerBrackets />
                          </div>
                        )}

                        {zones2D.map((z) => {
                          const globalIndex = zones.indexOf(z);
                          return (
                            <InteractiveZone2D
                              key={globalIndex}
                              zone={z}
                              globalIndex={globalIndex}
                              isActive={activeZoneIndex === globalIndex}
                              onSelect={() => setActiveZoneIndex(globalIndex)}
                              updateZone={(globalIndex, updates) => {
                                commitZones(prev => prev.map((z, i) => i === globalIndex ? { ...z, ...updates } : z));
                              }}
                              onDelete={() => deleteZone(globalIndex)}
                              containerRef={imgContainerRef}
                              onDragStart={() => { isDragging2DRef.current = true; }}
                              onDragEnd={() => { isDragging2DRef.current = false; }}
                            />
                          );
                        })}

                      </div>
                    </div>
                    <p className="sp-viewport-hint">Click &amp; drag on the 2D product image to create a setup zone.</p>
                  </div>
                )}

                {/* â"€â"€ 3D Live Preview Viewport â"€â"€ */}
                {(setupViewMode === 'both' || setupViewMode === '3d') && (
                  <div className="sp-viewport-panel">
                    <div className="sp-viewport-panel-header">
                      <span>3D live viewport</span>
                    </div>
                    <div className="sp-canvas-frame sp-canvas-frame-3d sp-canvas-frame-loading">
                      {!is3DReady && (
                        <div className="sp-viewport-loader sp-viewport-loader-3d" role="status" aria-live="polite">
                          <Loader2 className="sp-loader-icon" size={40} />
                          <span>Preparing 3D model...</span>
                        </div>
                      )}
                      <SetupThreePreview
                        key={selectedProduct.id}
                        product={selectedProduct}
                        zones={zones}
                        currentSide={currentSide}
                        dominantColor={dominantColor}
                        preloadedImages={preloadedImages}
                        imagesReady={imagesReady}
                        select3DMode={select3DMode}
                        zone3DWidth={zone3DWidth}
                        zone3DHeight={zone3DHeight}
                        zoneMode={mode}
                        onZonePlaced={handleZonePlacedFrom3D}
                        onDeleteZone={deleteZone}
                        onReady={() => setIs3DReady(true)}
                        isDraggingZone={isDragging2DRef}
                      />
                    </div>
                    <p className="sp-viewport-hint">
                      Drag to rotate - scroll to zoom.{' '}
                      {select3DMode ? 'Click on the 3D surface to place a zone.' : 'Zones render live on the 3D model.'}
                    </p>
                  </div>
                )}

              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   Icons — small inline SVGs, no external dependency
───────────────────────────────────────────────────────────── */
const iconProps = { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

function ArrowLeftIcon() { return <svg {...iconProps}><path d="M19 12H5M12 19l-7-7 7-7" /></svg>; }
function CloseIcon() { return <svg {...iconProps} width={12} height={12}><path d="M18 6L6 18M6 6l12 12" /></svg>; }
function TrashIcon() { return <svg {...iconProps}><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6h16z" /></svg>; }
function ImageIcon() { return <svg {...iconProps} width={28} height={28}><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" /></svg>; }
function SearchIcon() { return <svg {...iconProps} width={14} height={14}><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" /></svg>; }
function Spinner() { return <span className="pm-spinner" />; }

/* ─────────────────────────────────────────────────────────────
   Styles — shares the ProductManager design system (same tokens/atoms),
   plus setup-page-specific layout classes prefixed "sp-".
───────────────────────────────────────────────────────────── */
const SP_STYLES = `
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap');

.pm-root {
  --pm-bg: #f6f5fb;
  --pm-surface: #ffffff;
  --pm-surface-alt: #f1effb;
  --pm-border: #e2e0ee;
  --pm-border-strong: #cbc7df;
  --pm-text: #111827;
  --pm-text-muted: #6b7280;
  --pm-text-faint: #9ca3af;
  --pm-accent: #8175e8;
  --pm-accent-hover: #7064d8;
  --pm-accent-soft: #eceaff;
  --pm-green: #059669;
  --pm-green-soft: #ecfdf5;
  --pm-danger: #dc2626;
  --pm-danger-soft: #fff5f5;
  --pm-warn: #d97706;
  --pm-warn-soft: #fffbeb;
  --pm-radius: 14px;
  --pm-radius-sm: 9px;
  --pm-font: 'DM Sans', -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;

  font-family: var(--pm-font);
  color: var(--pm-text);
  background: var(--pm-bg);
  height: 100vh;
  max-height: 100vh;
  min-width: 90vw;
  padding: 0;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  overflow: hidden;
}
.pm-root * { box-sizing: border-box; }
.pm-root button { font-family: inherit; cursor: pointer; }
.pm-root input, .pm-root select, .pm-root textarea { font-family: inherit; }

/* â"€â"€ Topbar â"€â"€ */
.pm-topbar {
  display: flex; align-items: center; justify-content: space-between;
  gap: 20px; padding: 0 32px; height: 72px;
  border-bottom: 1px solid var(--pm-border);
  background: var(--pm-surface);
  flex-shrink: 0;
  box-shadow: 0 4px 18px rgba(51,45,90,0.05);
}
.pm-topbar-left { display: flex; align-items: center; gap: 14px; }
.pm-topbar-title h1 {
  font-size: 1.1rem; font-weight: 700; margin: 0;
  letter-spacing: -0.03em; color: var(--pm-text);
}
.pm-topbar-title p { font-size: 0.78rem; color: var(--pm-text-muted); margin: 2px 0 0; }
.pm-topbar-right { display: flex; gap: 8px; align-items: center; }

/* â"€â"€ Buttons â"€â"€ */
.pm-btn {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 8px 16px; border-radius: var(--pm-radius-sm);
  border: 1.5px solid transparent;
  font-size: 0.82rem; font-weight: 600; letter-spacing: -0.01em;
  text-decoration: none; transition: all 0.15s ease; white-space: nowrap;
}
.pm-btn.sm { padding: 5px 12px; font-size: 0.75rem; }
.pm-btn-primary { background: var(--pm-accent); color: #fff; border-color: var(--pm-accent); box-shadow: 0 1px 3px rgba(129,117,232,0.3); }
.pm-btn-primary:hover { background: var(--pm-accent-hover); border-color: var(--pm-accent-hover); box-shadow: 0 4px 12px rgba(129,117,232,0.3); }
.pm-btn-primary:disabled { background: #9ca3af; border-color: #9ca3af; cursor: not-allowed; box-shadow: none; }
.pm-btn-ghost { background: var(--pm-surface); color: var(--pm-text-muted); border-color: var(--pm-border); }
.pm-btn-ghost:hover { background: var(--pm-surface-alt); border-color: var(--pm-border-strong); color: var(--pm-text); }
.pm-btn-ghost:disabled { color: var(--pm-text-faint); cursor: not-allowed; }

.pm-icon-btn {
  display: inline-flex; align-items: center; justify-content: center;
  width: 34px; height: 34px; border-radius: var(--pm-radius-sm);
  border: 1.5px solid var(--pm-border); background: var(--pm-surface);
  color: var(--pm-text-muted); transition: all 0.15s; flex-shrink: 0;
}
.pm-icon-btn:hover { background: var(--pm-surface-alt); color: var(--pm-text); }
.pm-icon-btn.sm { width: 26px; height: 26px; border-radius: 6px; }
.pm-icon-btn.danger:hover { background: var(--pm-danger-soft); color: var(--pm-danger); border-color: #fca5a5; }

/* â"€â"€ Shell layout â"€â"€ */
.pm-shell { display: flex; flex: 1; min-height: 0; overflow: hidden; }

/* â"€â"€ Sidebar â"€â"€ */
.pm-sidebar {
  flex-shrink: 0; border-right: 1px solid var(--pm-border);
  background: var(--pm-surface); display: flex; flex-direction: column;
  min-height: 0; overflow: hidden;
}
.sp-sidebar { width: 292px; }
.sp-sidebar-scroll { flex: 1; min-height: 0; overflow-y: auto; padding: 24px 18px; }
.sp-sidebar-scroll::-webkit-scrollbar { width: 4px; }
.sp-sidebar-scroll::-webkit-scrollbar-thumb { background: var(--pm-border-strong); border-radius: 4px; }

.sp-section {
  margin-bottom: 24px;
  padding-bottom: 24px;
  border-bottom: 1px solid var(--pm-border);
}
.sp-section:last-child { margin-bottom: 0; border-bottom: none; padding-bottom: 0; }
.sp-hint-inline { margin-top: 8px; }

/* ── Custom Client Dropdown ── */
.sp-client-dropdown {
  position: relative;
  margin-bottom: 10px;
}
.sp-client-dropdown-trigger {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 12px;
  background: var(--pm-surface);
  border: 1.5px solid var(--pm-border);
  border-radius: var(--pm-radius-sm);
  font-size: 0.82rem;
  font-weight: 500;
  color: var(--pm-text);
  cursor: pointer;
  transition: all 0.15s;
  text-align: left;
  font-family: inherit;
}
.sp-client-dropdown-trigger:hover {
  border-color: var(--pm-border-strong);
  background: var(--pm-surface-alt);
}
.sp-client-dropdown-trigger svg:first-child { color: var(--pm-text-muted); flex-shrink: 0; }
.sp-client-dropdown-trigger span { flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.sp-client-dropdown-menu {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  right: 0;
  background: var(--pm-surface);
  border: 1.5px solid var(--pm-border);
  border-radius: var(--pm-radius-sm);
  box-shadow: 0 8px 24px rgba(0,0,0,0.08);
  z-index: 50;
  overflow: hidden;
  max-height: 220px;
  overflow-y: auto;
}
.sp-client-option {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 9px 12px;
  background: none;
  border: none;
  font-size: 0.82rem;
  color: var(--pm-text);
  cursor: pointer;
  transition: background 0.12s;
  font-family: inherit;
  text-align: left;
}
.sp-client-option:hover { background: var(--pm-surface-alt); }
.sp-client-option.active {
  background: var(--pm-accent-soft);
  color: var(--pm-accent-hover);
  font-weight: 600;
}
.sp-client-option-count {
  flex-shrink: 0;
  font-size: 0.68rem;
  font-weight: 600;
  padding: 2px 7px;
  background: var(--pm-surface-alt);
  border-radius: 20px;
  color: var(--pm-text-muted);
  margin-left: 8px;
}
.sp-client-option.active .sp-client-option-count {
  background: rgba(129,117,232,0.15);
  color: var(--pm-accent-hover);
}

/* â"€â"€ Main content â"€â"€ */
.pm-main { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; padding: 20px 24px; overflow: hidden; background: var(--pm-bg); }
.sp-main { gap: 14px; }

/* â"€â"€ Form fields â"€â"€ */
.pm-field { margin-bottom: 0; }
.sp-zone-field { margin-bottom: 10px; }
.pm-label {
  display: block; font-size: 0.72rem; font-weight: 700;
  color: var(--pm-text-muted); margin-bottom: 7px;
  text-transform: uppercase; letter-spacing: 0.06em;
}
.pm-field-help { font-size: 0.75rem; color: var(--pm-text-faint); margin: 0; line-height: 1.45; }
.pm-input {
  width: 100%; padding: 9px 12px;
  border: 1.5px solid var(--pm-border); border-radius: var(--pm-radius-sm);
  font-size: 0.82rem; color: var(--pm-text);
  background: var(--pm-surface); outline: none;
  transition: border-color 0.15s, box-shadow 0.15s;
}
.pm-input:focus { border-color: var(--pm-accent); box-shadow: 0 0 0 3px rgba(129,117,232,0.1); }
.pm-input-xs { padding: 6px 9px; font-size: 0.75rem; }

/* Tags */
.pm-tag {
  font-size: 0.68rem; font-weight: 600; padding: 2px 8px;
  border-radius: 20px; background: var(--pm-surface-alt);
  color: var(--pm-text-muted); flex-shrink: 0;
}
.pm-tag-accent { background: var(--pm-accent-soft); color: var(--pm-accent-hover); }

/* Empty state */
.pm-empty {
  display: flex; flex-direction: column; align-items: center;
  justify-content: center; gap: 10px; flex: 1; min-height: 0;
  padding: 72px 20px; text-align: center;
  background: var(--pm-surface); border: 2px dashed var(--pm-border);
  border-radius: var(--pm-radius);
}
.pm-empty-icon { color: var(--pm-text-faint); margin-bottom: 6px; }
.pm-empty h3 { margin: 0; font-size: 1rem; font-weight: 700; color: var(--pm-text); }
.pm-empty p { margin: 4px 0 0; font-size: 0.82rem; color: var(--pm-text-muted); max-width: 320px; line-height: 1.55; }

/* View toggle */
.pm-view-toggle {
  display: flex; border: 1.5px solid var(--pm-border);
  border-radius: var(--pm-radius-sm); overflow: hidden; flex-shrink: 0;
}
.pm-view-toggle button {
  display: flex; align-items: center; justify-content: center;
  padding: 0 14px; height: 34px; background: var(--pm-surface);
  color: var(--pm-text-faint); border: none;
  border-left: 1.5px solid var(--pm-border); font-size: 0.75rem; font-weight: 700;
}
.pm-view-toggle button:first-child { border-left: none; }
.pm-view-toggle button.active { background: var(--pm-accent-soft); color: var(--pm-accent-hover); }

/* Spinner */
.pm-spinner {
  display: inline-block; width: 13px; height: 13px;
  border: 2px solid rgba(255,255,255,0.4); border-top-color: #fff;
  border-radius: 50%; animation: pm-spin .6s linear infinite;
}
@keyframes pm-spin { to { transform: rotate(360deg); } }

/* â"€â"€ Product picker â"€â"€ */
.sp-picker-client { margin-bottom: 10px; }
.sp-picker-search {
  display: flex; align-items: center; gap: 8px; padding: 8px 12px;
  background: var(--pm-surface-alt); border: 1.5px solid var(--pm-border);
  border-radius: var(--pm-radius-sm); color: var(--pm-text-faint); margin-bottom: 8px;
}
.sp-picker-search:focus-within {
  border-color: var(--pm-accent); box-shadow: 0 0 0 3px rgba(129,117,232,0.1);
  background: var(--pm-surface); color: var(--pm-text-muted);
}
.sp-picker-search svg { flex-shrink: 0; }
.sp-picker-search input { flex: 1; border: none; outline: none; background: transparent; font-size: 0.82rem; color: var(--pm-text); min-width: 0; }
.sp-picker-search input::placeholder { color: var(--pm-text-faint); }
.pm-search-clear { display: flex; color: var(--pm-text-faint); border: none; background: none; padding: 2px; flex-shrink: 0; }
.pm-search-clear:hover { color: var(--pm-text); }

.sp-result-list {
  max-height: 260px; overflow-y: auto;
  border: 1.5px solid var(--pm-border); border-radius: var(--pm-radius-sm);
  background: var(--pm-surface);
}
.sp-result-item {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  width: 100%; padding: 9px 12px; border: none;
  border-bottom: 1px solid var(--pm-surface-alt); background: var(--pm-surface);
  text-align: left; font-size: 0.82rem; color: var(--pm-text);
  transition: background 0.1s;
}
.sp-result-item:last-child { border-bottom: none; }
.sp-result-item:hover { background: var(--pm-accent-soft); color: var(--pm-accent-hover); }
.sp-result-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
.sp-result-client { flex-shrink: 0; font-size: 0.68rem; color: var(--pm-text-faint); }
.sp-result-truncated {
  margin: 0; padding: 8px 12px; font-size: 0.7rem; color: var(--pm-text-faint);
  text-align: center; background: var(--pm-surface-alt);
}

.sp-selected-chip {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 10px 14px; border: 1.5px solid var(--pm-accent);
  background: var(--pm-accent-soft); border-radius: var(--pm-radius-sm);
}
.sp-selected-chip-info { min-width: 0; }
.sp-selected-chip-name { font-size: 0.85rem; font-weight: 700; color: var(--pm-accent-hover); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sp-selected-chip-client { font-size: 0.7rem; color: var(--pm-text-muted); margin-top: 2px; }

/* Zone mode chips */
.sp-mode-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
.sp-mode-chip-sm {
  display: flex; flex-direction: column; align-items: center; gap: 6px;
  padding: 10px 4px; border-radius: var(--pm-radius-sm);
  border: 1.5px solid var(--pm-border); background: var(--pm-surface);
  font-size: 0.72rem; font-weight: 700; color: var(--pm-text-muted);
  transition: all 0.15s;
}
.sp-mode-chip-sm:hover { border-color: var(--pm-border-strong); background: var(--pm-surface-alt); }
.sp-mode-chip-sm.active { border-color: var(--pm-accent); background: var(--pm-accent-soft); color: var(--pm-accent-hover); }

/* Zone dots */
.sp-zone-dot { width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0; display: inline-block; }
.sp-zone-dot.logo { background: var(--pm-accent); }
.sp-zone-dot.text { background: var(--pm-green); }
.sp-zone-dot.combined { background: #a58cf2; }

/* 3D Toggle switch */
.sp-toggle-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.sp-toggle-label { font-size: 0.85rem; font-weight: 700; margin-bottom: 2px; color: var(--pm-text); }
.sp-switch {
  position: relative; width: 40px; height: 23px; border-radius: 20px;
  background: var(--pm-border-strong); border: none; flex-shrink: 0; transition: background .15s;
}
.sp-switch.on { background: var(--pm-accent); }
.sp-switch-knob {
  position: absolute; top: 3px; left: 3px; width: 17px; height: 17px;
  border-radius: 50%; background: #fff;
  box-shadow: 0 1px 4px rgba(0,0,0,0.2); transition: transform .15s;
}
.sp-switch.on .sp-switch-knob { transform: translateX(17px); }

/* Zone list + filter */
.sp-zones-header { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 10px; }
.sp-zones-header .pm-label { margin-bottom: 0; }
.sp-filter-row { display: flex; gap: 2px; background: var(--pm-surface-alt); border-radius: 20px; padding: 2px; }
.sp-filter-chip {
  padding: 3px 10px; border-radius: 16px; border: none;
  background: transparent; font-size: 0.7rem; font-weight: 700; color: var(--pm-text-faint);
  transition: all 0.12s;
}
.sp-filter-chip.active { background: var(--pm-surface); color: var(--pm-accent-hover); box-shadow: 0 1px 3px rgba(0,0,0,0.1); }

/* Zone cards */
.sp-zone-list { display: flex; flex-direction: column; gap: 8px; }
.sp-zone-empty {
  font-size: 0.77rem; color: var(--pm-text-faint); line-height: 1.5; margin: 0;
  padding: 12px 14px; background: var(--pm-surface-alt); border-radius: var(--pm-radius-sm);
  border: 1.5px dashed var(--pm-border-strong); text-align: center;
}
.sp-zone-card {
  border: 1.5px solid var(--pm-border); border-radius: var(--pm-radius-sm);
  padding: 12px; background: var(--pm-surface);
  transition: box-shadow 0.15s, border-color 0.15s;
}
.sp-zone-card:hover { border-color: var(--pm-border-strong); box-shadow: 0 2px 8px rgba(0,0,0,0.06); }
.sp-zone-card-header { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; }
.sp-zone-title { font-size: 0.82rem; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }
.sp-zone-sliders { display: flex; flex-direction: column; gap: 8px; margin-bottom: 10px; }
.sp-zone-numrow { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
.sp-zone-numrow .pm-label { font-size: 0.68rem; margin-bottom: 3px; }

/* How-to */
.sp-howto {
  background: var(--pm-surface-alt); border: 1.5px solid var(--pm-border);
  border-radius: var(--pm-radius-sm); padding: 12px 16px;
  font-size: 0.77rem; color: var(--pm-text-muted); line-height: 1.5;
}
.sp-howto summary { cursor: pointer; font-weight: 700; color: var(--pm-text); font-size: 0.78rem; list-style: none; }
.sp-howto summary::-webkit-details-marker { display: none; }
.sp-howto summary::before { content: '>'; display: inline-block; margin-right: 6px; transition: transform .15s; font-weight: 800; }
.sp-howto[open] summary::before { transform: rotate(90deg); }
.sp-howto ol { margin: 10px 0 0; padding-left: 18px; }
.sp-howto li { margin-bottom: 4px; }

/* Side tabs + viewport header */
.sp-main-header { display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; flex-shrink: 0; }
.sp-side-tabs { display: flex; gap: 4px; flex-wrap: wrap; }
.sp-side-tab {
  position: relative; padding: 6px 16px; border-radius: 20px;
  border: 1.5px solid var(--pm-border); background: var(--pm-surface);
  font-size: 0.78rem; font-weight: 700; color: var(--pm-text-muted);
  transition: all 0.15s;
}
.sp-side-tab:hover { border-color: var(--pm-border-strong); color: var(--pm-text); background: var(--pm-surface-alt); }
.sp-side-tab.active { background: var(--pm-accent); border-color: var(--pm-accent); color: #fff; box-shadow: 0 2px 8px rgba(129,117,232,0.3); }
.sp-side-tab-dot {
  position: absolute; top: 4px; right: 5px; width: 6px; height: 6px;
  border-radius: 50%; background: #f59e0b; box-shadow: 0 0 0 1.5px var(--pm-surface);
}
.sp-side-tab.active .sp-side-tab-dot { background: #fff; box-shadow: 0 0 0 1.5px var(--pm-accent); }

/* Viewports */
.sp-viewports { display: flex; gap: 14px; flex: 1; min-height: 0; }
.sp-viewport-panel {
  flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column;
  background: var(--pm-surface); border: 1.5px solid var(--pm-border);
  border-radius: var(--pm-radius); overflow: hidden;
  box-shadow: 0 2px 8px rgba(0,0,0,0.05);
}
.sp-viewport-panel-header {
  padding: 10px 16px; border-bottom: 1px solid var(--pm-border);
  font-size: 0.74rem; font-weight: 700; color: var(--pm-text-muted);
  background: var(--pm-surface-alt); flex-shrink: 0;
  text-transform: uppercase; letter-spacing: 0.04em;
}
.sp-canvas-frame {
  flex: 1; min-height: 0; background: #fdfdfd;
  display: flex; align-items: center; justify-content: center;
  padding: 20px; overflow: hidden; position: relative;
}
.sp-canvas-frame-3d { padding: 0; position: relative; }
.sp-canvas-frame-loading { position: relative; }
.sp-viewport-loader {
  position: absolute; inset: 0; z-index: 20;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 12px; color: var(--pm-text-muted); background: rgba(248,249,251,0.9);
  font-size: 0.82rem; font-weight: 500;
}
.sp-viewport-loader-3d { border-radius: 12px; }
.sp-loader-icon { animation: sp-loader-spin 0.9s linear infinite; color: var(--pm-accent); }
@keyframes sp-loader-spin { to { transform: rotate(360deg); } }
.sp-canvas {
  position: relative; height: 100%; width: auto; max-width: 100%; max-height: 100%;
  aspect-ratio: 1 / 1; user-select: none; cursor: crosshair;
  background: #ffffff; border-radius: 10px; overflow: hidden;
  // box-shadow: 0 2px 12px rgba(0,0,0,0.08);
}
.sp-canvas-empty {
  width: 100%; height: 100%; display: flex; align-items: center;
  justify-content: center; color: var(--pm-text-faint); font-size: 0.82rem;
}
.sp-canvas-zone-label {
  background: rgba(129,117,232,0.85); color: #fff; font-size: 0.65rem;
  padding: 2px 5px; border-radius: 4px; line-height: 1.2;
  max-width: 100%; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; z-index: 1;
}
.sp-canvas-zone-dim {
  background: rgba(0,0,0,0.7); color: #a5f3fc; font-size: 0.6rem;
  padding: 1px 4px; border-radius: 3px; align-self: flex-end; font-weight: 700;
}
.sp-viewport-hint {
  margin: 0; padding: 8px 16px; font-size: 0.74rem; color: var(--pm-text-muted);
  border-top: 1px solid var(--pm-border); background: var(--pm-surface); flex-shrink: 0;
}

/* Responsive */
@media (max-width: 900px) {
  .pm-root { height: auto; min-height: 100vh; overflow: visible; }
  .pm-shell { flex-direction: column; overflow: visible; }
  .sp-sidebar { width: 100%; max-height: 340px; border-right: none; border-bottom: 1px solid var(--pm-border); }
  .pm-main { overflow: visible; }
  .sp-viewports { flex-direction: column; }
  .sp-canvas-frame { min-height: 380px; }
}
@media (max-width: 640px) {
  .pm-topbar { padding: 0 16px; flex-wrap: wrap; height: auto; padding: 14px 16px; }
  .pm-main { padding: 14px; }
}

/* Shared landing-page rhythm and finish. */
.sp-main { padding: 28px 32px 32px; gap: 20px; background: #f6f5fb; }
.sp-main-header { min-height: 38px; }
.sp-side-tabs { gap: 7px; }
.sp-side-tab { padding: 8px 16px; }
.sp-view-toggle { box-shadow: 0 2px 8px rgba(51,45,90,.05); }
.sp-viewports { gap: 18px; }
.sp-viewport-panel { box-shadow: 0 8px 24px rgba(51,45,90,.06); }
.sp-viewport-panel-header { padding: 12px 18px; color: #4f5d70; background: #f1effb; }
.sp-viewport-hint { padding: 10px 18px; }
.sp-selected-chip { box-shadow: 0 6px 16px rgba(51,45,90,.06); }
.sp-zone-card { box-shadow: 0 4px 12px rgba(51,45,90,.04); }
.sp-zone-card:hover { box-shadow: 0 8px 18px rgba(51,45,90,.08); }
.sp-filter-chip.active { color: var(--pm-accent-hover); }
.sp-canvas-frame { background: #fbfbfd; }

@media (max-width: 900px) {
  .sp-main { padding: 20px; }
}
`;
