import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box, ImagePlus, Palette, Type, Upload, Search,
  Wand2, X, Brush, ChevronDown,
} from 'lucide-react';
import type { ImprintMethod, DesignZone, ProductColorVariant } from '../types';
import { ACCEPTED_IMAGE_TYPES } from '../utils/vectorToImage';
import { PANTONE_COLORS } from '../utils/pantoneColors';

interface Props {
  customText: string; setCustomText: (v: string) => void;
  textFont: string; setTextFont: (v: string) => void;
  textSize: number; setTextSize: (v: number) => void;
  textColor: string; setTextColor: (v: string) => void;
  onAddText: () => void;
  onLogoUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  selectedObject: any; opacity: number;
  onOpacityChange: (v: number) => void;
  onBringFront: () => void; onSendBack: () => void; onDeleteObject: () => void;
  currentSide: string; onSideChange: (side: string) => void;
  productColorName: string; setProductColorName: (v: string) => void;
  baseColorName?: string | null;
  baseColorHex?: string | null;
  imprintLocationCount: number; setImprintLocationCount: (v: number) => void;
  imprintLocations: Record<string, string>; setImprintLocations: (v: Record<string, string>) => void;
  imprintMethod: string; setImprintMethod: (v: string) => void;
  imprintColor: string; setImprintColor: (v: string) => void;
  pmsNumber: string; setPmsNumber: (v: string) => void;
  showImprintArea: boolean; setShowImprintArea: (v: boolean) => void;
  availableImprintMethods: ImprintMethod[];
  productMaterial?: string | null;
  placementMode: boolean; setPlacementMode: (v: boolean) => void;
  placeType: 'logo' | 'text'; setPlaceType: (v: 'logo' | 'text') => void;
  placeText: string; setPlaceText: (v: string) => void;
  placeFont: string; setPlaceFont: (v: string) => void;
  placeColor: string; setPlaceColor: (v: string) => void;
  onLogo3DUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onUndoDecal: () => void; onClearDecals: () => void;
  logo3DName: string;
  removeBgEnabled: boolean; setRemoveBgEnabled: (v: boolean) => void;
  isRemovingBg: boolean;
  zones: DesignZone[];
  colorVariants?: ProductColorVariant[];
  activeZoneDecorationMethods?: string[];
}

const FALLBACK_METHODS: ImprintMethod[] = [
  { id: 0, name: 'Silkscreen', visual_effect: 'standard', supports_color: true },
  { id: 1, name: 'Pad Print', visual_effect: 'standard', supports_color: true },
  { id: 2, name: '4 Color Process', visual_effect: 'full_color', supports_color: true },
  { id: 3, name: 'Embroidery', visual_effect: 'standard', supports_color: true },
  { id: 4, name: 'Laser Engrave', visual_effect: 'laser_engrave', supports_color: false },
  { id: 5, name: 'Deboss', visual_effect: 'deboss', supports_color: false },
  { id: 6, name: 'Emboss', visual_effect: 'deboss', supports_color: false },
  { id: 7, name: 'Full Color', visual_effect: 'full_color', supports_color: true },
  { id: 8, name: 'Etched', visual_effect: 'laser_engrave', supports_color: false },
  { id: 9, name: 'Sublimation', visual_effect: 'full_color', supports_color: true },
  { id: 10, name: 'Heat Transfer', visual_effect: 'standard', supports_color: true },
  { id: 11, name: 'Digital Print', visual_effect: 'full_color', supports_color: true },
  { id: 12, name: 'Foil Print', visual_effect: 'standard', supports_color: true },
  { id: 13, name: 'N/A', visual_effect: 'standard', supports_color: false },
];

const IMPRINT_SWATCHES = [
  { label: 'White', hex: '#ffffff' }, { label: 'Black', hex: '#111111' },
  { label: 'Red', hex: '#dc2626' }, { label: 'Blue', hex: '#2563eb' },
  { label: 'Gold', hex: '#f59e0b' }, { label: 'Silver', hex: '#9ca3af' },
];

const FONT_OPTIONS: { label: string; value: string; category: string }[] = [
  // ── Sans-Serif ──
  { label: 'Inter', value: 'Inter', category: 'Sans' },
  { label: 'Roboto', value: 'Roboto', category: 'Sans' },
  { label: 'Open Sans', value: 'Open Sans', category: 'Sans' },
  { label: 'Lato', value: 'Lato', category: 'Sans' },
  { label: 'Montserrat', value: 'Montserrat', category: 'Sans' },
  { label: 'Poppins', value: 'Poppins', category: 'Sans' },
  { label: 'Nunito', value: 'Nunito', category: 'Sans' },
  { label: 'Raleway', value: 'Raleway', category: 'Sans' },
  { label: 'Figtree', value: 'Figtree', category: 'Sans' },
  { label: 'DM Sans', value: 'DM Sans', category: 'Sans' },
  { label: 'Plus Jakarta Sans', value: 'Plus Jakarta Sans', category: 'Sans' },
  { label: 'Outfit', value: 'Outfit', category: 'Sans' },
  { label: 'Manrope', value: 'Manrope', category: 'Sans' },
  { label: 'Work Sans', value: 'Work Sans', category: 'Sans' },
  { label: 'Mulish', value: 'Mulish', category: 'Sans' },
  { label: 'Quicksand', value: 'Quicksand', category: 'Sans' },
  { label: 'Barlow', value: 'Barlow', category: 'Sans' },
  { label: 'Karla', value: 'Karla', category: 'Sans' },
  { label: 'Exo 2', value: 'Exo 2', category: 'Sans' },
  { label: 'Jost', value: 'Jost', category: 'Sans' },
  { label: 'Source Sans 3', value: 'Source Sans 3', category: 'Sans' },
  { label: 'Rubik', value: 'Rubik', category: 'Sans' },
  { label: 'Arial', value: 'Arial', category: 'Sans' },
  { label: 'Verdana', value: 'Verdana', category: 'Sans' },
  { label: 'Tahoma', value: 'Tahoma', category: 'Sans' },
  { label: 'Noto Sans', value: 'Noto Sans', category: 'Sans' },
  // ── Serif ──
  { label: 'Georgia', value: 'Georgia', category: 'Serif' },
  { label: 'Playfair Display', value: 'Playfair Display', category: 'Serif' },
  { label: 'Merriweather', value: 'Merriweather', category: 'Serif' },
  { label: 'Lora', value: 'Lora', category: 'Serif' },
  { label: 'EB Garamond', value: 'EB Garamond', category: 'Serif' },
  { label: 'Times New Roman', value: 'Times New Roman', category: 'Serif' },
  { label: 'Cormorant Garamond', value: 'Cormorant Garamond', category: 'Serif' },
  { label: 'DM Serif Display', value: 'DM Serif Display', category: 'Serif' },
  { label: 'Crimson Text', value: 'Crimson Text', category: 'Serif' },
  { label: 'Libre Baskerville', value: 'Libre Baskerville', category: 'Serif' },
  { label: 'Noto Serif', value: 'Noto Serif', category: 'Serif' },
  { label: 'Spectral', value: 'Spectral', category: 'Serif' },
  { label: 'Bitter', value: 'Bitter', category: 'Serif' },
  { label: 'Arvo', value: 'Arvo', category: 'Serif' },
  { label: 'Domine', value: 'Domine', category: 'Serif' },
  // ── Display ──
  { label: 'Oswald', value: 'Oswald', category: 'Display' },
  { label: 'Bebas Neue', value: 'Bebas Neue', category: 'Display' },
  { label: 'Anton', value: 'Anton', category: 'Display' },
  { label: 'Righteous', value: 'Righteous', category: 'Display' },
  { label: 'Abril Fatface', value: 'Abril Fatface', category: 'Display' },
  { label: 'Impact', value: 'Impact', category: 'Display' },
  { label: 'Black Han Sans', value: 'Black Han Sans', category: 'Display' },
  { label: 'Boogaloo', value: 'Boogaloo', category: 'Display' },
  { label: 'Fjalla One', value: 'Fjalla One', category: 'Display' },
  { label: 'Alfa Slab One', value: 'Alfa Slab One', category: 'Display' },
  { label: 'Bangers', value: 'Bangers', category: 'Display' },
  { label: 'Russo One', value: 'Russo One', category: 'Display' },
  { label: 'Permanent Marker', value: 'Permanent Marker', category: 'Display' },
  { label: 'Special Elite', value: 'Special Elite', category: 'Display' },
  { label: 'Yeseva One', value: 'Yeseva One', category: 'Display' },
  { label: 'Crete Round', value: 'Crete Round', category: 'Display' },
  // ── Script ──
  { label: 'Pacifico', value: 'Pacifico', category: 'Script' },
  { label: 'Dancing Script', value: 'Dancing Script', category: 'Script' },
  { label: 'Caveat', value: 'Caveat', category: 'Script' },
  { label: 'Lobster', value: 'Lobster', category: 'Script' },
  { label: 'Satisfy', value: 'Satisfy', category: 'Script' },
  { label: 'Sacramento', value: 'Sacramento', category: 'Script' },
  { label: 'Great Vibes', value: 'Great Vibes', category: 'Script' },
  { label: 'Allura', value: 'Allura', category: 'Script' },
  { label: 'Pinyon Script', value: 'Pinyon Script', category: 'Script' },
  { label: 'Alex Brush', value: 'Alex Brush', category: 'Script' },
  { label: 'Yellowtail', value: 'Yellowtail', category: 'Script' },
  { label: 'Kaushan Script', value: 'Kaushan Script', category: 'Script' },
  { label: 'Cookie', value: 'Cookie', category: 'Script' },
  { label: 'Meddon', value: 'Meddon', category: 'Script' },
  { label: 'Rock Salt', value: 'Rock Salt', category: 'Script' },
  // ── Mono ──
  { label: 'Courier Prime', value: 'Courier Prime', category: 'Mono' },
  { label: 'Space Mono', value: 'Space Mono', category: 'Mono' },
  { label: 'Share Tech Mono', value: 'Share Tech Mono', category: 'Mono' },
  { label: 'Fira Code', value: 'Fira Code', category: 'Mono' },
  { label: 'JetBrains Mono', value: 'JetBrains Mono', category: 'Mono' },
  { label: 'Source Code Pro', value: 'Source Code Pro', category: 'Mono' },
  { label: 'Roboto Mono', value: 'Roboto Mono', category: 'Mono' },
  { label: 'IBM Plex Mono', value: 'IBM Plex Mono', category: 'Mono' },
  { label: 'Inconsolata', value: 'Inconsolata', category: 'Mono' },
  { label: 'Overpass Mono', value: 'Overpass Mono', category: 'Mono' },
];

const FONT_CATEGORIES = ['Sans', 'Serif', 'Display', 'Script', 'Mono'];

// ── Collapsible Section ──────────────────────────────────────────────────────
function Section({ icon, title, accent = false, children }: {
  icon: React.ReactNode; title: string; accent?: boolean; children: React.ReactNode;
}) {
  const [open, setOpen] = useState(true);
  return (
    <div className={`ls-section ${open ? 'open' : ''} ${accent ? 'accent' : ''}`}>
      <button type="button" className="ls-section-head" onClick={() => setOpen(o => !o)}>
        <span className="ls-section-icon">{icon}</span>
        <span className="ls-section-title">{title}</span>
        <ChevronDown size={14} className="ls-section-chevron" />
      </button>
      <div className="ls-section-body">{children}</div>
    </div>
  );
}

export default function LeftSidebar({
  customText, setCustomText, textFont, setTextFont, textSize, setTextSize,
  textColor, setTextColor, onAddText, onLogoUpload, selectedObject, opacity,
  onOpacityChange, onBringFront, onSendBack, onDeleteObject,
  productColorName, setProductColorName, baseColorName, baseColorHex,
  imprintMethod, setImprintMethod, imprintColor, setImprintColor,
  pmsNumber, setPmsNumber, availableImprintMethods, productMaterial,
  placementMode, placeType, setPlaceType, placeText, setPlaceText,
  placeFont, setPlaceFont, placeColor, setPlaceColor,
  onLogo3DUpload, onUndoDecal, onClearDecals, logo3DName,
  removeBgEnabled, setRemoveBgEnabled, isRemovingBg,
  zones, colorVariants = [], activeZoneDecorationMethods = [],
}: Props) {
  const [fontCategory, setFontCategory] = useState('Sans');
  const [fontSearch, setFontSearch] = useState('');
  const [fontPickerOpen, setFontPickerOpen] = useState(false);
  const fontPickerRef = useRef<HTMLDivElement>(null);
  const [showPantonePalette, setShowPantonePalette] = useState(false);
  const [pantoneSearch, setPantoneSearch] = useState('');
  const [pantoneTooltip, setPantoneTooltip] = useState<{ text: string; x: number; y: number } | null>(null);
  const [showCustomColor, setShowCustomColor] = useState(false);
  const pantonePopoverRef = useRef<HTMLDivElement>(null);

  const baseMethodsList = availableImprintMethods.length > 0 ? availableImprintMethods : FALLBACK_METHODS;
  const zoneFilteredMethods = activeZoneDecorationMethods.length > 0
    ? baseMethodsList.filter(m => activeZoneDecorationMethods.includes(m.name)) : [];
  const methodsList = zoneFilteredMethods.length > 0 ? zoneFilteredMethods
    : activeZoneDecorationMethods.length > 0
      ? activeZoneDecorationMethods.map((name, i) => ({ id: i, name, visual_effect: 'standard', supports_color: true } as ImprintMethod))
      : baseMethodsList;

  const selectedColor = useMemo(() => {
    const v = colorVariants.find(c => c.name === productColorName);
    return v
      ? { name: v.name, hex: v.hex_code || '#ffffff' }
      : { name: baseColorName || 'Default', hex: baseColorHex || '#ffffff' };
  }, [baseColorHex, baseColorName, colorVariants, productColorName]);

  const selectedMethod = methodsList.find(m => m.name === imprintMethod);
  const supportsColor = selectedMethod?.supports_color ?? true;
  const selectedPantone = PANTONE_COLORS.find(c => c.name.trim() === pmsNumber.trim());
  const filteredPantoneColors = PANTONE_COLORS.filter(c => c.name.toLowerCase().includes(pantoneSearch.toLowerCase()));
  const allColors = [{
    name: baseColorName?.trim() || 'Default',
    hex_code: baseColorHex || '#ffffff',
    id: 'base',
  }, ...colorVariants];

  useEffect(() => {
    if (!showPantonePalette) return;
    const onOut = (e: MouseEvent) => {
      if (pantonePopoverRef.current && !pantonePopoverRef.current.contains(e.target as Node)) {
        setShowPantonePalette(false); setPantoneTooltip(null);
      }
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setShowPantonePalette(false); setPantoneTooltip(null); } };
    document.addEventListener('mousedown', onOut);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onOut); document.removeEventListener('keydown', onKey); };
  }, [showPantonePalette]);

  useEffect(() => {
    if (!fontPickerOpen) return;
    const onOut = (e: MouseEvent) => {
      if (fontPickerRef.current && !fontPickerRef.current.contains(e.target as Node))
        setFontPickerOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setFontPickerOpen(false); };
    document.addEventListener('mousedown', onOut);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onOut); document.removeEventListener('keydown', onKey); };
  }, [fontPickerOpen]);

  const filteredFonts = fontSearch.trim()
    ? FONT_OPTIONS.filter(f => f.label.toLowerCase().includes(fontSearch.toLowerCase()))
    : FONT_OPTIONS.filter(f => f.category === fontCategory);

  return (
    <aside className="ls-sidebar">

      {/* ══════════ PRODUCT COLOR ══════════ */}
      <Section icon={<Palette size={16} />} title="Product Color">
        <div className="ls-color-grid">
          {allColors.map(color => (
            <button
              key={color.id ?? color.name}
              type="button"
              className={`ls-color-swatch ${productColorName === color.name ? 'active' : ''}`}
              style={{ '--swatch-color': color.hex_code || '#fff' } as any}
              onClick={() => setProductColorName(color.name)}
              title={color.name}
            >
              <span className="ls-swatch-circle" style={{ background: color.hex_code || '#fff' }} />
              <span className="ls-swatch-label">{color.name}</span>
            </button>
          ))}
        </div>
        {productMaterial && (
          <div className="ls-material-tag"><Box size={12} /> {productMaterial}</div>
        )}
      </Section>

      {/* ══════════ DECORATION METHOD ══════════ */}
      <Section icon={<Wand2 size={16} />} title="Decoration Method">
        {/* {activeZoneDecorationMethods.length > 0 && (
          <div className="ls-zone-info">
            Allowed: {activeZoneDecorationMethods.slice(0, 3).join(' · ')}{activeZoneDecorationMethods.length > 3 ? ` +${activeZoneDecorationMethods.length - 3}` : ''}
          </div>
        )} */}
        <div className="ls-method-grid">
          {methodsList.map(m => (
            <button
              key={m.name}
              type="button"
              className={`ls-method-card ${imprintMethod === m.name ? 'active' : ''}`}
              onClick={() => setImprintMethod(m.name)}
            >
              <span className="ls-method-dot" />
              <span>{m.name}</span>
            </button>
          ))}
        </div>

      </Section>

      {/* ══════════ UPLOAD ARTWORK ══════════ */}
      <Section icon={<Upload size={16} />} title="Upload Artwork">
        <label className="ls-toggle-row">
          <div className={`ls-toggle ${removeBgEnabled ? 'on' : ''}`}
            onClick={() => !isRemovingBg && setRemoveBgEnabled(!removeBgEnabled)}>
            <span className="ls-toggle-knob" />
          </div>
          <span>Remove background on upload</span>
        </label>

        <label className={`ls-dropzone ${isRemovingBg ? 'busy' : ''}`} htmlFor="logo-file">
          <div className="ls-dropzone-ring">
            <ImagePlus size={24} />
          </div>
          <strong>{isRemovingBg ? 'Processing…' : 'Click or drag to upload'}</strong>
          <small>PNG · JPG · GIF · PDF · AI · EPS</small>
          <input id="logo-file" type="file" accept={ACCEPTED_IMAGE_TYPES} hidden onChange={onLogoUpload} disabled={isRemovingBg} />
        </label>

        {placementMode && (
          <div className="ls-stamp-panel">
            <p className="ls-subsection-label">3D Stamp Mode</p>
            <div className="ls-seg">
              <button type="button" className={placeType === 'logo' ? 'active' : ''} onClick={() => setPlaceType('logo')}>Logo</button>
              <button type="button" className={placeType === 'text' ? 'active' : ''} onClick={() => setPlaceType('text')}>Text</button>
            </div>
            {placeType === 'logo' ? (
              <label className={`ls-dropzone slim ${isRemovingBg ? 'busy' : ''}`} htmlFor="logo-file-3d">
                <ImagePlus size={16} />
                <span>{isRemovingBg ? 'Processing…' : logo3DName || 'Upload stamp image'}</span>
                <input id="logo-file-3d" type="file" accept={ACCEPTED_IMAGE_TYPES} hidden onChange={onLogo3DUpload} disabled={isRemovingBg} />
              </label>
            ) : (
              <div className="ls-field">
                <label>Stamp Text</label>
                <textarea rows={2} value={placeText} onChange={e => setPlaceText(e.target.value)} placeholder="Type 3D text…" />
                <div className="ls-row2">
                  <select value={placeFont} onChange={e => setPlaceFont(e.target.value)}>
                    {FONT_CATEGORIES.map(cat => (
                      <optgroup key={cat} label={cat}>
                        {FONT_OPTIONS.filter(f => f.category === cat).map(f => (
                          <option key={f.value} value={f.value}>{f.label}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  <input type="color" value={placeColor} onChange={e => setPlaceColor(e.target.value)} className="ls-color-input" />
                </div>
              </div>
            )}
            <div className="ls-row2">
              <button type="button" className="ls-ghost-btn" onClick={onUndoDecal}>Undo</button>
              <button type="button" className="ls-ghost-btn danger" onClick={onClearDecals}>Clear All</button>
            </div>
          </div>
        )}
      </Section>

      {/* ══════════ ADD TEXT ══════════ */}
      <Section icon={<Type size={16} />} title="Add Text">
        <div className="ls-field">
          <label>Your Text</label>
          <textarea rows={3} value={customText} onChange={e => setCustomText(e.target.value)} placeholder="Type your message here…" />
        </div>

        <div className="ls-field">
          <label>Font Style</label>
          <div className="ls-fpicker-wrap" ref={fontPickerRef}>
            {/* Trigger */}
            <button
              type="button"
              className={`ls-fpicker-trigger ${fontPickerOpen ? 'open' : ''}`}
              onClick={() => setFontPickerOpen(o => !o)}
            >
              <span className="ls-fpicker-preview" style={{ fontFamily: textFont || 'Inter' }}>
                {textFont || 'Choose a font'}
              </span>
              <span className="ls-fpicker-sample" style={{ fontFamily: textFont || 'Inter' }}>Aa</span>
              <ChevronDown size={13} className="ls-fpicker-chevron" />
            </button>

            {/* Popover */}
            {fontPickerOpen && (
              <div className="ls-fpicker-popover">
                {/* Search */}
                <div className="ls-fpicker-search">
                  <Search size={12} />
                  <input
                    autoFocus
                    type="text"
                    placeholder="Search fonts…"
                    value={fontSearch}
                    onChange={e => setFontSearch(e.target.value)}
                  />
                  {fontSearch && (
                    <button type="button" onClick={() => setFontSearch('')}><X size={11} /></button>
                  )}
                </div>
                {/* Category pills */}
                {!fontSearch.trim() && (
                  <div className="ls-fpicker-cats">
                    {FONT_CATEGORIES.map(cat => (
                      <button key={cat} type="button"
                        className={`ls-fpicker-cat ${fontCategory === cat ? 'active' : ''}`}
                        onClick={() => setFontCategory(cat)}>{cat}
                      </button>
                    ))}
                  </div>
                )}
                {/* List */}
                <div className="ls-fpicker-list">
                  {filteredFonts.length === 0 && (
                    <div className="ls-fpicker-empty">No fonts match "{fontSearch}"</div>
                  )}
                  {filteredFonts.map(f => (
                    <button
                      key={f.value}
                      type="button"
                      className={`ls-fpicker-item ${textFont === f.value ? 'active' : ''}`}
                      onClick={() => { setTextFont(f.value); setFontPickerOpen(false); setFontSearch(''); }}
                    >
                      <span className="ls-fpicker-item-name" style={{ fontFamily: f.value }}>{f.label}</span>
                      <span className="ls-fpicker-item-sample" style={{ fontFamily: f.value }}>Aa</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Live preview */}
          {textFont && (
            <div className="ls-live-preview" style={{ fontFamily: textFont }}>
              {customText || 'The quick brown fox'}
            </div>
          )}
        </div>

        <div className="ls-row2">
          <div className="ls-field">
            <label>Size</label>
            <div className="ls-stepper">
              <button type="button" onClick={() => setTextSize(Math.max(10, textSize - 2))}>−</button>
              <input type="number" min={10} max={200} value={textSize} onChange={e => setTextSize(Number(e.target.value))} />
              <button type="button" onClick={() => setTextSize(Math.min(200, textSize + 2))}>+</button>
            </div>
          </div>
          <div className="ls-field">
            <label>Color</label>
            <div className="ls-color-pick">
              <input type="color" value={textColor} onChange={e => setTextColor(e.target.value)} className="ls-color-input" />
              <span className="ls-hex-tag">{textColor.toUpperCase()}</span>
            </div>
          </div>
        </div>

        <button type="button" className="ls-primary-btn" onClick={onAddText}>
          <Type size={15} /> Add Text to Canvas
        </button>
      </Section>

      {/* ══════════ IMPRINT COLOR & PMS (shown after Text Editor, enabled only when text exists) ══════════ */}
      {supportsColor && (
        <div
          className="ls-section open"
          style={!customText.trim() ? { opacity: 0.4, pointerEvents: 'none' } : undefined}
        >
          <div className="ls-section-head" style={{ cursor: 'default' }}>
            <span className="ls-section-icon"><Brush size={16} /></span>
            <span className="ls-section-title">Imprint Color &amp; PMS</span>
            {!customText.trim() && (
              <span style={{ fontSize: '10px', color: 'var(--ls-muted, #888)', marginLeft: 'auto', paddingRight: '6px' }}>
                Add text to enable
              </span>
            )}
          </div>
          <div className="ls-section-body">
            <div className="ls-subsection-label"><Brush size={13} /> Imprint Color</div>
            <div className="ls-imprint-row">
              {IMPRINT_SWATCHES.map(sw => (
                <button
                  key={sw.label}
                  type="button"
                  className={`ls-imp-swatch ${imprintColor === sw.label ? 'active' : ''}`}
                  style={{ background: sw.hex }}
                  onClick={() => setImprintColor(sw.label)}
                  title={sw.label}
                />
              ))}
              <button
                type="button"
                className={`ls-imp-swatch custom ${imprintColor === 'Custom' ? 'active' : ''}`}
                onClick={() => { setImprintColor('Custom'); setShowCustomColor(v => !v); }}
                title="Custom"
              >＋</button>
            </div>
            {imprintColor && imprintColor !== 'Custom' && (
              <p className="ls-selected-hint">Color: <strong>{imprintColor}</strong></p>
            )}

            <div className="ls-subsection-label"><Search size={13} /> PMS / Pantone</div>
            <div className="ls-pms-wrap" ref={pantonePopoverRef}>
              <div className="ls-pms-field">
                {selectedPantone
                  ? <span className="ls-pms-dot" style={{ background: selectedPantone.hex }} />
                  : <Search size={12} className="ls-pms-icon" />}
                <input
                  className="ls-pms-input"
                  value={pmsNumber}
                  onChange={e => setPmsNumber(e.target.value)}
                  onFocus={() => setShowPantonePalette(true)}
                  onClick={() => setShowPantonePalette(true)}
                  placeholder="e.g. PANTONE 485 C"
                />
                {pmsNumber && (
                  <button type="button" className="ls-pms-clear" onClick={() => { setPmsNumber(''); setShowPantonePalette(false); }}>
                    <X size={11} />
                  </button>
                )}
              </div>
              {showPantonePalette && (
                <div className="ls-pantone-popover">
                  <div className="ls-pantone-header">
                    <span>PANTONE Solid Coated</span>
                    <button type="button" onClick={() => setShowPantonePalette(false)}><X size={13} /></button>
                  </div>
                  <div className="ls-pantone-search">
                    <Search size={12} />
                    <input type="text" placeholder="Search…" value={pantoneSearch}
                      onChange={e => setPantoneSearch(e.target.value)} autoFocus />
                  </div>
                  <div className="ls-pantone-grid">
                    {filteredPantoneColors.map(color => (
                      <button
                        key={color.name} type="button"
                        className={`ls-pantone-chip ${pmsNumber.trim() === color.name.trim() ? 'sel' : ''}`}
                        style={{ background: color.hex }}
                        onMouseEnter={e => {
                          const r = e.currentTarget.getBoundingClientRect();
                          setPantoneTooltip({ text: color.name.trim(), x: r.left + r.width / 2, y: r.top });
                        }}
                        onMouseLeave={() => setPantoneTooltip(null)}
                        onClick={() => { setPmsNumber(color.name.trim()); setPantoneSearch(''); setPantoneTooltip(null); setShowPantonePalette(false); }}
                        aria-label={color.name.trim()}
                      />
                    ))}
                    {filteredPantoneColors.length === 0 && <div className="ls-pantone-empty">No results</div>}
                  </div>
                </div>
              )}
              {pantoneTooltip && showPantonePalette && (
                <div className="studio-pantone-tooltip" style={{ left: pantoneTooltip.x, top: pantoneTooltip.y - 6 }}>
                  {pantoneTooltip.text}
                </div>
              )}
            </div>
          </div>
        </div>
      )}


    </aside>
  );
}
