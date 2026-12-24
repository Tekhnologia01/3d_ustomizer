// import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
// import './ProductCustomizer.css';
// import * as THREE from 'three';
// import type { Product, DesignZone } from '../types';
// import type { ShapeType } from '../utils/threeBuilders';
// import { getProductBaseColorHex } from '../utils/threeBuilders';
// import { warpCylinder, renderTextToCanvas } from '../utils/canvasUtils';
// import { preloadProductImages } from '../utils/productImages';
// import { FabricImage } from 'fabric';
// import FabricCanvas2D, { type FabricCanvasHandle } from './FabricCanvas2D';
// import LeftSidebar from './LeftSidebar';
// import RightSidebar from './RightSidebar';
// import type { ThreeSceneRef } from './ThreeViewport';
// import ThreeViewport from './ThreeViewport';
// import CustomerAuthModal from './CustomerAuthModal';
// import DesignHistoryDrawer, { type SavedDesignSummary, type SaveStatus } from './DesignHistoryDrawer';
// import { removeBackground } from '@imgly/background-removal';
// import { normaliseToImage } from '../utils/vectorToImage';
// import { AlertCircle, CheckCircle2, Download, Eye, EyeOff, Film, History, LayoutGrid, Layers, Loader2, Play, RefreshCw, Sparkles, Undo2, Redo2, Mail, ChevronDown, LogOut } from 'lucide-react';
// import { generateProductSpecSheet } from '../utils/pdfGenerator';
// import { DecalGeometry } from 'three/examples/jsm/geometries/DecalGeometry.js';
// import { resolveMediaUrl } from '../utils/apiConfig';
// import {
//   clearCustomerSession,
//   customerApiFetch,
//   getCustomerId,
//   getCustomerSession,
//   type CustomerSession,
// } from '../utils/customerAuth';
// import { createDecorationSimulation, getDecorationEffect } from '../utils/embroideryPreview';

// export interface CustomizationData {
//   snapshotDataUrl: string;
//   pdfDataUrl: string | null;
//   colorName: string;
//   colorHex: string;
//   imprintMethod: string;
//   imprintColor: string;
//   pmsNumber: string;
//   // quantity: number;
// }

// interface Props {
//   product: Product;
//   zones: DesignZone[];
//   onBack: () => void;
//   showToast: (msg: string) => void;
//   isEmbed?: boolean;
//   clientName?: string;
//   onFinishDesign?: (data: CustomizationData) => void;
//   presentationProducts?: Product[];
//   onPresentationProductChange?: (product: Product) => void;
// }

// interface CustomerVideoJob {
//   id: number;
//   product_id: number;
//   product_name: string;
//   color_name: string;
//   status: 'generating' | 'completed' | 'failed';
//   video_url: string | null;
//   error: string | null;
//   created_at: string;
// }

// const CUSTOMER_VIDEO_SIDES = ['front', 'back', 'left', 'right', 'top'] as const;

// function canvasToPngBlob(source: HTMLCanvasElement): Promise<Blob> {
//   const canvas = document.createElement('canvas');
//   canvas.width = 1536;
//   canvas.height = 1536;
//   const context = canvas.getContext('2d');
//   if (!context) return Promise.reject(new Error('Could not prepare the design image.'));
//   context.drawImage(source, 0, 0, canvas.width, canvas.height);
//   return new Promise((resolve, reject) => {
//     canvas.toBlob(blob => {
//       if (blob) resolve(blob);
//       else reject(new Error('Could not export the design image.'));
//     }, 'image/png');
//   });
// }

// function blobToDataUrl(blob: Blob): Promise<string> {
//   return new Promise((resolve, reject) => {
//     const reader = new FileReader();
//     reader.onload = () => {
//       if (typeof reader.result === 'string') resolve(reader.result);
//       else reject(new Error('Could not read the processed image.'));
//     };
//     reader.onerror = () => reject(new Error('Could not read the processed image.'));
//     reader.readAsDataURL(blob);
//   });
// }

// async function removeImageBackground(source: Blob): Promise<Blob> {
//   return removeBackground(source, { model: 'medium' });
// }

// async function getFabricImageBlob(image: any): Promise<Blob> {
//   if (typeof image?._sourceDataUrl === 'string') {
//     const response = await fetch(image._sourceDataUrl);
//     if (!response.ok) throw new Error('Could not read the selected image.');
//     return response.blob();
//   }

//   const element = image?.getElement?.() ?? image?._originalElement;
//   if (!(element instanceof HTMLImageElement) && !(element instanceof HTMLCanvasElement)) {
//     throw new Error('Could not read the selected image.');
//   }

//   const canvas = document.createElement('canvas');
//   canvas.width = element instanceof HTMLImageElement ? element.naturalWidth : element.width;
//   canvas.height = element instanceof HTMLImageElement ? element.naturalHeight : element.height;
//   const context = canvas.getContext('2d');
//   if (!context || canvas.width === 0 || canvas.height === 0) {
//     throw new Error('Could not prepare the selected image.');
//   }
//   context.drawImage(element, 0, 0);

//   return new Promise((resolve, reject) => {
//     canvas.toBlob(blob => {
//       if (blob) resolve(blob);
//       else reject(new Error('Could not read the selected image.'));
//     }, 'image/png');
//   });
// }

// function hasVisibleArtwork(source: HTMLCanvasElement): boolean {
//   const sample = document.createElement('canvas');
//   sample.width = 32;
//   sample.height = 32;
//   const context = sample.getContext('2d');
//   if (!context) return false;
//   context.drawImage(source, 0, 0, sample.width, sample.height);
//   const pixels = context.getImageData(0, 0, sample.width, sample.height).data;
//   for (let index = 3; index < pixels.length; index += 4) {
//     if (pixels[index] > 8) return true;
//   }
//   return false;
// }

// function createCompactThumbnail(sourceDataUrl: string | null | undefined): Promise<string | null> {
//   if (!sourceDataUrl) return Promise.resolve(null);
//   return new Promise(resolve => {
//     const img = new Image();
//     img.onload = () => {
//       const maxDim = 320;
//       const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
//       const canvas = document.createElement('canvas');
//       canvas.width = Math.max(1, Math.round((img.naturalWidth || 320) * scale));
//       canvas.height = Math.max(1, Math.round((img.naturalHeight || 320) * scale));
//       const ctx = canvas.getContext('2d');
//       if (!ctx) { resolve(null); return; }
//       ctx.fillStyle = '#ffffff';
//       ctx.fillRect(0, 0, canvas.width, canvas.height);
//       ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
//       resolve(canvas.toDataURL('image/jpeg', 0.78));
//     };
//     img.onerror = () => resolve(null);
//     img.src = sourceDataUrl;
//   });
// }

// const SIDE_ROTATIONS: Record<string, { x: number; y: number; z: number }> = {
//   front: { x: 0, y: 0, z: 0 },
//   back: { x: 0, y: Math.PI, z: 0 },
//   left: { x: 0, y: Math.PI / 2, z: 0 },
//   right: { x: 0, y: -Math.PI / 2, z: 0 },
//   top: { x: Math.PI / 2, y: 0, z: 0 },
// };

// // ── Zone overlay helper (draws dashed zone boundary on any canvas) ────────────────
// function drawZoneOverlay(
//   ctx: CanvasRenderingContext2D,
//   zones: DesignZone[],
//   side: string,
//   W: number,
//   H: number
// ) {
//   zones.filter(z => z.side === side).forEach((z) => {
//     const px = (z.x_percent / 100) * W;
//     const py = (z.y_percent / 100) * H;
//     const pw = (z.width_percent / 100) * W;
//     const ph = (z.height_percent / 100) * H;

//     ctx.save();
//     ctx.translate(px + pw / 2, py + ph / 2);
//     ctx.rotate(((z.angle ?? 0) * Math.PI) / 180);

//     // Vibrant solid semi-opaque cyan/blue fill
//     ctx.fillStyle = 'rgba(14, 165, 233, 0.45)';
//     ctx.fillRect(-pw / 2, -ph / 2, pw, ph);

//     // Thick solid border around zone
//     ctx.setLineDash([]);
//     ctx.strokeStyle = '#0284c7';
//     ctx.lineWidth = 6;
//     ctx.strokeRect(-pw / 2, -ph / 2, pw, ph);

//     // Bold corner brackets
//     const cs = Math.max(16, Math.min(40, Math.min(pw, ph) * 0.20));
//     const hw = pw / 2;
//     const hh = ph / 2;

//     ctx.beginPath();
//     // Top-left
//     ctx.moveTo(-hw, -hh + cs); ctx.lineTo(-hw, -hh); ctx.lineTo(-hw + cs, -hh);
//     // Top-right
//     ctx.moveTo(hw - cs, -hh); ctx.lineTo(hw, -hh); ctx.lineTo(hw, -hh + cs);
//     // Bottom-right
//     ctx.moveTo(hw, hh - cs); ctx.lineTo(hw, hh); ctx.lineTo(hw - cs, hh);
//     // Bottom-left
//     ctx.moveTo(-hw + cs, hh); ctx.lineTo(-hw, hh); ctx.lineTo(-hw, hh - cs);

//     ctx.strokeStyle = '#ffffff';
//     ctx.lineWidth = 10;
//     ctx.stroke();

//     ctx.strokeStyle = '#0369a1';
//     ctx.lineWidth = 6;
//     ctx.stroke();

//     // Center text badge: "IMPRINT ZONE"
//     ctx.fillStyle = '#ffffff';
//     ctx.font = 'bold 22px sans-serif';
//     ctx.textAlign = 'center';
//     ctx.textBaseline = 'middle';
//     ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
//     ctx.shadowBlur = 6;
//     ctx.fillText('IMPRINT ZONE', 0, 0);

//     ctx.restore();
//   });
// }

// /** Returns the display key used for side-tab matching for a zone: its name if set, else its physical side. */
// function zoneKey(z: DesignZone): string {
//   return (z.name && z.name.trim()) ? z.name.trim() : z.side;
// }

// export default function ProductCustomizer({
//   product,
//   zones,
//   onBack,
//   showToast,
//   isEmbed = false,
//   clientName,
//   onFinishDesign,
//   presentationProducts,
//   onPresentationProductChange,
// }: Props) {
//   // ── Side state ──────────────────────────────────────────────────────────────
//   const getDefaultTab = () => {
//     const firstZone = zones[0];
//     if (!firstZone) return 'front';
//     return (firstZone.name && firstZone.name.trim()) ? firstZone.name.trim() : firstZone.side;
//   };
//   const [currentSide, setCurrentSide] = useState<string>(getDefaultTab);
//   const [logoZone, setLogoZone] = useState<DesignZone | null>(null);
//   const [textZone, setTextZone] = useState<DesignZone | null>(null);
//   // Which specific zone the user wants to target when multiple zones exist on a side
//   const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);

//   // ── Text controls ───────────────────────────────────────────────────────────
//   const [customText, setCustomText] = useState('');
//   const [textFont, setTextFont] = useState('Inter');
//   const [textSize, setTextSize] = useState(28);
//   const [textColor, setTextColor] = useState('#ffffff');
//   const [textBold, setTextBold] = useState(false);
//   const [textItalic, setTextItalic] = useState(false);

//   // ── Selection state ──────────────────────────────────────────────────────────
//   const [selectedObject, setSelectedObject] = useState<any>(null);
//   const [opacity, setOpacity] = useState(100);
//   // const [quantity, setQuantity] = useState(50);
//   const [layers, setLayers] = useState<{ id: string; name: string; type: string; isSelected: boolean }[]>([]);

//   // ── Imprint / Option states ──────────────────────────────────────────────────
//   const [productColorName, setProductColorName] = useState(product.color_variants?.[0]?.name || product.color_name || 'Default');
//   const [imprintLocationCount, setImprintLocationCount] = useState(2);
//   const [imprintLocations, setImprintLocations] = useState<Record<string, string>>({
//     'Location 1': 'Standard/Front',
//     'Location 2': 'Back',
//     'Location 3': 'Wraparound',
//     'Location 4': 'Top',
//   });
//   const [imprintMethod, setImprintMethod] = useState(() => {
//     return (product.imprint_methods && product.imprint_methods.length > 0)
//       ? product.imprint_methods[0].name
//       : 'Pad Printing';
//   });
//   const [imprintColor, setImprintColor] = useState('');
//   const [pmsNumber, setPmsNumber] = useState('');
//   const [showImprintArea, setShowImprintArea] = useState(true);

//   // ── Download menu state ─────────────────────────────────────────────────────
//   const [showDownloadMenu, setShowDownloadMenu] = useState(false);
//   const downloadMenuRef = useRef<HTMLDivElement>(null);

//   // Close the download menu when clicking outside it
//   useEffect(() => {
//     if (!showDownloadMenu) return;
//     const onDown = (e: MouseEvent) => {
//       if (downloadMenuRef.current && !downloadMenuRef.current.contains(e.target as Node)) {
//         setShowDownloadMenu(false);
//       }
//     };
//     window.addEventListener('mousedown', onDown);
//     return () => window.removeEventListener('mousedown', onDown);
//   }, [showDownloadMenu]);

//   const PRODUCT_COLORS: Record<string, string> = {
//     'Blue': '#2563eb',
//     'Navy': '#17324d',
//     'Red': '#dc2626',
//     'Black': '#111827',
//     'Green': '#15803d',
//     'White': '#ffffff',
//     'Silver': '#9ca3af',
//     'Yellow': '#fbbf24',
//     'Orange': '#f97316',
//     'Teal': '#0f9f91',
//     'Violet': '#7c3aed',
//     'Pink': '#ec4899',
//   };

//   const activeColorVariant = useMemo(
//     () => product.color_variants?.find(color => color.name === productColorName) || null,
//     [product.color_variants, productColorName]
//   );

//   useEffect(() => {
//     setProductColorName(product.color_variants?.[0]?.name || product.color_name || 'Default');
//   }, [product.id, product.color_name, product.color_variants]);
//   const displayProduct = useMemo(() => activeColorVariant ? ({
//     ...product,
//     image_url: activeColorVariant.image_url || product.image_url,
//     back_image_url: activeColorVariant.back_image_url || product.back_image_url,
//     left_image_url: activeColorVariant.left_image_url || product.left_image_url,
//     right_image_url: activeColorVariant.right_image_url || product.right_image_url,
//     top_image_url: activeColorVariant.top_image_url || product.top_image_url,
//     model_3d_url: activeColorVariant.model_3d_url || product.model_3d_url,
//     tripo_model_url: activeColorVariant.tripo_model_url || product.tripo_model_url,
//     gemini_video_url: activeColorVariant.gemini_video_url || product.gemini_video_url,
//     gemini_video_status: activeColorVariant.gemini_video_status || product.gemini_video_status,
//     gemini_video_error: activeColorVariant.gemini_video_error || product.gemini_video_error,
//   }) : product, [product, activeColorVariant]);

//   const handleProductColorChange = (colorName: string) => {
//     setProductColorName(colorName);
//     const hex = product.color_variants?.find(color => color.name === colorName)?.hex_code
//       || (colorName === product.color_name ? product.color_hex : undefined)
//       || PRODUCT_COLORS[colorName];
//     if (hex) {
//       setDominantColor(hex);
//     }
//   };

//   // ── 3D Placement controls ───────────────────────────────────────────────────

//   const [placementMode, setPlacementMode] = useState(false);
//   const [placeType, setPlaceType] = useState<'logo' | 'text'>('logo');
//   const [placeText, setPlaceText] = useState('');
//   const [placeFont, setPlaceFont] = useState('Inter');
//   const [placeColor, setPlaceColor] = useState('#ffffff');
//   const [placeSize, setPlaceSize] = useState(120);
//   const [placeRotation, setPlaceRotation] = useState(0);
//   const [placeOpacity, setPlaceOpacity] = useState(100);
//   const [logo3DName, setLogo3DName] = useState('');
//   const [pendingLogoImg, setPendingLogoImg] = useState<HTMLImageElement | null>(null);

//   // ── View mode state ─────────────────────────────────────────────────────────
//   const [viewMode, setViewMode] = useState<'2d' | '3d' | 'video'>('2d');
//   const [videoStatus, setVideoStatus] = useState(product.gemini_video_status ?? null);
//   const [videoUrl, setVideoUrl] = useState(product.gemini_video_url ?? null);
//   const [videoError, setVideoError] = useState(product.gemini_video_error ?? null);
//   const [showVideoGenerationConfirm, setShowVideoGenerationConfirm] = useState(false);
//   const [videoGenerationColorName, setVideoGenerationColorName] = useState<string | null>(null);
//   const [startingVideoGeneration, setStartingVideoGeneration] = useState(false);
//   const [customerSession, setCustomerSession] = useState<CustomerSession | null>(getCustomerSession);
//   const [customerVideoJobs, setCustomerVideoJobs] = useState<CustomerVideoJob[]>([]);
//   const [customerVideosLoaded, setCustomerVideosLoaded] = useState(false);
//   const [selectedCustomerVideoId, setSelectedCustomerVideoId] = useState<number | null>(null);
//   const [showCustomerAuth, setShowCustomerAuth] = useState(false);
//   const [pendingCustomerAction, setPendingCustomerAction] = useState<'finish' | 'video' | null>(null);
//   const requiresInitialCustomerAuth = isEmbed && !customerSession && Boolean(product.embed_token);
//   const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);
//   const [savedAutosave, setSavedAutosave] = useState<SavedDesignSummary | null>(null);
//   const [savedSnapshots, setSavedSnapshots] = useState<SavedDesignSummary[]>([]);
//   const [designsLoading, setDesignsLoading] = useState(false);
//   const [designsLoaded, setDesignsLoaded] = useState(false);
//   const [designSaveStatus, setDesignSaveStatus] = useState<SaveStatus>('idle');
//   const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
//   const [restoringDesignId, setRestoringDesignId] = useState<number | null>(null);
//   const [savingSnapshot, setSavingSnapshot] = useState(false);
//   const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
//   const isRestoringDesignRef = useRef(false);
//   const hasAutoRestoredRef = useRef(false);
//   const lastSavedSignatureRef = useRef<string>('');
//   const pendingRestoreSideRef = useRef<{ side: string; objects: any[] } | null>(null);
//   const videoColorOptions = useMemo(() => {
//     const names = [
//       product.color_name?.trim() || 'Default',
//       ...(product.color_variants || []).map(color => color.name.trim()),
//     ];
//     return [...new Set(names.filter(Boolean))];
//   }, [product.color_name, product.color_variants]);
//   const activeColorName = productColorName || 'Default';
//   const currentColorCustomerVideos = customerVideoJobs.filter(
//     job => job.color_name === activeColorName
//   );
//   const latestCustomerVideo = currentColorCustomerVideos[0] ?? null;
//   const selectedCustomerVideo = currentColorCustomerVideos.find(job => job.id === selectedCustomerVideoId)
//     || latestCustomerVideo;
//   const canUse3DView = product.allow_3d_view !== false;
//   const canUseVideoView = product.allow_video_view !== false;

//   const getColorHex = (colorName: string) => {
//     const variant = product.color_variants?.find(color => color.name === colorName);
//     return variant?.hex_code
//       || (colorName === (product.color_name?.trim() || 'Default') ? product.color_hex : undefined)
//       || PRODUCT_COLORS[colorName]
//       || (colorName === productColorName ? dominantColor : null)
//       || '#cbd5e1';
//   };

//   const getColorThumbnail = (colorName: string) => {
//     const variant = product.color_variants?.find(color => color.name === colorName);
//     const isBaseColor = colorName === (product.color_name?.trim() || 'Default');
//     const url = variant?.image_url || (isBaseColor ? product.image_url : null);
//     return url ? resolveMediaUrl(url) : '';
//   };

//   const hasVideoSourcesForColor = (colorName: string) => {
//     const variant = product.color_variants?.find(color => color.name === colorName);
//     const hasVariantImages = [
//       variant?.image_url,
//       variant?.back_image_url,
//       variant?.left_image_url,
//       variant?.right_image_url,
//       variant?.top_image_url,
//     ].some(Boolean);
//     const isBaseColor = colorName === (product.color_name?.trim() || 'Default');
//     const hasBaseImages = [
//       product.image_url,
//       product.back_image_url,
//       product.left_image_url,
//       product.right_image_url,
//       product.top_image_url,
//     ].some(Boolean);
//     return hasVariantImages || ((!variant || isBaseColor) && hasBaseImages);
//   };
//   const getColorVideoInfo = (colorName: string) => {
//     const variant = product.color_variants?.find(color => color.name === colorName);
//     const isBaseColor = colorName === (product.color_name?.trim() || 'Default');
//     const customerJob = customerVideoJobs.find(job => job.color_name === colorName) ?? null;
//     const baseVideoUrl = variant
//       ? (variant.gemini_video_url || (isBaseColor ? product.gemini_video_url : null) || null)
//       : (isBaseColor ? (videoUrl || product.gemini_video_url || null) : null);
//     const baseVideoStatus = variant
//       ? (variant.gemini_video_status || (isBaseColor ? product.gemini_video_status : null) || null)
//       : (isBaseColor ? (videoStatus || product.gemini_video_status || null) : null);
//     const baseVideoError = variant
//       ? (variant.gemini_video_error || (isBaseColor ? product.gemini_video_error : null) || null)
//       : (isBaseColor ? (videoError || product.gemini_video_error || null) : null);
//     const hasSources = hasVideoSourcesForColor(colorName);

//     if (isEmbed && customerJob) {
//       const hasFallback = Boolean(baseVideoUrl);
//       return {
//         colorName,
//         customerJob,
//         hasSources,
//         videoUrl: customerJob.video_url || baseVideoUrl,
//         status: customerJob.status,
//         error: customerJob.error,
//         isPersonalized: Boolean(customerJob.video_url),
//         hasActiveOrCompleted: customerJob.status === 'generating' || customerJob.status === 'completed',
//         canGenerate: hasSources && Boolean(product.embed_token) && customerJob.status === 'failed',
//         hasReadyVideo: Boolean(customerJob.video_url || hasFallback),
//       };
//     }

//     return {
//       colorName,
//       customerJob: null,
//       hasSources,
//       videoUrl: baseVideoUrl,
//       status: baseVideoStatus,
//       error: baseVideoError,
//       isPersonalized: false,
//       hasActiveOrCompleted: false,
//       canGenerate: isEmbed && hasSources && Boolean(product.embed_token),
//       hasReadyVideo: Boolean(baseVideoUrl),
//     };
//   };
//   const colorVideoEntries = videoColorOptions.map(getColorVideoInfo);
//   const readyVideosCount = colorVideoEntries.filter(entry => entry.hasReadyVideo).length;
//   const generatingVideosCount = colorVideoEntries.filter(entry => entry.status === 'generating').length;
//   const hasVideoSources = hasVideoSourcesForColor(activeColorName);
//   const hasActiveOrCompletedCustomerVideo = currentColorCustomerVideos.some(
//     job => job.status === 'generating' || job.status === 'completed'
//   );
//   const confirmColorName = videoGenerationColorName || activeColorName;
//   const confirmColorHex = getColorHex(confirmColorName);
//   const confirmColorThumbnail = getColorThumbnail(confirmColorName);

//   useEffect(() => {
//     if ((viewMode === '3d' && !canUse3DView) || (viewMode === 'video' && !canUseVideoView)) {
//       setViewMode('2d');
//     }
//   }, [canUse3DView, canUseVideoView, viewMode]);

//   const requireCustomerSession = (action: 'finish' | 'video') => {
//     if (!isEmbed || customerSession) return true;
//     if (!product.embed_token) {
//       showToast('Customer sign in is unavailable for this product.');
//       return false;
//     }
//     setPendingCustomerAction(action);
//     setShowCustomerAuth(true);
//     return false;
//   };

//   useEffect(() => {
//     const handleExpiredSession = () => setCustomerSession(null);
//     window.addEventListener('customer-auth-expired', handleExpiredSession);
//     return () => window.removeEventListener('customer-auth-expired', handleExpiredSession);
//   }, []);

//   useEffect(() => {
//     if (!isEmbed || !canUseVideoView || !customerSession || !product.embed_token) {
//       setCustomerVideoJobs([]);
//       setCustomerVideosLoaded(false);
//       return;
//     }

//     let active = true;
//     setCustomerVideosLoaded(false);
//     const url = `/api/embed/products/${product.id}/customer/videos/list/?embed_token=${encodeURIComponent(product.embed_token)}`;
//     void customerApiFetch(url)
//       .then(async response => {
//         const data = await response.json();
//         if (!response.ok) throw new Error(data.error || 'Could not load your videos.');
//         if (active) {
//           setCustomerVideoJobs(data.videos || []);
//           setCustomerVideosLoaded(true);
//         }
//       })
//       .catch(error => {
//         if (active) {
//           console.error('Could not load customer videos:', error);
//           showToast('Could not load your video history.');
//           setCustomerVideosLoaded(true);
//         }
//       });

//     return () => { active = false; };
//   }, [canUseVideoView, customerSession, isEmbed, product.embed_token, product.id]);

//   useEffect(() => {
//     const generatingJobs = customerVideoJobs.filter(job => job.status === 'generating');
//     if (!isEmbed || !canUseVideoView || !customerSession || !product.embed_token || generatingJobs.length === 0) return;

//     let active = true;
//     const timeouts = new Set<ReturnType<typeof setTimeout>>();
//     const schedulePoll = (job: CustomerVideoJob, delay: number) => {
//       const timeout = setTimeout(() => {
//         timeouts.delete(timeout);
//         void poll(job);
//       }, delay);
//       timeouts.add(timeout);
//     };
//     const poll = async (job: CustomerVideoJob) => {
//       try {
//         const response = await customerApiFetch(
//           `/api/embed/products/${product.id}/customer/videos/${job.id}/?embed_token=${encodeURIComponent(product.embed_token!)}`
//         );
//         const data = await response.json();
//         if (!response.ok) throw new Error(data.error || 'Could not check video status.');
//         if (!active) return;
//         if (data.status === 'generating') {
//           schedulePoll(job, 5000);
//         } else {
//           setCustomerVideoJobs(jobs => jobs.map(existingJob => existingJob.id === data.id ? data : existingJob));
//         }
//       } catch (error) {
//         if (active) {
//           console.error('Could not check customer video status:', error);
//           schedulePoll(job, 10000);
//         }
//       }
//     };

//     generatingJobs.forEach(job => { void poll(job); });
//     return () => {
//       active = false;
//       timeouts.forEach(timeout => clearTimeout(timeout));
//     };
//   }, [canUseVideoView, customerSession, customerVideoJobs, isEmbed, product.embed_token, product.id]);

//   const requestCustomerVideo = async () => {
//     const embedToken = product.embed_token;
//     if (!embedToken || !canUseVideoView || startingVideoGeneration) return;
//     if (!requireCustomerSession('video')) return;
//     const colorName = videoGenerationColorName || productColorName || 'Default';
//     setStartingVideoGeneration(true);
//     try {
//       fabricHandle2DRef.current?.cacheCurrentSide();
//       const designViews = new Map<string, HTMLCanvasElement>();
//       Object.entries(sideThumbnails3DRef.current).forEach(([view, image]) => {
//         const physicalSide = zones.find(zone => zoneKey(zone) === view)?.side || view;
//         if (
//           CUSTOMER_VIDEO_SIDES.includes(physicalSide as typeof CUSTOMER_VIDEO_SIDES[number])
//           && image.complete
//           && image.naturalWidth > 0
//         ) {
//           const overlay = document.createElement('canvas');
//           overlay.width = image.naturalWidth;
//           overlay.height = image.naturalHeight;
//           overlay.getContext('2d')?.drawImage(image, 0, 0);
//           if (hasVisibleArtwork(overlay)) designViews.set(physicalSide, overlay);
//         }
//       });

//       const currentPhysicalSide = zones.find(zone => zoneKey(zone) === currentSide)?.side || currentSide;
//       const currentOverlay = fabricHandle2DRef.current?.getDesignOnlyCanvas(true);
//       if (
//         currentOverlay
//         && CUSTOMER_VIDEO_SIDES.includes(currentPhysicalSide as typeof CUSTOMER_VIDEO_SIDES[number])
//         && hasVisibleArtwork(currentOverlay)
//       ) {
//         designViews.set(currentPhysicalSide, currentOverlay);
//       }

//       const formData = new FormData();
//       formData.append('embed_token', embedToken);
//       formData.append('color_name', colorName);
//       await Promise.all(Array.from(designViews.entries()).map(async ([side, canvas]) => {
//         formData.append(`view_${side}`, await canvasToPngBlob(canvas), `${side}-design.png`);
//       }));

//       const response = await customerApiFetch(`/api/embed/products/${product.id}/customer/videos/`, {
//         method: 'POST',
//         body: formData,
//       });
//       const data = await response.json();
//       if (!response.ok) {
//         throw new Error(data.error || 'Could not request your personalized video.');
//       }

//       setCustomerVideoJobs(jobs => [{
//         id: data.id,
//         product_id: product.id,
//         product_name: product.name,
//         color_name: colorName,
//         status: data.status,
//         video_url: null,
//         error: null,
//         created_at: data.created_at,
//       }, ...jobs.filter(job => job.id !== data.id)]);
//       handleProductColorChange(colorName);
//       setSelectedCustomerVideoId(data.id);
//       setShowVideoGenerationConfirm(false);
//       setVideoGenerationColorName(null);
//       showToast(`Your ${colorName} video is generating.`);
//     } catch (error) {
//       showToast(error instanceof Error ? error.message : 'Could not request your personalized video.');
//     } finally {
//       setStartingVideoGeneration(false);
//     }
//   };

//   const beginCustomerVideoGeneration = (colorName: string) => {
//     handleProductColorChange(colorName);
//     setVideoGenerationColorName(colorName);
//     if (!requireCustomerSession('video')) return;
//     setShowVideoGenerationConfirm(true);
//   };

//   const closeVideoGenerationConfirm = () => {
//     setShowVideoGenerationConfirm(false);
//     setVideoGenerationColorName(null);
//   };


//   // ── Background Removal state ────────────────────────────────────────────────
//   const [removeBgEnabled, setRemoveBgEnabled] = useState(false);
//   const [isRemovingBg, setIsRemovingBg] = useState(false);

//   // ── Preloaded images ────────────────────────────────────────────────────────
//   const [imagesReady, setImagesReady] = useState(false);
//   const [dominantColor, setDominantColor] = useState<string | null>(null);
//   const [preloadedImages, setPreloadedImages] = useState<Record<string, HTMLImageElement>>({});

//   // ── Shared data refs ────────────────────────────────────────────────────────
//   const preloadedImagesRef = useRef<Record<string, HTMLImageElement>>({});
//   const sideObjects2DRef = useRef<Record<string, any[]>>({});
//   const sideThumbnails2DRef = useRef<Record<string, HTMLImageElement>>({});
//   const sideObjects3DRef = useRef<Record<string, any[]>>({});
//   const sideThumbnails3DRef = useRef<Record<string, HTMLImageElement>>({});
//   const texturesRef = useRef<Record<string, THREE.CanvasTexture>>({});
//   const cylinderCanvasRef = useRef<HTMLCanvasElement | null>(null);
//   const shapeTypeRef = useRef<ShapeType>('flat');
//   const isUpdating3DRef = useRef(false);
//   const canvasRenderDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

//   // ── Component refs ──────────────────────────────────────────────────────────
//   const fabricHandle2DRef = useRef<FabricCanvasHandle>(null);
//   const fabricHandle3DRef = useRef<FabricCanvasHandle>(null);
//   const threeSceneRef = useRef<ThreeSceneRef | null>(null);
//   const requestRenderRef = useRef<(() => void) | null>(null);

//   // Helper to get the correct active fabric handle based on view mode (always use 2D canvas as source of truth)
//   const getActiveFabricHandle = () => fabricHandle2DRef.current;

//   // ── Cylinder canvas helper ──────────────────────────────────────────────────
//   const getCylinderCanvas = (): HTMLCanvasElement => {
//     if (!cylinderCanvasRef.current) {
//       const c = document.createElement('canvas');
//       // 1024×512 instead of 2048×1024 — quarter the GPU texture memory and
//       // upload time. Zone overlays and logos are still crisp at this resolution.
//       c.width = 1024;
//       c.height = 512;
//       cylinderCanvasRef.current = c;
//     }
//     return cylinderCanvasRef.current;
//   };

//   // ── Preload product images and extract color ────────────────────────────────
//   React.useEffect(() => {
//     setImagesReady(false);
//     preloadedImagesRef.current = {};

//     preloadProductImages(displayProduct).then(({ images, dominantColor: color }) => {
//       preloadedImagesRef.current = images;
//       setPreloadedImages(images);
//       setDominantColor(color);
//       setImagesReady(true);
//     });

//   }, [displayProduct]);

//   // ── Global Toast Listener ───────────────────────────────────────────────────
//   useEffect(() => {
//     const handleToast = (e: any) => {
//       if (e.detail) showToast(e.detail);
//     };
//     window.addEventListener('toast-msg', handleToast);
//     return () => window.removeEventListener('toast-msg', handleToast);
//   }, [showToast]);

//   // ── Undo / Redo state (driven by FabricCanvas2D history callback) ────────────
//   const [canUndo, setCanUndo] = useState(false);
//   const [canRedo, setCanRedo] = useState(false);

//   const handleHistoryChange = useCallback((u: boolean, r: boolean) => {
//     setCanUndo(u);
//     setCanRedo(r);
//   }, []);

//   // Keyboard shortcuts: Ctrl+Z = undo, Ctrl+Y / Ctrl+Shift+Z = redo
//   useEffect(() => {
//     if (requiresInitialCustomerAuth) return;
//     const onKey = (e: KeyboardEvent) => {
//       const ctrl = e.ctrlKey || e.metaKey;
//       if (!ctrl) return;
//       if (e.key === 'z' && !e.shiftKey) {
//         e.preventDefault();
//         fabricHandle2DRef.current?.undo();
//       } else if (e.key === 'y' || (e.key === 'z' && e.shiftKey)) {
//         e.preventDefault();
//         fabricHandle2DRef.current?.redo();
//       }
//     };
//     window.addEventListener('keydown', onKey);
//     return () => window.removeEventListener('keydown', onKey);
//   }, [requiresInitialCustomerAuth]);


//   // Fingerprint of the last design canvas used to build decals – avoid rebuilding if nothing changed
//   const lastDecalHashRef = useRef<string>('');

//   const update3DTextures = useCallback(() => {
//     if (isUpdating3DRef.current) return;
//     const ref = threeSceneRef.current;
//     if (!ref) return;
//     isUpdating3DRef.current = true;

//     try {
//       const designCanvas = fabricHandle2DRef.current?.getDesignOnlyCanvas(true);
//       const decorationEffect = getDecorationEffect(imprintMethod);
//       const hasRelief = decorationEffect !== 'standard';
//       const reliefScale =
//         decorationEffect === 'deboss' ? -0.018
//         : decorationEffect === 'laser' || decorationEffect === 'etched' ? -0.010
//         : decorationEffect === 'emboss' ? 0.018
//         : decorationEffect === 'foil' ? 0.004
//         : decorationEffect === 'embroidery' ? 0.006
//         : 0;

//       // ── Fast canvas fingerprint: sample every 16th pixel ─────────────
//       // Skip the expensive DecalGeometry rebuild if the canvas looks identical.
//       let canvasHash = 'empty';
//       if (designCanvas) {
//         const ctx2 = designCanvas.getContext('2d');
//         if (ctx2) {
//           const probe = ctx2.getImageData(0, 0, designCanvas.width, designCanvas.height);
//           let h = 0;
//           for (let i = 0; i < probe.data.length; i += 64) { // sample every 16th pixel
//             h = ((h << 5) - h + probe.data[i]) | 0;
//             h = ((h << 5) - h + probe.data[i + 1]) | 0;
//             h = ((h << 5) - h + probe.data[i + 3]) | 0; // alpha matters most
//           }
//           canvasHash = String(h);
//         }
//       }
//       canvasHash = `${canvasHash}:${imprintMethod}`;

//       if (canvasHash === lastDecalHashRef.current) {
//         isUpdating3DRef.current = false;
//         return; // nothing changed — skip rebuild
//       }
//       lastDecalHashRef.current = canvasHash;

//       const shape = shapeTypeRef.current;
//       const baseColor = getProductBaseColorHex(product.name, dominantColor);

//       // Handle original GLTF models using localized floating decals
//       let hasOriginalModel = false;
//       ref.modelGroup.traverse((child: any) => {
//         if (child.userData?.isOriginalModel) hasOriginalModel = true;
//       });

//       if (hasOriginalModel) {
//         // 1. Remove old customizer decals so we don't spam the scene on every change
//         const oldDecals = ref.modelGroup.children.filter((c: any) => c.userData?.isCustomizerDecal);
//         oldDecals.forEach((d: any) => {
//           ref.modelGroup.remove(d);
//           d.geometry.dispose();
//           if (d.material) {
//             const materials = Array.isArray(d.material) ? d.material : [d.material];
//             materials.forEach((material: any) => {
//               material.map?.dispose();
//               material.bumpMap?.dispose();
//               material.dispose();
//             });
//           }
//         });

//         // Ensure modelGroup's world matrix reflects the CURRENT side
//         // rotation before converting stored local-space zone data into
//         // world space below.
//         ref.modelGroup.updateMatrixWorld(true);

//         // Model size → used for ray distance and decal lift
//         const modelBox = new THREE.Box3().setFromObject(ref.modelGroup);
//         const modelDiag = Math.max(modelBox.getSize(new THREE.Vector3()).length(), 1);

//         // 2. Build new decals for any zones that have stored 3D coordinates
//         let builtDecals = 0;
//         zones.forEach((z) => {
//           const zAny = z as any;
//           if (z.source === '3d' && zAny.point3d && zAny.normal3d && zAny.size3d) {
//             builtDecals++;
//             // Display key used for side-tab matching (may be a friendly name like "BACK Imprint Area")
//             const displayKey = zoneKey(z);
//             // Canonical physical side key always used for cache lookup ("front", "back", etc.)
//             const physicalSide = z.side;

//             // Get source canvas for this zone's side (either active or from thumbnail cache)
//             let src: HTMLCanvasElement | null = null;

//             // Is this zone's physical side the one currently being edited?
//             const isCurrentSide = physicalSide === currentSide || displayKey === currentSide;
//             if (isCurrentSide && designCanvas) {
//               src = designCanvas;
//             } else {
//               // Try canonical physical side key first, then display key as fallback
//               const thumbImg =
//                 sideThumbnails3DRef.current[physicalSide] ||
//                 sideThumbnails3DRef.current[displayKey];
//               if (thumbImg) {
//                 const t = document.createElement('canvas');
//                 t.width = 1024; t.height = 1024;
//                 const tCtx = t.getContext('2d');
//                 if (tCtx) tCtx.drawImage(thumbImg, 0, 0, 1024, 1024);
//                 src = t;
//               }
//             }

//             if (!src) return;

//             // Crop the 2D source EXACTLY to the 2D zone bounds so it perfectly fills the physical decal plane
//             // We match strictly by `name` first to ensure multi-zone setups map correctly (Area 1 -> Area 1).
//             const z2 =
//               zones.find(zz => zz.side === z.side && zz.source !== '3d' && zz.name === z.name) ||
//               zones.find(zz => zz.side === z.side && zz.source !== '3d') ||
//               z;
//             const sx = (z2.x_percent / 100) * src.width;
//             const sy = (z2.y_percent / 100) * src.height;
//             const sw = (z2.width_percent / 100) * src.width;
//             const sh = (z2.height_percent / 100) * src.height;

//             const decalCanvas = document.createElement('canvas');
//             decalCanvas.width = 1024;
//             decalCanvas.height = 1024;
//             const ctx = decalCanvas.getContext('2d')!;
//             ctx.drawImage(src, sx, sy, sw, sh, 0, 0, 1024, 1024);

//             const decoration = decorationEffect === 'standard'
//               ? null
//               : createDecorationSimulation(decalCanvas, imprintMethod);
//             const decalTextureCanvas = decoration?.texture || decalCanvas;
//             const tex = new THREE.CanvasTexture(decalTextureCanvas);
//             tex.colorSpace = THREE.SRGBColorSpace;
//             tex.anisotropy = 4;
//             const bumpMap = decoration ? new THREE.CanvasTexture(decoration.heightMap) : null;
//             if (bumpMap) {
//               bumpMap.colorSpace = THREE.NoColorSpace;
//               bumpMap.needsUpdate = true;
//             }
//             const normalMap = decoration?.normalMap
//               ? new THREE.CanvasTexture(decoration.normalMap)
//               : null;
//             if (normalMap) {
//               normalMap.colorSpace = THREE.NoColorSpace;
//               normalMap.needsUpdate = true;
//             }

//             // ── point3d / normal3d are stored in the model's own default,
//             // UNROTATED local frame — however the setup tool originally
//             // captured them. `modelGroup` gets rotated per side tab (see
//             // SIDE_ROTATIONS), so these values must be converted into the
//             // model's CURRENT world space before being used for raycasting
//             // or DecalGeometry, both of which operate in world space. Using
//             // them raw only ever "worked" on the front tab, where
//             // modelGroup's rotation is identity (local space == world
//             // space there) — every other side was silently feeding the
//             // raycast and decal box the wrong coordinate space entirely,
//             // which is what produced the garbage/misplaced decals.
//             const localPt = new THREE.Vector3(...zAny.point3d!);
//             const localNrm = new THREE.Vector3(...zAny.normal3d!).normalize();
//             const [sW, sH] = zAny.size3d!;

//             const worldPt = localPt.clone().applyMatrix4(ref.modelGroup.matrixWorld);
//             const worldNrm = localNrm.clone().transformDirection(ref.modelGroup.matrixWorld).normalize();

//             const buildQuat = (nrm: THREE.Vector3) => {
//               const zAxis = nrm.clone().normalize();
//               let yAxis = new THREE.Vector3(0, 1, 0);
//               if (Math.abs(zAxis.dot(yAxis)) > 0.95) yAxis.set(0, 0, 1);
//               const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();
//               yAxis.crossVectors(zAxis, xAxis).normalize();
//               const basis = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
//               const q = new THREE.Quaternion().setFromRotationMatrix(basis);
//               if (z.angle) {
//                 const roll = new THREE.Quaternion().setFromAxisAngle(nrm, (z.angle * Math.PI) / 180);
//                 q.premultiply(roll);
//               }
//               return q;
//             };

//             // World-space orientation — feeds DecalGeometry, which needs its
//             // position/orientation params in world space to match
//             // targetMesh's current (possibly rotated) world pose.
//             const worldQuat = buildQuat(worldNrm);
//             // Local-space orientation — only used for the PlaneGeometry
//             // fallback below, which stays in modelGroup's local frame.
//             const localQuat = buildQuat(localNrm);

//             // Cast from FAR outside along the normal so we always hit the OUTER surface,
//             // and ignore our own decals.
//             const candidateMeshes: THREE.Object3D[] = [];
//             ref.modelGroup.traverse((c: any) => {
//               if (c.isMesh && c.visible && !c.userData?.isCustomizerDecal) candidateMeshes.push(c);
//             });

//             const raycaster = new THREE.Raycaster();
//             const rayDist = modelDiag * 2;
//             raycaster.set(
//               worldPt.clone().addScaledVector(worldNrm, rayDist),
//               worldNrm.clone().negate()
//             );
//             raycaster.far = rayDist * 2;
//             const hits = raycaster.intersectObjects(candidateMeshes, false);

//             let targetMesh: THREE.Mesh | null = (hits[0]?.object as THREE.Mesh) ?? null;
//             // Center the decal on the REAL surface point, not the stored (possibly inside) point
//             const decalCenter = hits[0] ? hits[0].point.clone() : worldPt.clone();

//             if (!targetMesh && candidateMeshes.length) targetMesh = candidateMeshes[0] as THREE.Mesh;

//             let geo: THREE.BufferGeometry;
//             let isWorldSpaceGeo = false;
//             if (targetMesh) {
//               const orientation = new THREE.Euler().setFromQuaternion(worldQuat);
//               // Deeper box so it reliably intersects wrinkled / curved cloth
//               const sDepth = Math.max(0.1, Math.max(sW, sH) * 0.25);
//               const size = new THREE.Vector3(sW, sH, sDepth);
//               try {
//                 geo = new DecalGeometry(targetMesh, decalCenter, orientation, size);
//                 isWorldSpaceGeo = true;

//                 // Lift the decal slightly off the surface along its normals (world space)
//                 const pos = geo.getAttribute('position') as THREE.BufferAttribute;
//                 const nrmAttr = geo.getAttribute('normal') as THREE.BufferAttribute;
//                 const lift = modelDiag * 0.003;
//                 if (pos && nrmAttr) {
//                   for (let i = 0; i < pos.count; i++) {
//                     pos.setXYZ(
//                       i,
//                       pos.getX(i) + nrmAttr.getX(i) * lift,
//                       pos.getY(i) + nrmAttr.getY(i) * lift,
//                       pos.getZ(i) + nrmAttr.getZ(i) * lift
//                     );
//                   }
//                   pos.needsUpdate = true;
//                 }
//               } catch (e) {
//                 console.error('Decal err', e);
//                 geo = new THREE.PlaneGeometry(sW, sH);
//               }
//             } else {
//               geo = new THREE.PlaneGeometry(sW, sH);
//             }

//             const materialOptions = {
//               map: tex,
//               transparent: true,
//               alphaTest: 0.01,
//               depthTest: true,
//               depthWrite: false,
//               polygonOffset: true,
//               polygonOffsetFactor: -10,
//               polygonOffsetUnits: -10,
//               side: THREE.FrontSide,
//             };
//             const mat = decoration
//               ? new THREE.MeshStandardMaterial({
//                   ...materialOptions,
//                   bumpMap,
//                   normalMap,
//                   normalScale: new THREE.Vector2(1.2, 1.2),
//                   bumpScale: decoration.bumpScale,
//                   roughness: decoration.roughness,
//                   metalness: decoration.metalness,
//                 })
//               : new THREE.MeshBasicMaterial(materialOptions);

//             const decalMesh = new THREE.Mesh(geo, mat);
//             decalMesh.userData.isCustomizerDecal = true;
//             decalMesh.renderOrder = 999;

//             if (isWorldSpaceGeo) {
//               // DecalGeometry vertices are baked directly into WORLD space
//               // (position/orientation above were world-space). `attach()` —
//               // unlike plain `add()` — automatically compensates for
//               // modelGroup's current rotation so the already-world-baked
//               // vertices aren't transformed a SECOND time at render. That
//               // double-transform (previously using plain `add()`) is what
//               // was corrupting decals on every rotated side; it was invisible
//               // on "front" only because modelGroup's rotation is identity
//               // there, so double-applying it was harmless.
//               ref.modelGroup.attach(decalMesh);
//             } else {
//               // PlaneGeometry fallback is built in LOCAL space, so a plain
//               // local position/quaternion + regular `add()` is correct here.
//               decalMesh.position.copy(localPt).addScaledVector(localNrm, 0.025);
//               decalMesh.quaternion.copy(localQuat);
//               ref.modelGroup.add(decalMesh);
//             }
//           }
//         });

//         // If we successfully built at least one geometry-projected decal, we're done.
//         // If no 3D-coordinate zones existed, fall through to the cylinder canvas path
//         // below so the logo painted on the 2D canvas is still projected onto the model.
//         if (builtDecals > 0) {
//           isUpdating3DRef.current = false;
//           requestRenderRef.current?.();
//           return;
//         }
//       } // ── end if (hasOriginalModel) ────────────────────────────────────────
//       // Fall-through: GLTF with no 3D-coordinate zones (or non-GLTF shapes)
//       // → paint the design onto the cylinder/face canvas texture so it appears on the model.

//       const drawDesignIntoImprint = (
//         ctx: CanvasRenderingContext2D,
//         side: string,
//         W: number,
//         H: number,
//         src: HTMLCanvasElement | null,
//         tabKey: string,
//         bumpCtx?: CanvasRenderingContext2D | null
//       ) => {
//         if (!src) return;
//         const decoration = decorationEffect === 'standard'
//           ? null
//           : createDecorationSimulation(src, imprintMethod);
//         const previewSource = decoration?.texture || src;

//         // 3D imprint (where brackets are drawn on the model) — prefer the zone
//         // that matches THIS tab first, so two zones sharing the same physical
//         // side (e.g. "FRONT Imprint Area" and "FRONT Imprint Area1") don't get
//         // cross-mapped into one another.
//         const zone3D =
//           zones.find(z => z.side === side && z.source === '3d' && zoneKey(z) === tabKey) ||
//           zones.find(z => z.side === side && z.source === '3d') ||
//           zones.find(z => {
//             const n = ((z.name || '') as string).toLowerCase();
//             return z.side === side && n.includes('imprint');
//           });

//         // 2D zone (where Fabric places the logo on the 2D canvas) — same name-first matching
//         const zone2D =
//           zones.find(z => z.side === side && z.source !== '3d' && zoneKey(z) === tabKey) ||
//           zones.find(z => z.side === side && z.source !== '3d') ||
//           zones.find(z => z.side === side && z.source === '2d') ||
//           zones.find(z => z.side === side);

//         const drawSource = (target: CanvasRenderingContext2D, image: HTMLCanvasElement) => {
//           if (zone3D && zone2D) {
//             const sx = (zone2D.x_percent / 100) * image.width;
//             const sy = (zone2D.y_percent / 100) * image.height;
//             const sw = (zone2D.width_percent / 100) * image.width;
//             const sh = (zone2D.height_percent / 100) * image.height;
//             const dx = (zone3D.x_percent / 100) * W;
//             const dy = (zone3D.y_percent / 100) * H;
//             const dw = (zone3D.width_percent / 100) * W;
//             const dh = (zone3D.height_percent / 100) * H;
//             target.drawImage(image, sx, sy, sw, sh, dx, dy, dw, dh);
//           } else if (zone3D) {
//             const dx = (zone3D.x_percent / 100) * W;
//             const dy = (zone3D.y_percent / 100) * H;
//             const dw = (zone3D.width_percent / 100) * W;
//             const dh = (zone3D.height_percent / 100) * H;
//             target.drawImage(image, dx, dy, dw, dh);
//           } else {
//             target.drawImage(image, 0, 0, W, H);
//           }
//         };

//         drawSource(ctx, previewSource);
//         if (bumpCtx && decoration) drawSource(bumpCtx, decoration.heightMap);
//       };

//       if (shape === 'cylinder') {
//         const cc = getCylinderCanvas();
//         const ctx = cc.getContext('2d');
//         if (!ctx) { isUpdating3DRef.current = false; return; }
//         const cylinderBumpCanvas = document.createElement('canvas');
//         cylinderBumpCanvas.width = 1024;
//         cylinderBumpCanvas.height = 512;
//         const cylinderBumpContext = cylinderBumpCanvas.getContext('2d');
//         if (cylinderBumpContext) {
//           cylinderBumpContext.fillStyle = 'rgb(128, 128, 128)';
//           cylinderBumpContext.fillRect(0, 0, 1024, 512);
//         }

//         // For GLTF models we don't repaint with base color (preserve their own textures),
//         // but we still need to composite the cylinder canvas on top so designs appear.
//         // For fallback shapes, fill the whole canvas with the product base color first.
//         if (!hasOriginalModel) {
//           ctx.fillStyle = baseColor;
//           // Canvas is now 1024×512 — each quadrant is 256×512
//           ctx.fillRect(0, 0, 1024, 512);
//         } else {
//           // For GLTF: clear to transparent so only the artwork pixels composite over the model's own texture
//           ctx.clearRect(0, 0, 1024, 512);
//         }

//         const sidesToDraw = [
//           { side: 'back', x: 0 },
//           { side: 'right', x: 256 },
//           { side: 'front', x: 512 },
//           { side: 'left', x: 768 },
//         ];

//         sidesToDraw.forEach(item => {
//           const tabKeysForSide: string[] = [];
//           const seen = new Set<string>();
//           zones.forEach(z => {
//             if (z.side === item.side) {
//               const key = zoneKey(z);
//               if (!seen.has(key)) {
//                 seen.add(key);
//                 tabKeysForSide.push(key);
//               }
//             }
//           });
//           if (tabKeysForSide.length === 0) tabKeysForSide.push(item.side);

//           const stripCanvas = document.createElement('canvas');
//           stripCanvas.width = 256;
//           stripCanvas.height = 512;
//           const sCtx = stripCanvas.getContext('2d');
//           if (!sCtx) return;
//           const bumpStripCanvas = document.createElement('canvas');
//           bumpStripCanvas.width = 256;
//           bumpStripCanvas.height = 512;
//           const bumpStripContext = bumpStripCanvas.getContext('2d');

//           sCtx.fillStyle = baseColor;
//           sCtx.fillRect(0, 0, 256, 512);
//           if (bumpStripContext) {
//             bumpStripContext.fillStyle = 'rgb(128, 128, 128)';
//             bumpStripContext.fillRect(0, 0, 256, 512);
//           }

//           drawZoneOverlay(sCtx, zones, item.side, 256, 512);

//           tabKeysForSide.forEach(tabKey => {
//             let src: HTMLCanvasElement | null = null;
//             if (tabKey === currentSide && designCanvas) {
//               src = designCanvas;
//             } else {
//               const thumbImg = sideThumbnails3DRef.current[tabKey];
//               if (thumbImg) {
//                 const t = document.createElement('canvas');
//                 t.width = 256;
//                 t.height = 512;
//                 const tCtx = t.getContext('2d');
//                 if (tCtx) tCtx.drawImage(thumbImg, 0, 0, 256, 512);
//                 src = t;
//               }
//             }
//             drawDesignIntoImprint(sCtx, item.side, 256, 512, src, tabKey, bumpStripContext);
//           });

//           ctx.drawImage(stripCanvas, item.x, 0, 256, 512);
//           cylinderBumpContext?.drawImage(bumpStripCanvas, item.x, 0, 256, 512);
//         });

//         const cylinderBumpKey = 'cylinder_embroidery_bump';
//         let cylinderBumpTexture: THREE.CanvasTexture | null = null;
//         if (hasRelief && cylinderBumpContext) {
//           cylinderBumpTexture = texturesRef.current[cylinderBumpKey];
//           if (!cylinderBumpTexture) {
//             cylinderBumpTexture = new THREE.CanvasTexture(cylinderBumpCanvas);
//             texturesRef.current[cylinderBumpKey] = cylinderBumpTexture;
//           } else {
//             const existingCanvas = cylinderBumpTexture.image as HTMLCanvasElement;
//             const existingContext = existingCanvas.getContext('2d');
//             existingContext?.clearRect(0, 0, existingCanvas.width, existingCanvas.height);
//             existingContext?.drawImage(cylinderBumpCanvas, 0, 0);
//           }
//           cylinderBumpTexture.needsUpdate = true;
//         }

//         ref.modelGroup.traverse((child: any) => {
//           if (child.isMesh && child.material) {
//             const mats = Array.isArray(child.material) ? child.material : [child.material];
//             mats.forEach((mat: any) => {
//               if (!texturesRef.current['cylinder']) {
//                 const cylTex = new THREE.CanvasTexture(cc);
//                 cylTex.colorSpace = THREE.SRGBColorSpace;
//                 cylTex.wrapS = THREE.RepeatWrapping;
//                 cylTex.wrapT = THREE.RepeatWrapping;
//                 texturesRef.current['cylinder'] = cylTex;
//               }
//               mat.bumpMap = cylinderBumpTexture;
//               mat.bumpScale = reliefScale;
//               if (cylinderBumpTexture) cylinderBumpTexture.needsUpdate = true;
//               // For GLTF models: use alphaMap so the design overlays on top of
//               // the model's own PBR texture without replacing it entirely.
//               // For fallback shapes: replace the map directly (the canvas IS the full texture).
//               if (hasOriginalModel) {
//                 // Apply as the primary map but keep transparency so model colour shows through empty areas
//                 mat.map = texturesRef.current['cylinder'];
//                 mat.transparent = true;
//                 mat.alphaTest = 0.0;
//                 mat.needsUpdate = true;
//               } else {
//                 if (!mat.map || mat.map.image !== cc) {
//                   mat.map = texturesRef.current['cylinder'];
//                 }
//                 mat.needsUpdate = true;
//               }
//               mat.map.needsUpdate = true;
//             });
//           }
//         });
//       } else {
//         const getMaterialForSide = (sideName: string): any => {
//           const child: any = ref.modelGroup.children.find((c: any) => c.name === sideName);
//           if (child && child.material && !Array.isArray(child.material)) {
//             return child.material;
//           }

//           const mainMesh: any = ref.modelGroup.children.find((c: any) => c.name === 'front' || c.isMesh);
//           if (mainMesh && mainMesh.material) {
//             if (Array.isArray(mainMesh.material)) {
//               if (sideName === 'right') return mainMesh.material[0];
//               if (sideName === 'left') return mainMesh.material[1];
//               if (sideName === 'top') return mainMesh.material[2];
//               if (sideName === 'front') return mainMesh.material[4];
//               if (sideName === 'back') return mainMesh.material[5];
//             } else {
//               if (sideName === 'front') return mainMesh.material;
//             }
//           }
//           return null;
//         };

//         const updateFaceForSide = (physicalSide: string, tabKeys: string[]) => {
//           const mat = getMaterialForSide(physicalSide);
//           if (!mat) return;

//           // Check if this is an original model mesh
//           const isOriginalModel = ref.modelGroup.children.some((child: any) =>
//             child.userData?.isOriginalModel && child.name === physicalSide
//           );

//           // Don't override original model textures
//           if (isOriginalModel) return;

//           // Don't override color - preserve original model color

//           const compositeCanvas = document.createElement('canvas');
//           // 512×512 texture is sufficient for the 3D face — 4× less GPU texture
//           // memory and upload cost than 1024×1024, with no visible quality loss.
//           compositeCanvas.width = 512;
//           compositeCanvas.height = 512;
//           const cCtx = compositeCanvas.getContext('2d');
//           const bumpCanvas = document.createElement('canvas');
//           bumpCanvas.width = 512;
//           bumpCanvas.height = 512;
//           const bumpContext = bumpCanvas.getContext('2d');
//           if (!cCtx || !bumpContext) return;

//           cCtx.fillStyle = baseColor;
//           cCtx.fillRect(0, 0, 512, 512);
//           bumpContext.fillStyle = 'rgb(128, 128, 128)';
//           bumpContext.fillRect(0, 0, 512, 512);

//           drawZoneOverlay(cCtx, zones, physicalSide, 512, 512);

//           tabKeys.forEach(tabKey => {
//             let src: HTMLCanvasElement | null = null;
//             if (tabKey === currentSide && designCanvas) {
//               src = designCanvas;
//             } else {
//               const thumbImg = sideThumbnails3DRef.current[tabKey];
//               if (thumbImg) {
//                 const t = document.createElement('canvas');
//                 t.width = 512;
//                 t.height = 512;
//                 const tCtx = t.getContext('2d');
//                 if (tCtx) tCtx.drawImage(thumbImg, 0, 0, 512, 512);
//                 src = t;
//               }
//             }
//             drawDesignIntoImprint(cCtx, physicalSide, 512, 512, src, tabKey, bumpContext);
//           });

//           if (!texturesRef.current[physicalSide]) {
//             texturesRef.current[physicalSide] = new THREE.CanvasTexture(compositeCanvas);
//           } else {
//             const existingTexture = texturesRef.current[physicalSide];
//             const existingCanvas = existingTexture.image as HTMLCanvasElement;
//             const eCtx = existingCanvas.getContext('2d');
//             if (eCtx) {
//               eCtx.clearRect(0, 0, 1024, 1024);
//               eCtx.drawImage(compositeCanvas, 0, 0);
//             }
//           }

//           mat.map = texturesRef.current[physicalSide];
//           texturesRef.current[physicalSide].needsUpdate = true;
//           const bumpKey = `${physicalSide}_embroidery_bump`;
//           if (hasRelief) {
//             let bumpTexture = texturesRef.current[bumpKey];
//             if (!bumpTexture) {
//               bumpTexture = new THREE.CanvasTexture(bumpCanvas);
//               texturesRef.current[bumpKey] = bumpTexture;
//             } else {
//               const existingCanvas = bumpTexture.image as HTMLCanvasElement;
//               const existingContext = existingCanvas.getContext('2d');
//               existingContext?.clearRect(0, 0, existingCanvas.width, existingCanvas.height);
//               existingContext?.drawImage(bumpCanvas, 0, 0);
//             }
//             mat.bumpMap = bumpTexture;
//             bumpTexture.needsUpdate = true;
//           } else {
//             mat.bumpMap = null;
//           }
//           mat.bumpScale = reliefScale;
//           mat.needsUpdate = true;
//         };

//         const physicalToTabs: Record<string, string[]> = {};
//         const seen = new Set<string>();
//         zones.forEach(z => {
//           const key = zoneKey(z);
//           if (!seen.has(key)) {
//             seen.add(key);
//             if (!physicalToTabs[z.side]) physicalToTabs[z.side] = [];
//             physicalToTabs[z.side].push(key);
//           }
//         });

//         if (Object.keys(physicalToTabs).length > 0) {
//           Object.entries(physicalToTabs).forEach(([physicalSide, tabKeys]) => {
//             updateFaceForSide(physicalSide, tabKeys);
//           });
//         } else {
//           ['front', 'back', 'left', 'right', 'top'].forEach(s => updateFaceForSide(s, [s]));
//         }
//       }
//     } finally {
//       isUpdating3DRef.current = false;
//       // Signal the demand-driven render loop to draw one fresh frame
//       requestRenderRef.current?.();
//     }
//   }, [currentSide, product.name, dominantColor, zones, imprintMethod]);

//   useEffect(() => {
//     update3DTextures();
//   }, [imprintMethod, update3DTextures]);

//   // Single shared debounce so we never rebuild 3D textures more than once per
//   // burst of changes, whichever call site triggers it.
//   // 120 ms gives the user time to finish a drag/resize without triggering
//   // multiple full texture rebuilds per gesture.
//   const scheduleUpdate3D = useCallback(() => {
//     if (canvasRenderDebounceRef.current) clearTimeout(canvasRenderDebounceRef.current);
//     canvasRenderDebounceRef.current = setTimeout(() => {
//       canvasRenderDebounceRef.current = null;
//       update3DTextures();
//     }, 120);
//   }, [update3DTextures]);



//   // ── Side tab change ──────────────────────────────────────────────────────────
//   const changeSideTab = (tabKey: string) => {
//     if (tabKey === currentSide) return;

//     // Always cache both before changing the active side
//     fabricHandle2DRef.current?.cacheCurrentSide();
//     fabricHandle3DRef.current?.cacheCurrentSide();

//     // Resolve physical side for 3D rotation
//     const matchingZone = zones.find(z => zoneKey(z) === tabKey);
//     const physicalSide = matchingZone ? matchingZone.side : tabKey;

//     const ref = threeSceneRef.current;
//     if (ref) {
//       const rot = SIDE_ROTATIONS[physicalSide] || SIDE_ROTATIONS['front'];
//       ref.modelGroup.rotation.set(rot.x, rot.y, rot.z);
//       ref.controls.target.set(0, 0, 0);
//       ref.camera.position.set(0, 1.5, 3.5);
//     }

//     setCurrentSide(tabKey);
//     setSelectedObject(null);
//     setLayers([]);

//     // After React commits the new side, refresh layers + force 3D texture update
//     queueMicrotask(() => {
//       const handle = getActiveFabricHandle();
//       if (handle) {
//         setLayers(handle.getLayers());
//       }
//       update3DTextures();
//     });
//   };

//   // ── Handlers ─────────────────────────────────────────────────────────────────
//   const handleAddText = () => {
//     if (!customText.trim()) {
//       showToast(' Please enter some text!');
//       return;
//     }
//     const id = Math.random().toString(36).substring(2, 11);

//     // Add to both canvases
//     fabricHandle2DRef.current?.addText(customText, textFont, textSize, textColor, textBold, textItalic, id);
//     fabricHandle3DRef.current?.addText(customText, textFont, textSize, textColor, textBold, textItalic, id);

//     // Force relative sync so the object lands inside the matching 3D imprint zone
//     queueMicrotask(() => {
//       const active = getActiveFabricHandle();
//       const other = viewMode === '2d' ? fabricHandle3DRef.current : fabricHandle2DRef.current;

//       if (active && other) {
//         // Prefer the existing relative-stats API used by onObjectModified
//         const stats = (active as any).getRelativeStats?.(id);
//         if (stats) {
//           other.applyRelativeStats(id, stats);
//         }
//       }

//       fabricHandle2DRef.current?.cacheCurrentSide();
//       fabricHandle3DRef.current?.cacheCurrentSide();
//       scheduleUpdate3D();

//       if (active) {
//         setLayers(active.getLayers());
//       }
//     });

//     setCustomText('');
//   };

//   const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
//     const rawFile = e.target.files?.[0];
//     if (!rawFile) return;

//     let file = rawFile;
//     const isVector = rawFile.name.match(/\.(pdf|ai|eps)$/i);
//     if (isVector) {
//       showToast(' Rendering vector file...');
//       try {
//         file = await normaliseToImage(rawFile);
//       } catch (err) {
//         showToast(' Failed to render vector file.');
//         console.error(err);
//         return;
//       }
//     }

//     const processLogo = (fileObj: File) => {
//       const reader = new FileReader();
//       reader.onload = (ev) => {
//         const dataUrl = ev.target?.result as string;
//         if (!dataUrl) return;

//         const id = Math.random().toString(36).substring(2, 11);

//         // Add to both canvases
//         fabricHandle2DRef.current?.addLogoFile(dataUrl, id);
//         fabricHandle3DRef.current?.addLogoFile(dataUrl, id);


//         queueMicrotask(() => {
//           // Force logo into the imprint zone on the 2D canvas
//           fabricHandle2DRef.current?.fitSelectedToZone?.();
//           fabricHandle2DRef.current?.centerSelected?.();

//           fabricHandle2DRef.current?.cacheCurrentSide();
//           fabricHandle3DRef.current?.cacheCurrentSide();
//           scheduleUpdate3D();

//           const active = getActiveFabricHandle();
//           if (active) setLayers(active.getLayers());
//         });
//       };
//       reader.readAsDataURL(fileObj);
//     };

//     if (removeBgEnabled) {
//       setIsRemovingBg(true);
//       showToast('Removing background... this may take a moment.');
//       try {
//         const blob = await removeImageBackground(file);
//         const newFile = new File([blob], file.name.replace(/\.[^/.]+$/, "") + ".png", { type: "image/png" });
//         processLogo(newFile);
//         showToast('Background removed!');
//       } catch (err) {
//         console.error('Bg removal error:', err);
//         showToast('Failed to remove background. Using original image.');
//         processLogo(file);
//       } finally {
//         setIsRemovingBg(false);
//       }
//     } else {
//       processLogo(file);
//     }
//     e.target.value = '';
//   };

//   const handleObjectModified = useCallback((id: string, stats: any) => {
//     if (viewMode === '2d') {
//       fabricHandle3DRef.current?.applyRelativeStats(id, stats);
//     } else {
//       fabricHandle2DRef.current?.applyRelativeStats(id, stats);
//     }
//     // Don't call update3DTextures() directly here — the object's own
//     // fc.renderAll() already fires Fabric's 'after:render' event, which
//     // routes through handleCanvasRender's debounce below. Calling it here too
//     // meant every drag/resize triggered TWO full decal/texture rebuilds.
//   }, [viewMode]);

//   const handleOpacityChange = (v: number) => {
//     setOpacity(v);
//     getActiveFabricHandle()?.setOpacity(v);
//   };

//   const handleDownload2D = () => {
//     const snap = fabricHandle2DRef.current?.getSnapshot();
//     if (!snap) return;
//     const link = document.createElement('a');
//     link.download = `${product.name}_${currentSide}_custom.png`;
//     link.href = snap;
//     link.click();
//     showToast('2D Design downloaded!');
//   };

//   const handleDownload3D = () => {
//     const ref = threeSceneRef.current;
//     if (!ref) return;
//     ref.renderer.render(ref.scene, ref.camera);
//     const dataURL = ref.renderer.domElement.toDataURL('image/png');
//     const link = document.createElement('a');
//     link.download = `${product.name}_3d_preview.png`;
//     link.href = dataURL;
//     link.click();
//     showToast(' 3D Preview downloaded!');
//   };

//   // ── Capture helpers (used by Download + Email) ──────────────────────────────
//   const capture2DSnapshot = (): string | null => {
//     fabricHandle2DRef.current?.cacheCurrentSide();
//     return fabricHandle2DRef.current?.getSnapshot() ?? null;
//   };

//   // The 3D canvas is display:none while in 2D view, so briefly switch to 3D,
//   // render, capture, then switch back.
//   const capture3DSnapshot = async (): Promise<string | null> => {
//     const previousMode = viewMode;
//     if (previousMode !== '3d') {
//       setViewMode('3d');
//       await new Promise(r => setTimeout(r, 200)); // let the viewport size itself
//     }
//     update3DTextures();

//     const ref = threeSceneRef.current;
//     let url: string | null = null;
//     if (ref) {
//       ref.renderer.render(ref.scene, ref.camera);
//       url = ref.renderer.domElement.toDataURL('image/png');
//     }

//     if (previousMode !== '3d') setViewMode(previousMode);
//     return url;
//   };

//   const dataUrlToFile = async (dataUrl: string, filename: string): Promise<File> => {
//     const blob = await (await fetch(dataUrl)).blob();
//     return new File([blob], filename, { type: 'image/png' });
//   };

//   const triggerDownload = (href: string, filename: string) => {
//     const a = document.createElement('a');
//     a.href = href;
//     a.download = filename;
//     document.body.appendChild(a);
//     a.click();
//     document.body.removeChild(a);
//   };

//   const safeName = () => product.name.replace(/[^a-z0-9]+/gi, '_');

//   // ── Download (2D / 3D / both) ───────────────────────────────────────────────
//   const handleDownloadChoice = async (which: '2d' | '3d' | 'both') => {
//     setShowDownloadMenu(false);

//     if (which === '2d' || which === 'both') {
//       const snap = capture2DSnapshot();
//       if (snap) {
//         triggerDownload(snap, `${safeName()}_${currentSide}_2D.png`);
//         showToast('2D design downloaded!');
//       } else {
//         showToast('Could not capture 2D design.');
//       }
//     }

//     if (which === 'both') await new Promise(r => setTimeout(r, 400)); // avoid browser blocking multi-download

//     if (which === '3d' || which === 'both') {
//       const snap = await capture3DSnapshot();
//       if (snap) {
//         triggerDownload(snap, `${safeName()}_3D.png`);
//         showToast('3D preview downloaded!');
//       } else {
//         showToast('Could not capture 3D preview.');
//       }
//     }
//   };

//   // ── Email (2D + 3D attached) ────────────────────────────────────────────────
//   const handleEmailDesign = async () => {
//     showToast('Preparing images...');
//     const snap2D = capture2DSnapshot();
//     const snap3D = await capture3DSnapshot();

//     if (!snap2D && !snap3D) {
//       showToast('Nothing to send yet.');
//       return;
//     }

//     const files: File[] = [];
//     if (snap2D) files.push(await dataUrlToFile(snap2D, `${safeName()}_${currentSide}_2D.png`));
//     if (snap3D) files.push(await dataUrlToFile(snap3D, `${safeName()}_3D.png`));

//     const subject = `My custom design – ${product.name}`;
//     const body =
//       `Hi,\n\nHere is my custom design for ${product.name}.\n\n` +
//       `Colour: ${productColorName || 'Default'}\n` +
//       `Imprint method: ${imprintMethod}\n` +
//       `Imprint colour: ${imprintColor} (${pmsNumber})\n`;

//     // Preferred: native share sheet / mail app with files attached
//     if (navigator.canShare && navigator.canShare({ files })) {
//       try {
//         await navigator.share({ files, title: subject, text: body });
//         return;
//       } catch (err: any) {
//         if (err?.name === 'AbortError') return; // user closed the sheet
//         console.error('Share failed, falling back', err);
//       }
//     }

//     // Fallback: download the images and open a blank draft to attach them to
//     files.forEach((f, i) => {
//       setTimeout(() => triggerDownload(URL.createObjectURL(f), f.name), i * 400);
//     });
//     window.location.href =
//       `mailto:?subject=${encodeURIComponent(subject)}` +
//       `&body=${encodeURIComponent(body + '\n(Please attach the downloaded 2D and 3D images.)')}`;
//     showToast('Images downloaded – attach them to the email.');
//   };

//   const handleDownloadPDF = async () => {
//     try {
//       showToast('Generating PDF proof...');

//       let threeDSnapshotDataUrl: string | null = null;
//       if (threeSceneRef.current) {
//         threeSceneRef.current.renderer.render(threeSceneRef.current.scene, threeSceneRef.current.camera);
//         threeDSnapshotDataUrl = threeSceneRef.current.renderer.domElement.toDataURL('image/jpeg', 0.70);
//       }

//       let twoDSnapshotDataUrl: string | null = null;
//       if (fabricHandle2DRef.current) {
//         const snap = fabricHandle2DRef.current.getSnapshot();
//         if (snap) {
//           twoDSnapshotDataUrl = await new Promise<string>(res => {
//             const img = new Image();
//             img.onload = () => {
//               const maxPx = 600;
//               const ratio = img.width / img.height;
//               const w = ratio >= 1 ? maxPx : Math.round(maxPx * ratio);
//               const h = ratio >= 1 ? Math.round(maxPx / ratio) : maxPx;
//               const c = document.createElement('canvas');
//               c.width = w; c.height = h;
//               const ctx = c.getContext('2d')!;
//               ctx.fillStyle = '#ffffff';
//               ctx.fillRect(0, 0, w, h);
//               ctx.drawImage(img, 0, 0, w, h);
//               res(c.toDataURL('image/jpeg', 0.70));
//             };
//             img.onerror = () => res(snap);
//             img.src = snap;
//           });
//         }
//       }

//       // Only include 2D thumbnails in the PDF
//       const sideThumbnailsDataUrls: Record<string, string> = {};
//       Object.entries(sideThumbnails2DRef.current).forEach(([k, img]) => {
//         if (img && img.src && img.src.startsWith('data:image/')) {
//           sideThumbnailsDataUrls[k] = img.src;
//         }
//       });
//       // Always use the freshest 2D snapshot for the current side
//       if (twoDSnapshotDataUrl) {
//         sideThumbnailsDataUrls[currentSide] = twoDSnapshotDataUrl;
//       }

//       await generateProductSpecSheet({
//         product,
//         customerId: getCustomerId(customerSession),
//         customerName: customerSession?.name || null,
//         customerEmail: customerSession?.email || null,
//         colorName: productColorName || 'Default',
//         colorHex: dominantColor || '#cccccc',
//         imprintMethod,
//         imprintColor,
//         pmsNumber,
//         imprintLocationCount,
//         imprintLocations,
//         // quantity,
//         zones,
//         twoDSnapshotDataUrl,
//         threeDSnapshotDataUrl: null,
//         sideThumbnails: sideThumbnailsDataUrls,
//       });
//       showToast('PDF downloaded successfully');
//     } catch (e) {
//       console.error(e);
//       showToast('Failed to generate PDF');
//     }
//   };

//   const handleFinishDesign = async () => {
//     if (onFinishDesign && !requireCustomerSession('finish')) return;

//     // ── Step 1: Capture fresh snapshots ──────────────────────────────────────
//     // Always grab the 2D canvas snapshot first (this shows the logo placed by the user)
//     let twoDSnapshotDataUrl: string | null = null;
//     if (fabricHandle2DRef.current) {
//       const snap = fabricHandle2DRef.current.getSnapshot();
//       if (snap) twoDSnapshotDataUrl = snap;
//     }

//     // Try to grab the 3D snapshot if the 3D scene is active
//     let threeDSnapshotDataUrl: string | null = null;
//     const ref = threeSceneRef.current;
//     if (ref) {
//       ref.renderer.render(ref.scene, ref.camera);
//       threeDSnapshotDataUrl = ref.renderer.domElement.toDataURL('image/png');
//     }

//     // ── Step 2: Build side thumbnails (stale cache + fresh current-side snap) ─
//     // Only include 2D thumbnails in the PDF
//     const sideThumbnailsDataUrls: Record<string, string> = {};
//     Object.entries(sideThumbnails2DRef.current).forEach(([k, img]) => {
//       if (img && img.src && img.src.startsWith('data:image/')) sideThumbnailsDataUrls[k] = img.src;
//     });
//     // Always overwrite with the freshest 2D snapshot for the current side
//     if (twoDSnapshotDataUrl) {
//       sideThumbnailsDataUrls[currentSide] = twoDSnapshotDataUrl;
//     }

//     // ── Step 3: Pick the best "main preview" image ────────────────────────────
//     // Prefer 3D if available, else fall back to 2D (which always has the logo)
//     const mainPreviewUrl = threeDSnapshotDataUrl || twoDSnapshotDataUrl || '';

//     if (onFinishDesign) {
//       showToast('Generating final design files...');
//       let pdfResult: string | undefined = undefined;
//       try {
//         pdfResult = await generateProductSpecSheet({
//           product,
//           customerId: getCustomerId(customerSession),
//           customerName: customerSession?.name || null,
//           customerEmail: customerSession?.email || null,
//           colorName: productColorName || 'Default',
//           colorHex: dominantColor || '#cccccc',
//           imprintMethod,
//           imprintColor,
//           pmsNumber,
//           imprintLocationCount,
//           imprintLocations,
//           // quantity,
//           zones,
//           twoDSnapshotDataUrl,
//           threeDSnapshotDataUrl: null,
//           sideThumbnails: sideThumbnailsDataUrls,
//         }, true);
//       } catch (err) {
//         console.error("Failed to generate PDF for finish", err);
//       }

//       onFinishDesign({
//         snapshotDataUrl: mainPreviewUrl,
//         pdfDataUrl: pdfResult || null,
//         colorName: productColorName || 'Default',
//         colorHex: dominantColor || '#cccccc',
//         imprintMethod,
//         imprintColor,
//         pmsNumber,
//         // quantity
//       });
//     } else {
//       // Standalone mode: download the best available snapshot
//       const link = document.createElement('a');
//       link.download = `${product.name}_finished_design.png`;
//       link.href = mainPreviewUrl;
//       link.click();
//       showToast('Design exported!');
//     }
//   };

//   useEffect(() => {
//     if (!customerSession || !pendingCustomerAction) return;
//     const action = pendingCustomerAction;
//     setPendingCustomerAction(null);
//     setShowCustomerAuth(false);
//     if (action === 'finish') {
//       void handleFinishDesign();
//     } else {
//       setShowVideoGenerationConfirm(true);
//     }
//   }, [customerSession, pendingCustomerAction]);


//   const handleClearSide = () => getActiveFabricHandle()?.clearSide();

//   const handleResetAll = () => {
//     const seen = new Set<string>();
//     zones.forEach(z => {
//       const key = zoneKey(z);
//       if (!seen.has(key)) {
//         seen.add(key);
//         sideObjects2DRef.current[key] = [];
//         sideObjects3DRef.current[key] = [];
//       }
//     });
//     if (seen.size === 0) {
//       ['front', 'back', 'left', 'right', 'top'].forEach(s => {
//         sideObjects2DRef.current[s] = [];
//         sideObjects3DRef.current[s] = [];
//       });
//     }
//     sideThumbnails2DRef.current = {};
//     sideThumbnails3DRef.current = {};
//     fabricHandle2DRef.current?.clearSide();
//     fabricHandle3DRef.current?.clearSide();
//     update3DTextures();
//     showToast('Reset complete.');
//   };

//   const handleLogo3DUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
//     const rawFile = e.target.files?.[0];
//     if (!rawFile) return;
//     setLogo3DName(rawFile.name);

//     let file = rawFile;
//     const isVector = rawFile.name.match(/\.(pdf|ai|eps)$/i);
//     if (isVector) {
//       showToast('Rendering vector file...');
//       try {
//         file = await normaliseToImage(rawFile);
//       } catch (err) {
//         showToast('Failed to render vector file.');
//         console.error(err);
//         return;
//       }
//     }

//     let imageSource: File | Blob = file;

//     if (removeBgEnabled) {
//       setIsRemovingBg(true);
//       showToast('Removing background... this may take a moment.');
//       try {
//         imageSource = await removeImageBackground(file);
//         showToast('Background removed!');
//       } catch (err) {
//         console.error('Bg removal error:', err);
//         showToast('Failed to remove background. Using original image.');
//       } finally {
//         setIsRemovingBg(false);
//       }
//     }

//     const url = URL.createObjectURL(imageSource);
//     const img = new Image();
//     img.onload = () => {
//       setPendingLogoImg(img);
//       showToast('Logo ready — click the 3D model!');
//     };
//     img.src = url;
//     e.target.value = '';
//   };

//   const handleAdd3DEmoji = (emoji: string) => {
//     const sz = 160;
//     const ec = document.createElement('canvas');
//     ec.width = sz; ec.height = sz;
//     const ctx = ec.getContext('2d');
//     if (ctx) {
//       ctx.font = `${Math.floor(sz * 0.72)}px serif`;
//       ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
//       ctx.fillText(emoji, sz / 2, sz / 2);
//     }
//     const img = new Image();
//     img.onload = () => {
//       setPendingLogoImg(img);
//       showToast('Preset selected — click the 3D model!');
//     };
//     img.src = ec.toDataURL();
//   };

//   const handleUndoDecal = () => {
//     getActiveFabricHandle()?.undoDecal();
//   };

//   const handleClearDecals = () => {
//     getActiveFabricHandle()?.clearDecals();
//   };

//   const handleStampDecal = (
//     u: number,
//     v: number,
//     hitObject: THREE.Object3D,
//     materialIndex: number | undefined,
//     resolvedTargetSide?: string,
//     resolvedLocalU?: number
//   ) => {
//     const shape = shapeTypeRef.current;
//     let targetSide: string;
//     let localU: number;

//     if (resolvedTargetSide !== undefined && resolvedLocalU !== undefined) {
//       targetSide = resolvedTargetSide;
//       localU = resolvedLocalU;
//     } else {
//       targetSide = currentSide;
//       localU = u;

//       let fallbackHitSide = 'front';
//       if (shape === 'cylinder') {
//         if (u >= 0.0 && u < 0.25) fallbackHitSide = 'back';
//         else if (u >= 0.25 && u < 0.5) fallbackHitSide = 'right';
//         else if (u >= 0.5 && u < 0.75) fallbackHitSide = 'front';
//         else fallbackHitSide = 'left';
//         localU = (u % 0.25) / 0.25;
//       } else {
//         if (['front', 'back', 'left', 'right', 'top'].includes(hitObject.name)) {
//           fallbackHitSide = hitObject.name;
//         } else {
//           const matIndex = materialIndex;
//           if (matIndex === 0) fallbackHitSide = 'right';
//           else if (matIndex === 1) fallbackHitSide = 'left';
//           else if (matIndex === 2) fallbackHitSide = 'top';
//           else if (matIndex === 4) fallbackHitSide = 'front';
//           else if (matIndex === 5) fallbackHitSide = 'back';
//         }
//       }

//       const currentZoneConfig = zones.find(z => zoneKey(z) === currentSide);

//       if (currentZoneConfig && currentZoneConfig.side === fallbackHitSide) {
//         targetSide = currentSide;
//       } else {
//         const matchingZone = zones.find(z => z.side === fallbackHitSide);
//         if (matchingZone) {
//           targetSide = zoneKey(matchingZone);
//         } else {
//           targetSide = fallbackHitSide;
//         }
//       }
//     }

//     // Physical side for imprint lookup
//     const matchingZoneForSide = zones.find(z => zoneKey(z) === targetSide);
//     const physicalSide = matchingZoneForSide ? matchingZoneForSide.side : targetSide;

//     // 3D imprint zone = allowed print area on the model
//     const imprintZone =
//       zones.find(z => {
//         const name = ((z.name || '') as string).toLowerCase();
//         return (
//           z.side === physicalSide &&
//           (z.source === '3d' ||
//             (z as any).zone_type === 'imprint' ||
//             name.includes('imprint'))
//         );
//       }) ||
//       zones.find(z => z.side === physicalSide && z.source === '3d') ||
//       zones.find(z => z.side === physicalSide);

//     // ── Always place at the center of the imprint zone ───────────────────────
//     // Express the target position as FRACTIONS (0..1) of the imprint zone
//     // rather than as raw pixels against *today's* canvas size. If this stamp
//     // requires switching to a different side tab first, the canvas can be
//     // rebuilt at a different pixel size (different background image aspect
//     // ratio) before the object is actually added — resolving to raw pixels up
//     // front used stale dimensions and could place (or clip) the decal in the
//     // wrong spot, which is why 3D-placed logos sometimes failed to show up.
//     let xFrac: number;
//     let yFrac: number;

//     if (imprintZone) {
//       xFrac = (imprintZone.x_percent + imprintZone.width_percent / 2) / 100;
//       yFrac = (imprintZone.y_percent + imprintZone.height_percent / 2) / 100;
//     } else {
//       // No zone defined — fall back to direct UV mapping
//       xFrac = localU;
//       yFrac = v;
//     }

//     const opacityVal = placeOpacity / 100;

//     // Build and add the fabric object using whatever the canvas size is AT THE
//     // MOMENT we actually add it (i.e. after any side switch has resolved).
//     const buildAndAddFabricObject = () => {
//       const canvasSize = fabricHandle2DRef.current?.getCanvasSize() ?? { width: 600, height: 600 };
//       const canvasX = xFrac * canvasSize.width;
//       const canvasY = yFrac * canvasSize.height;

//       if (placeType === 'text') {
//         const text = (placeText || 'Text').trim();
//         const fontSize = Math.round(placeSize * 0.25);

//         const unwarpedCanvas = renderTextToCanvas(text, placeFont, fontSize, placeColor, true, false);
//         const warpedCanvas = shape === 'cylinder' ? warpCylinder(unwarpedCanvas, 0.90, 0.12) : unwarpedCanvas;

//         const fObj = new FabricImage(warpedCanvas, {
//           left: canvasX,
//           top: canvasY,
//           originX: 'center',
//           originY: 'center',
//           scaleX: 0.5,
//           scaleY: 0.5,
//           angle: placeRotation,
//           opacity: opacityVal,
//           name: '__decal__'
//         });
//         (fObj as any)._unwarpedElement = unwarpedCanvas;

//         fabricHandle2DRef.current?.addStampedObject(fObj);
//         showToast(`Design stamped on ${targetSide.toUpperCase()}!`);
//         scheduleUpdate3D();
//       } else if (pendingLogoImg) {
//         const unwarpedCanvas = document.createElement('canvas');
//         unwarpedCanvas.width = pendingLogoImg.naturalWidth || pendingLogoImg.width;
//         unwarpedCanvas.height = pendingLogoImg.naturalHeight || pendingLogoImg.height;
//         const uCtx = unwarpedCanvas.getContext('2d');
//         if (uCtx) uCtx.drawImage(pendingLogoImg, 0, 0);

//         const warpedCanvas = shape === 'cylinder' ? warpCylinder(unwarpedCanvas, 0.90, 0.12) : unwarpedCanvas;
//         const scale = (placeSize * 0.25) / Math.max(warpedCanvas.width, warpedCanvas.height);

//         const fImg = new FabricImage(warpedCanvas, {
//           left: canvasX,
//           top: canvasY,
//           originX: 'center',
//           originY: 'center',
//           scaleX: scale,
//           scaleY: scale,
//           angle: placeRotation,
//           opacity: opacityVal,
//           name: '__decal__'
//         });
//         (fImg as any)._unwarpedElement = unwarpedCanvas;

//         fabricHandle2DRef.current?.addStampedObject(fImg);
//         showToast(`Design stamped on ${targetSide.toUpperCase()}!`);
//         scheduleUpdate3D();
//       } else {
//         showToast('Choose a logo or type text first!');
//       }
//     };

//     if (targetSide && targetSide !== currentSide) {
//       changeSideTab(targetSide);
//       // Wait for the side switch (async state update + canvas rebuild/restore)
//       // to actually land before resolving canvas size and adding the object.
//       setTimeout(buildAndAddFabricObject, 60);
//     } else {
//       buildAndAddFabricObject();
//     }
//   };


//   const handleSelectionChange = (obj: any) => {
//     setSelectedObject(obj);
//     if (obj) {
//       const v = Math.round((obj.opacity ?? 1) * 100);
//       setOpacity(v);
//     }
//     const handle = getActiveFabricHandle();
//     if (handle) {
//       setLayers(handle.getLayers());
//     }
//   };

//   const handleCanvasRender = useCallback(() => {
//     // Debounce: only run 3D texture sync once canvas activity settles (80ms)
//     if (canvasRenderDebounceRef.current) clearTimeout(canvasRenderDebounceRef.current);
//     canvasRenderDebounceRef.current = setTimeout(() => {
//       canvasRenderDebounceRef.current = null;

//       // Update layers UI (cheap — just reads object list)
//       const handle2D = fabricHandle2DRef.current;
//       if (handle2D) setLayers(handle2D.getLayers());

//       // Only sync 3D textures when the 3D viewport is visible
//       if (viewMode === '3d') {
//         update3DTextures();
//       }

//       // Schedule debounced auto-save for signed-in customers
//       if (isEmbed && customerSession && designsLoaded && !isRestoringDesignRef.current) {
//         scheduleAutosaveRef.current();
//       }
//     }, 80);
//   }, [update3DTextures, viewMode, isEmbed, customerSession, designsLoaded]);

//   const handleSetZones = (logo: DesignZone | null, text: DesignZone | null) => {
//     setLogoZone(logo);
//     setTextZone(text);
//   };

//   const handleToggleRemoveBgQuick = () => {
//     const active = getActiveFabricHandle();
//     const selectedImage = selectedObject?.type === 'image'
//       && selectedObject.name !== '__bg__'
//       && selectedObject.name !== '__zone__';

//     if (selectedImage) {
//       if (!active || !selectedObject.id) {
//         showToast('Could not find the selected image on the canvas.');
//         return;
//       }

//       void (async () => {
//         setIsRemovingBg(true);
//         showToast('Removing background... this may take a moment.');
//         try {
//           const output = await removeImageBackground(await getFabricImageBlob(selectedObject));
//           const dataUrl = await blobToDataUrl(output);
//           const otherCanvas = active === fabricHandle2DRef.current
//             ? fabricHandle3DRef.current
//             : fabricHandle2DRef.current;
//           const [updatedSelected, updatedOther] = await Promise.all([
//             active.replaceSelectedImageSource(dataUrl),
//             otherCanvas?.replaceImageSource(selectedObject.id, dataUrl) ?? false,
//           ]);
//           if (!updatedSelected && !updatedOther) {
//             throw new Error('Could not update the selected logo.');
//           }
//           fabricHandle2DRef.current?.cacheCurrentSide();
//           fabricHandle3DRef.current?.cacheCurrentSide();
//           scheduleUpdate3D();
//           showToast('Background removed!');
//         } catch (error) {
//           console.error('Bg removal error:', error);
//           showToast(error instanceof Error ? error.message : 'Failed to remove the background.');
//         } finally {
//           setIsRemovingBg(false);
//         }
//       })();
//       return;
//     }

//     if (selectedObject) {
//       showToast('Select an image layer to remove its background, or deselect it to set automatic removal for the next upload.');
//       return;
//     }

//     const next = !removeBgEnabled;
//     setRemoveBgEnabled(next);
//     showToast(next
//       ? 'Background removal enabled for the next upload. Select a logo and use Remove BG to process it now.'
//       : 'Background removal disabled.');
//   };

//   const unitPrice = 14.24;
//   const decorationPrice = 1.25;
//   const setupFee = 35;
//   const shippingEstimate = 4;
//   // const totalPrice = quantity * unitPrice + setupFee + shippingEstimate;

//   const zones2D = useMemo(() => zones.filter(z => z.source !== '3d'), [zones]);
//   const zones3D = useMemo(() => zones.filter(z => z.source === '3d'), [zones]);
//   const buildDesignSnapshot = useCallback(async () => {
//     fabricHandle2DRef.current?.snapshotCurrentSide();
//     const rawSideObjects: Record<string, any[]> = {};
//     const signatureParts: Record<string, any[]> = {};
//     Object.entries(sideObjects2DRef.current).forEach(([side, items]) => {
//       if (Array.isArray(items) && items.length > 0) {
//         rawSideObjects[side] = JSON.parse(JSON.stringify(items));
//         signatureParts[side] = items.map((o: any) => ({
//           id: o.id,
//           name: o.name,
//           left: Math.round((o.left || 0) * 10) / 10,
//           top: Math.round((o.top || 0) * 10) / 10,
//           scaleX: Math.round((o.scaleX || 1) * 1000) / 1000,
//           scaleY: Math.round((o.scaleY || 1) * 1000) / 1000,
//           angle: Math.round((o.angle || 0) * 10) / 10,
//           opacity: Math.round((o.opacity ?? 1) * 100) / 100,
//           flipX: !!o.flipX,
//           flipY: !!o.flipY,
//           srcLen: typeof o._sourceDataUrl === 'string' ? o._sourceDataUrl.length : 0,
//         }));
//       }
//     });

//     const payload = {
//       color_name: productColorName || 'Default',
//       imprint_method: imprintMethod,
//       imprint_color: imprintColor,
//       pms_number: pmsNumber,
//       active_side: currentSide,
//       design_data: {
//         sideObjects: rawSideObjects,
//         imprintLocations,
//         imprintLocationCount,
//       },
//     };

//     const signature = JSON.stringify({
//       color_name: payload.color_name,
//       imprint_method: payload.imprint_method,
//       imprint_color: payload.imprint_color,
//       pms_number: payload.pms_number,
//       active_side: payload.active_side,
//       imprintLocations,
//       imprintLocationCount,
//       sides: signatureParts,
//     });

//     const layerCount = Object.values(rawSideObjects).reduce((sum, items) => sum + items.length, 0);
//     let thumbnail: string | null = null;
//     try {
//       const snap = fabricHandle2DRef.current?.getSnapshot();
//       thumbnail = await createCompactThumbnail(snap);
//     } catch {
//       thumbnail = null;
//     }

//     return { payload, signature, layerCount, thumbnail };
//   }, [productColorName, imprintMethod, imprintColor, pmsNumber, currentSide, imprintLocations, imprintLocationCount]);

//   const applySavedDesign = useCallback((design: SavedDesignSummary, notify = true) => {
//     const sideData = design.design_data?.sideObjects || {};
//     isRestoringDesignRef.current = true;

//     // Clear existing side caches and repopulate from saved design
//     const nextSides: Record<string, any[]> = {};
//     Object.entries(sideData).forEach(([side, items]) => {
//       if (Array.isArray(items)) {
//         nextSides[side] = JSON.parse(JSON.stringify(items));
//       }
//     });
//     sideObjects2DRef.current = nextSides;
//     sideObjects3DRef.current = JSON.parse(JSON.stringify(nextSides));
//     sideThumbnails2DRef.current = {};
//     sideThumbnails3DRef.current = {};

//     if (design.color_name) {
//       handleProductColorChange(design.color_name);
//     }
//     if (design.imprint_method) setImprintMethod(design.imprint_method);
//     if (design.imprint_color) setImprintColor(design.imprint_color);
//     if (design.pms_number) setPmsNumber(design.pms_number);
//     if (design.design_data?.imprintLocations) {
//       setImprintLocations(design.design_data.imprintLocations);
//     }
//     if (typeof design.design_data?.imprintLocationCount === 'number') {
//       setImprintLocationCount(design.design_data.imprintLocationCount);
//     }

//     const targetSide = design.active_side || currentSide;
//     const targetObjects = nextSides[targetSide] || [];

//     if (targetSide !== currentSide) {
//       pendingRestoreSideRef.current = { side: targetSide, objects: targetObjects };
//       changeSideTab(targetSide);
//       setTimeout(() => {
//         const pending = pendingRestoreSideRef.current;
//         if (pending) {
//           pendingRestoreSideRef.current = null;
//           fabricHandle2DRef.current?.restoreObjects(pending.objects);
//         }
//         setTimeout(() => {
//           isRestoringDesignRef.current = false;
//           lastDecalHashRef.current = '';
//           update3DTextures();
//         }, 120);
//       }, 120);
//     } else {
//       fabricHandle2DRef.current?.restoreObjects(targetObjects);
//       setTimeout(() => {
//         isRestoringDesignRef.current = false;
//         lastDecalHashRef.current = '';
//         update3DTextures();
//       }, 120);
//     }

//     // Update last saved signature so restoring does not immediately trigger a redundant autosave
//     const sigSides: Record<string, any[]> = {};
//     Object.entries(nextSides).forEach(([side, items]) => {
//       if (items.length > 0) {
//         sigSides[side] = items.map((o: any) => ({
//           id: o.id,
//           name: o.name,
//           left: Math.round((o.left || 0) * 10) / 10,
//           top: Math.round((o.top || 0) * 10) / 10,
//           scaleX: Math.round((o.scaleX || 1) * 1000) / 1000,
//           scaleY: Math.round((o.scaleY || 1) * 1000) / 1000,
//           angle: Math.round((o.angle || 0) * 10) / 10,
//           opacity: Math.round((o.opacity ?? 1) * 100) / 100,
//           flipX: !!o.flipX,
//           flipY: !!o.flipY,
//           srcLen: typeof o._sourceDataUrl === 'string' ? o._sourceDataUrl.length : 0,
//         }));
//       }
//     });
//     lastSavedSignatureRef.current = JSON.stringify({
//       color_name: design.color_name || productColorName || 'Default',
//       imprint_method: design.imprint_method || imprintMethod,
//       imprint_color: design.imprint_color || imprintColor,
//       pms_number: design.pms_number || pmsNumber,
//       active_side: targetSide,
//       imprintLocations: design.design_data?.imprintLocations || imprintLocations,
//       imprintLocationCount: design.design_data?.imprintLocationCount ?? imprintLocationCount,
//       sides: sigSides,
//     });

//     if (notify) {
//       showToast(design.is_autosave ? 'Restored your last saved design.' : `Restored "${design.name}".`);
//     }
//   }, [currentSide, imprintColor, imprintLocationCount, imprintLocations, imprintMethod, pmsNumber, productColorName, showToast, update3DTextures]);

//   const performAutosave = useCallback(async () => {
//     if (!isEmbed || !customerSession || !product.embed_token || isRestoringDesignRef.current) return;
//     if (!imagesReady) return;
//     const { payload, signature, layerCount, thumbnail } = await buildDesignSnapshot();
//     if (signature === lastSavedSignatureRef.current) return;
//     if (layerCount === 0 && !savedAutosave) return;

//     setDesignSaveStatus('saving');
//     try {
//       const response = await customerApiFetch(`/api/embed/products/${product.id}/customer/designs/`, {
//         method: 'POST',
//         headers: { 'Content-Type': 'application/json' },
//         body: JSON.stringify({
//           embed_token: product.embed_token,
//           is_autosave: true,
//           thumbnail,
//           ...payload,
//         }),
//       });
//       const data = await response.json();
//       if (!response.ok) throw new Error(data.error || 'Could not auto-save design.');
//       lastSavedSignatureRef.current = signature;
//       setSavedAutosave({ ...data, design_data: payload.design_data });
//       setLastSavedAt(data.updated_at);
//       setDesignSaveStatus('saved');
//     } catch (error) {
//       console.error('Auto-save failed:', error);
//       setDesignSaveStatus('error');
//     }
//   }, [buildDesignSnapshot, customerSession, imagesReady, isEmbed, product.embed_token, product.id, savedAutosave]);

//   const scheduleAutosaveRef = useRef<() => void>(() => {});
//   scheduleAutosaveRef.current = () => {
//     if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
//     autosaveTimerRef.current = setTimeout(() => {
//       autosaveTimerRef.current = null;
//       void performAutosave();
//     }, 2200);
//   };

//   useEffect(() => {
//     return () => {
//       if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
//     };
//   }, []);

//   // Load saved designs when customer logs in for this product
//   useEffect(() => {
//     if (!isEmbed || !customerSession || !product.embed_token) {
//       setSavedAutosave(null);
//       setSavedSnapshots([]);
//       setDesignsLoaded(false);
//       setDesignSaveStatus('idle');
//       setLastSavedAt(null);
//       hasAutoRestoredRef.current = false;
//       lastSavedSignatureRef.current = '';
//       setShowHistoryDrawer(false);
//       return;
//     }

//     let active = true;
//     setDesignsLoading(true);
//     const url = `/api/embed/products/${product.id}/customer/designs/?embed_token=${encodeURIComponent(product.embed_token)}`;
//     void customerApiFetch(url)
//       .then(async response => {
//         const data = await response.json();
//         if (!response.ok) throw new Error(data.error || 'Could not load saved designs.');
//         if (!active) return;
//         const autosave: SavedDesignSummary | null = data.autosave || null;
//         setSavedAutosave(autosave);
//         setSavedSnapshots(Array.isArray(data.snapshots) ? data.snapshots : []);
//         if (autosave) {
//           setLastSavedAt(autosave.updated_at);
//           setDesignSaveStatus('saved');
//         }
//         setDesignsLoaded(true);
//       })
//       .catch(error => {
//         if (active) {
//           console.error('Could not load saved designs:', error);
//           setDesignsLoaded(true);
//         }
//       })
//       .finally(() => {
//         if (active) setDesignsLoading(false);
//       });

//     return () => { active = false; };
//   }, [customerSession, isEmbed, product.embed_token, product.id]);

//   // Automatically restore latest saved design once images are ready after login
//   useEffect(() => {
//     if (!isEmbed || !customerSession || !designsLoaded || !imagesReady) return;
//     if (hasAutoRestoredRef.current) return;
//     hasAutoRestoredRef.current = true;
//     if (!savedAutosave || savedAutosave.layer_count === 0) return;
//     const timer = setTimeout(() => {
//       applySavedDesign(savedAutosave, true);
//     }, 180);
//     return () => clearTimeout(timer);
//   }, [applySavedDesign, customerSession, designsLoaded, imagesReady, isEmbed, savedAutosave]);

//   // Auto-save when customer changes color or imprint settings
//   useEffect(() => {
//     if (!isEmbed || !customerSession || !designsLoaded || !imagesReady || isRestoringDesignRef.current) return;
//     scheduleAutosaveRef.current();
//   }, [customerSession, designsLoaded, imagesReady, imprintColor, imprintLocationCount, imprintLocations, imprintMethod, isEmbed, pmsNumber, productColorName]);

//   const handleSaveSnapshot = async (customName: string): Promise<boolean> => {
//     if (!product.embed_token || !customerSession) return false;
//     setSavingSnapshot(true);
//     try {
//       const { payload, thumbnail, signature } = await buildDesignSnapshot();
//       const snapshotName = customName || `${payload.color_name} · ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
//       const response = await customerApiFetch(`/api/embed/products/${product.id}/customer/designs/`, {
//         method: 'POST',
//         headers: { 'Content-Type': 'application/json' },
//         body: JSON.stringify({
//           embed_token: product.embed_token,
//           name: snapshotName,
//           is_autosave: false,
//           thumbnail,
//           ...payload,
//         }),
//       });
//       const data = await response.json();
//       if (!response.ok) throw new Error(data.error || 'Could not save snapshot.');
//       lastSavedSignatureRef.current = signature;
//       setSavedSnapshots(current => [data, ...current].slice(0, 30));
//       setLastSavedAt(data.updated_at);
//       setDesignSaveStatus('saved');
//       showToast(`Saved "${data.name}".`);
//       return true;
//     } catch (error) {
//       showToast(error instanceof Error ? error.message : 'Could not save design version.');
//       return false;
//     } finally {
//       setSavingSnapshot(false);
//     }
//   };

//   const handleRestoreDesign = async (design: SavedDesignSummary) => {
//     if (!product.embed_token || !customerSession) return;
//     setRestoringDesignId(design.id);
//     try {
//       let fullDesign = design;
//       if (!design.design_data) {
//         const response = await customerApiFetch(
//           `/api/embed/products/${product.id}/customer/designs/${design.id}/?embed_token=${encodeURIComponent(product.embed_token)}`
//         );
//         const data = await response.json();
//         if (!response.ok) throw new Error(data.error || 'Could not load saved design.');
//         fullDesign = data;
//       }
//       if (viewMode === 'video') setViewMode('2d');
//       applySavedDesign(fullDesign, true);
//       setShowHistoryDrawer(false);
//     } catch (error) {
//       showToast(error instanceof Error ? error.message : 'Could not restore saved design.');
//     } finally {
//       setRestoringDesignId(null);
//     }
//   };

//   const handleDeleteDesign = async (designId: number) => {
//     if (!product.embed_token || !customerSession) return;
//     try {
//       const response = await customerApiFetch(
//         `/api/embed/products/${product.id}/customer/designs/${designId}/?embed_token=${encodeURIComponent(product.embed_token)}`,
//         { method: 'DELETE' }
//       );
//       if (!response.ok) {
//         const data = await response.json().catch(() => ({}));
//         throw new Error(data.error || 'Could not delete saved design.');
//       }
//       if (savedAutosave?.id === designId) {
//         setSavedAutosave(null);
//         lastSavedSignatureRef.current = '';
//       } else {
//         setSavedSnapshots(current => current.filter(item => item.id !== designId));
//       }
//       showToast('Saved design removed.');
//     } catch (error) {
//       showToast(error instanceof Error ? error.message : 'Could not delete saved design.');
//     }
//   };

//   const activeColorVideoInfo = getColorVideoInfo(activeColorName);
//   const currentVideoUrl = activeColorVideoInfo.videoUrl;
//   const activeVideoStatus = activeColorVideoInfo.status;
//   const activeVideoError = activeColorVideoInfo.error;
//   const activeColorHex = getColorHex(activeColorName);
//   const activeColorThumbnail = getColorThumbnail(activeColorName);
//   const activeColorIsPersonalized = activeColorVideoInfo.isPersonalized;
//   if (requiresInitialCustomerAuth && product.embed_token) {
//     return (
//       <div className="studio-customizer">
//         <CustomerAuthModal
//           productId={product.id}
//           embedToken={product.embed_token}
//           required
//           onAuthenticated={session => {
//             setCustomerSession(session);
//             setShowCustomerAuth(false);
//             showToast(`Signed in as ${session.email}.`);
//           }}
//         />
//       </div>
//     );
//   }

//   return (
//     <div className="studio-customizer">

//       <header className="studio-topbar">
//         <button type="button" className="studio-brand" onClick={onBack}>
//           <span><Layers size={18} /></span>
//           <strong>{isEmbed ? (clientName || 'Neura 3D') : 'Neura 3D'}</strong>
//         </button>
//         <div className="studio-title-divider" />
//         <div className="studio-product-heading">
//           <strong>{product.name}</strong>
//         </div>
//         {presentationProducts && onPresentationProductChange && (
//           <label className="studio-presentation-picker">
//             <span>Demo product</span>
//             <select
//               aria-label="Select a Demo product"
//               value={product.id}
//               onChange={event => {
//                 const nextProduct = presentationProducts.find(item => item.id === Number(event.target.value));
//                 if (nextProduct) onPresentationProductChange(nextProduct);
//               }}
//             >
//               {presentationProducts.map(item => (
//                 <option key={item.id} value={item.id}>{item.name}</option>
//               ))}
//             </select>
//           </label>
//         )}

//         {/* ── 2D / 3D / AI video toggle ── */}
//         <div className="topbar-view-toggle">
//           <button
//             type="button"
//             className={`topbar-view-btn ${viewMode === '2d' ? 'active' : ''}`}
//             onClick={() => {
//               // Snapshot the live canvas state BEFORE toggling. FabricCanvas2D no
//               // longer remounts on viewMode change (that was the source of the
//               // "logo jumps on toggle" bug), but caching here keeps the side
//               // thumbnails / 3D texture cache fresh regardless.
//               fabricHandle2DRef.current?.cacheCurrentSide();
//               fabricHandle3DRef.current?.cacheCurrentSide();
//               setViewMode('2d');
//             }}
//           >
//             2D View
//           </button>
//           {canUse3DView && (
//             <button
//               type="button"
//               className={`topbar-view-btn ${viewMode === '3d' ? 'active' : ''}`}
//               onClick={() => {
//                 fabricHandle2DRef.current?.cacheCurrentSide();
//                 fabricHandle3DRef.current?.cacheCurrentSide();
//                 setViewMode('3d');
//                 queueMicrotask(() => update3DTextures());
//               }}
//             >
//               3D View
//             </button>
//           )}
//           {canUseVideoView && (
//             <button
//               type="button"
//               className={`topbar-view-btn ${viewMode === 'video' ? 'active' : ''}`}
//               onClick={() => {
//                 fabricHandle2DRef.current?.cacheCurrentSide();
//                 fabricHandle3DRef.current?.cacheCurrentSide();
//                 setViewMode('video');
//               }}
//             >
//               Video View
//             </button>
//           )}
//         </div>

//         <div className="studio-top-actions">
//           {isEmbed && (
//             <div className="studio-customer-account">
//               {customerSession ? (
//                 <>
//                   <span title={customerSession.email}>{customerSession.name || customerSession.email}</span>
//                   <button
//                     type="button"
//                     onClick={() => {
//                       clearCustomerSession();
//                       setCustomerSession(null);
//                       showToast('You have signed out.');
//                     }}
//                     aria-label="Sign out of customer account"
//                     title="Sign out"
//                   >
//                     <LogOut size={15} />
//                   </button>
//                 </>
//               ) : (
//                 <button type="button" onClick={() => setShowCustomerAuth(true)}>
//                   Sign in
//                 </button>
//               )}
//             </div>
//           )}
//           {viewMode === '2d' && (
//             <button
//               type="button"
//               className={`studio-zone-visibility-btn ${showImprintArea ? 'active' : ''}`}
//               onClick={() => setShowImprintArea((visible) => !visible)}
//               aria-pressed={showImprintArea}
//               aria-label={showImprintArea ? 'Hide imprint zones' : 'Show imprint zones'}
//               title={showImprintArea ? 'Hide imprint zones' : 'Show imprint zones'}
//             >
//               {showImprintArea ? <Eye size={15} /> : <EyeOff size={15} />}
//               <span>{showImprintArea ? 'Hide zones' : 'Show zones'}</span>
//             </button>
//           )}
//           {/* ── Undo / Redo ── */}
//           <button
//             type="button"
//             className={`studio-history-btn ${!canUndo ? 'disabled' : ''}`}
//             title="Undo (Ctrl+Z)"
//             disabled={!canUndo}
//             onClick={() => fabricHandle2DRef.current?.undo()}
//           >
//             <Undo2 size={15} />
//           </button>
//           <button
//             type="button"
//             className={`studio-history-btn ${!canRedo ? 'disabled' : ''}`}
//             title="Redo (Ctrl+Y)"
//             disabled={!canRedo}
//             onClick={() => fabricHandle2DRef.current?.redo()}
//           >
//             <Redo2 size={15} />
//           </button>
//           <span className="studio-toolbar-divider" />
//           {!isEmbed && (
//             <button type="button" className="studio-admin-btn" onClick={onBack}>
//               <LayoutGrid size={15} />Admin
//             </button>
//           )}
//           <span className="studio-toolbar-divider" />
//           {isEmbed && customerSession && (
//             <button
//               type="button"
//               className={`studio-history-drawer-btn ${showHistoryDrawer ? 'active' : ''}`}
//               onClick={() => setShowHistoryDrawer(true)}
//               title="View saved designs and videos"
//             >
//               <History size={15} />
//               <span>History</span>
//               {(savedSnapshots.length + (savedAutosave ? 1 : 0) + customerVideoJobs.length) > 0 && (
//                 <em className="studio-history-count">
//                   {savedSnapshots.length + (savedAutosave ? 1 : 0) + customerVideoJobs.length}
//                 </em>
//               )}
//               <i className={`studio-save-dot is-${designSaveStatus}`} aria-hidden="true" />
//             </button>
//           )}
//           <button
//             type="button"
//             className="studio-pdf-btn"
//             title="Export PDF Spec Sheet"
//             onClick={handleFinishDesign}
//           >
//             <Download size={15} />Export
//           </button>
//           <span className="studio-toolbar-divider" />

//           {/* ── Download menu (2D / 3D / Both) ── */}
//           <div className="studio-download-wrap" ref={downloadMenuRef}>
//             <button
//               type="button"
//               className="studio-finish-topbar-btn"
//               onClick={() => setShowDownloadMenu(v => !v)}
//             >
//               <Download size={15} /> Download <ChevronDown size={14} />
//             </button>
//             {showDownloadMenu && (
//               <div className="studio-download-menu">
//                 <button type="button" onClick={() => handleDownloadChoice('2d')}>2D Design (PNG)</button>
//                 <button type="button" onClick={() => handleDownloadChoice('3d')}>3D Preview (PNG)</button>
//                 <button type="button" onClick={() => handleDownloadChoice('both')}>Both</button>
//               </div>
//             )}
//           </div>

//           {/* ── Email (2D + 3D attached) ── */}
//           <button
//             type="button"
//             className="studio-finish-topbar-btn studio-email-btn"
//             onClick={handleEmailDesign}
//           >
//             <Mail size={15} /> Email
//           </button>
//         </div>
//       </header>

//       {!imagesReady ? (
//         <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, height: '100%', gap: '1rem', color: '#64748b' }}>
//           <Loader2 size={48} style={{ animation: 'spin 1s linear infinite' }} />
//           <p style={{ fontWeight: 500, fontSize: '1.2rem' }}>Preparing Product Editor...</p>
//           <style>{`
//             @keyframes spin {
//               from { transform: rotate(0deg); }
//               to { transform: rotate(360deg); }
//             }
//           `}</style>
//         </div>
//       ) : (
//         <><div className={`studio-workspace ${viewMode === 'video' ? 'video-mode' : ''}`}>
//           {viewMode !== 'video' && <LeftSidebar
//             customText={customText}
//             setCustomText={setCustomText}
//             textFont={textFont}
//             setTextFont={setTextFont}
//             textSize={textSize}
//             setTextSize={setTextSize}
//             textColor={textColor}
//             setTextColor={setTextColor}
//             onAddText={handleAddText}
//             onLogoUpload={handleLogoUpload}
//             selectedObject={selectedObject}
//             opacity={opacity}
//             onOpacityChange={handleOpacityChange}
//             onBringFront={() => getActiveFabricHandle()?.bringFront()}
//             onSendBack={() => getActiveFabricHandle()?.sendBack()}
//             onDeleteObject={() => getActiveFabricHandle()?.deleteSelected()}
//             currentSide={currentSide}
//             onSideChange={changeSideTab}
//             productColorName={productColorName}
//             setProductColorName={handleProductColorChange}
//             baseColorName={product.color_name}
//             baseColorHex={product.color_hex}
//             imprintLocationCount={imprintLocationCount}
//             setImprintLocationCount={setImprintLocationCount}
//             imprintLocations={imprintLocations}
//             setImprintLocations={setImprintLocations}
//             imprintMethod={imprintMethod}
//             setImprintMethod={setImprintMethod}
//             imprintColor={imprintColor}
//             setImprintColor={setImprintColor}
//             pmsNumber={pmsNumber}
//             setPmsNumber={setPmsNumber}
//             showImprintArea={showImprintArea}
//             setShowImprintArea={setShowImprintArea}
//             availableImprintMethods={product.imprint_methods || []}
//             productMaterial={product.material}
//             placementMode={placementMode}
//             setPlacementMode={setPlacementMode}
//             placeType={placeType}
//             setPlaceType={setPlaceType}
//             placeText={placeText}
//             setPlaceText={setPlaceText}
//             placeFont={placeFont}
//             setPlaceFont={setPlaceFont}
//             placeColor={placeColor}
//             setPlaceColor={setPlaceColor}
//             onLogo3DUpload={handleLogo3DUpload}
//             onUndoDecal={handleUndoDecal}
//             onClearDecals={handleClearDecals}
//             logo3DName={logo3DName}
//             removeBgEnabled={removeBgEnabled}
//             setRemoveBgEnabled={setRemoveBgEnabled}
//             isRemovingBg={isRemovingBg}
//             zones={zones}
//             colorVariants={product.color_variants}
//             activeZoneDecorationMethods={
//               // Collect all decoration_methods from ALL zones on the product and flatten/dedupe
//               Array.from(new Set(
//                 zones
//                   .filter(z => (z.decoration_methods?.length ?? 0) > 0)
//                   .flatMap(z => z.decoration_methods ?? [])
//               ))
//             } />}

//           <main className="studio-main">

//             <div
//               className="studio-2d-viewport-container"
//               style={viewMode === '2d' ? { display: 'flex' } : { display: 'none' }}
//             >
//               <FabricCanvas2D
//                 ref={fabricHandle2DRef}
//                 product={displayProduct}
//                 currentSide={currentSide}
//                 physicalSide={zones.find(zone => zoneKey(zone) === currentSide)?.side || currentSide}
//                 selectedZoneId={selectedZoneId}
//                 zones={zones}
//                 sideObjects={sideObjects2DRef}
//                 sideThumbnails={sideThumbnails3DRef}
//                 onSelectionChange={handleSelectionChange}
//                 onCanvasRender={handleCanvasRender}
//                 onSetZones={handleSetZones}
//                 showToast={showToast}
//                 showImprintArea={showImprintArea}
//                 onBackgroundLoaded={() => {
//                   if (!shapeTypeRef.current) {
//                     shapeTypeRef.current = 'cylinder';
//                   }
//                 }}
//                 onObjectModified={handleObjectModified}
//                 onHistoryChange={handleHistoryChange}
//                 viewMode={viewMode} />
//             </div>

//             <div style={{ display: viewMode === '3d' ? 'block' : 'none', width: '100%', height: '100%' }}>
//               <ThreeViewport
//                 product={displayProduct}
//                 currentSide={currentSide}
//                 zones={zones3D}
//                 dominantColor={dominantColor}
//                 preloadedImages={preloadedImages}
//                 imagesReady={imagesReady}
//                 cylinderCanvas={getCylinderCanvas()}
//                 textures={texturesRef}
//                 sideThumbnails={sideThumbnails3DRef}
//                 onThreeReady={(sceneRef) => { threeSceneRef.current = sceneRef; }}
//                 onShapeResolved={(shape) => { shapeTypeRef.current = shape; }}
//                 onModelBuilt={() => {
//                   update3DTextures();
//                 }}
//                 onSideChange={changeSideTab}
//                 imprintMethod={imprintMethod}
//                 placementMode={placementMode}
//                 placeSize={placeSize}
//                 onStampDecal={handleStampDecal}
//                 onRequestRender={(fn) => { requestRenderRef.current = fn; }} />
//             </div>

//             <div className="studio-video-viewport" style={{ display: viewMode === 'video' ? 'flex' : 'none' }}>
//               <div className="studio-video-shell">
//                 <div className="studio-video-header">
//                   <div className="studio-video-header-title">
//                     <span
//                       className="studio-video-color-dot"
//                       style={{ backgroundColor: activeColorHex }}
//                       aria-hidden="true"
//                     />
//                     <div>
//                       <strong>{activeColorName}</strong>
//                       <span>
//                         {readyVideosCount} of {colorVideoEntries.length} color{colorVideoEntries.length === 1 ? '' : 's'} ready
//                         {generatingVideosCount > 0 ? ` · ${generatingVideosCount} generating` : ''}
//                       </span>
//                     </div>
//                   </div>
//                   <div className="studio-video-header-actions">
//                     {generatingVideosCount > 0 && (
//                       <span className="studio-video-pill generating">
//                         <Loader2 size={13} className="studio-video-spinner" />
//                         {generatingVideosCount} in progress
//                       </span>
//                     )}
//                     {isEmbed && hasVideoSources && Boolean(product.embed_token) && !hasActiveOrCompletedCustomerVideo && (
//                       <button
//                         type="button"
//                         className="studio-video-generate-btn"
//                         onClick={() => beginCustomerVideoGeneration(activeColorName)}
//                         disabled={startingVideoGeneration || Boolean(customerSession && !customerVideosLoaded)}
//                       >
//                         {latestCustomerVideo?.status === 'failed'
//                           ? <><RefreshCw size={15} /> Retry {activeColorName} video</>
//                           : <><Sparkles size={15} /> Generate {activeColorName} video</>}
//                       </button>
//                     )}
//                     {currentVideoUrl && (
//                       <a
//                         className="studio-video-download-btn"
//                         href={resolveMediaUrl(currentVideoUrl)}
//                         download={`${product.name}-${activeColorName}.mp4`}
//                         target="_blank"
//                         rel="noreferrer"
//                       >
//                         <Download size={15} />
//                         Download
//                       </a>
//                     )}
//                   </div>
//                 </div>

//                 <div className="studio-video-stage">
//                   {currentVideoUrl ? (
//                     <div className="studio-video-player-wrap">
//                       <span className="studio-video-stage-badge">
//                         <span
//                           className="studio-video-color-dot sm"
//                           style={{ backgroundColor: activeColorHex }}
//                           aria-hidden="true"
//                         />
//                         {activeColorName}
//                         <i aria-hidden="true">·</i>
//                         {activeColorIsPersonalized ? 'Your custom video' : 'Product preview'}
//                       </span>
//                       <video
//                         key={currentVideoUrl}
//                         className="studio-video-player"
//                         src={resolveMediaUrl(currentVideoUrl)}
//                         poster={activeColorThumbnail || resolveMediaUrl(displayProduct.image_url)}
//                         controls
//                         loop
//                         muted
//                         playsInline
//                         preload="metadata"
//                         aria-label={`${product.name} ${activeColorName} AI-generated product video`}
//                       />
//                     </div>
//                   ) : (
//                     <div className={`studio-video-empty ${activeVideoStatus === 'failed' ? 'is-failed' : ''} ${activeVideoStatus === 'generating' ? 'is-generating' : ''}`}>
//                       {activeColorThumbnail && (
//                         <div className="studio-video-empty-preview">
//                           <img src={activeColorThumbnail} alt={`${product.name} in ${activeColorName}`} />
//                           {activeVideoStatus === 'generating' && (
//                             <span className="studio-video-empty-ring">
//                               <Loader2 size={26} className="studio-video-spinner" />
//                             </span>
//                           )}
//                         </div>
//                       )}
//                       {!activeColorThumbnail && (
//                         <div className="studio-video-empty-icon">
//                           {activeVideoStatus === 'generating'
//                             ? <Loader2 size={28} className="studio-video-spinner" />
//                             : activeVideoStatus === 'failed'
//                               ? <AlertCircle size={28} />
//                               : <Film size={28} />}
//                         </div>
//                       )}
//                       <strong>
//                         {activeVideoStatus === 'generating'
//                           ? `Generating ${activeColorName} video...`
//                           : activeVideoStatus === 'failed'
//                             ? `${activeColorName} video failed`
//                             : isEmbed
//                               ? (hasVideoSources ? `No video for ${activeColorName} yet` : `No images for ${activeColorName}`)
//                               : `No AI video for ${activeColorName} yet`}
//                       </strong>
//                       <span>
//                         {activeVideoStatus === 'generating'
//                           ? 'You can switch to another color and keep creating videos — this preview updates automatically when ready.'
//                           : activeVideoStatus === 'failed'
//                             ? (activeVideoError || 'Something went wrong. Please retry generating this color.')
//                             : isEmbed
//                               ? (hasVideoSources
//                                 ? `Generate a personalized video using your current logo placement on every available view of ${activeColorName}.`
//                                 : 'This color does not have source product images uploaded yet.')
//                               : 'Video generation is available to signed-in customers in the storefront.'}
//                       </span>
//                       {isEmbed && hasVideoSources && Boolean(product.embed_token) && !hasActiveOrCompletedCustomerVideo && (
//                         <button
//                           type="button"
//                           className="studio-video-generate-btn"
//                           onClick={() => beginCustomerVideoGeneration(activeColorName)}
//                           disabled={startingVideoGeneration || Boolean(customerSession && !customerVideosLoaded)}
//                         >
//                           {latestCustomerVideo?.status === 'failed'
//                             ? <><RefreshCw size={15} /> Retry video generation</>
//                             : <><Sparkles size={15} /> Generate {activeColorName} video</>}
//                         </button>
//                       )}
//                       {!customerSession && isEmbed && (
//                         <span className="studio-customer-video-note">Sign in to save and track your generated videos.</span>
//                       )}
//                     </div>
//                   )}
//                 </div>

//                 {colorVideoEntries.length > 0 && (
//                   <div className="studio-color-video-panel" aria-label="Videos by color">
//                     <div className="studio-color-video-panel-head">
//                       <div>
//                         <strong>Color videos</strong>
//                         <span>
//                           {isEmbed
//                             ? 'Select a color to preview or generate its own video with your design.'
//                             : 'Select a color to preview its video.'}
//                         </span>
//                       </div>
//                       <span className="studio-color-video-count">
//                         {readyVideosCount} / {colorVideoEntries.length} ready
//                       </span>
//                     </div>

//                     <div className="studio-color-video-grid">
//                       {colorVideoEntries.map(entry => {
//                         const isSelected = entry.colorName === activeColorName;
//                         const thumb = getColorThumbnail(entry.colorName);
//                         const hex = getColorHex(entry.colorName);
//                         const statusLabel = entry.status === 'generating'
//                           ? 'Generating'
//                           : entry.status === 'failed'
//                             ? 'Failed'
//                             : entry.hasReadyVideo
//                               ? 'Ready'
//                               : !entry.hasSources
//                                 ? 'No images'
//                                 : 'Not generated';
//                         const statusClass = entry.status === 'generating'
//                           ? 'generating'
//                           : entry.status === 'failed'
//                             ? 'failed'
//                             : entry.hasReadyVideo
//                               ? 'ready'
//                               : 'idle';

//                         return (
//                           <div
//                             key={entry.colorName}
//                             role="button"
//                             tabIndex={0}
//                             aria-pressed={isSelected}
//                             className={`studio-color-video-card ${isSelected ? 'is-selected' : ''} is-${statusClass}`}
//                             onClick={() => {
//                               handleProductColorChange(entry.colorName);
//                               setSelectedCustomerVideoId(entry.customerJob?.id ?? null);
//                             }}
//                             onKeyDown={event => {
//                               if (event.key === 'Enter' || event.key === ' ') {
//                                 event.preventDefault();
//                                 handleProductColorChange(entry.colorName);
//                                 setSelectedCustomerVideoId(entry.customerJob?.id ?? null);
//                               }
//                             }}
//                           >
//                             <div className="studio-color-video-thumb">
//                               {thumb ? (
//                                 <img src={thumb} alt={entry.colorName} />
//                               ) : (
//                                 <span
//                                   className="studio-color-video-thumb-fill"
//                                   style={{ backgroundColor: hex }}
//                                 />
//                               )}
//                               <span
//                                 className="studio-color-video-swatch"
//                                 style={{ backgroundColor: hex }}
//                                 aria-hidden="true"
//                               />
//                               {entry.hasReadyVideo && (
//                                 <span className="studio-color-video-play" aria-hidden="true">
//                                   <Play size={12} fill="currentColor" />
//                                 </span>
//                               )}
//                               {entry.status === 'generating' && (
//                                 <span className="studio-color-video-play is-spin" aria-hidden="true">
//                                   <Loader2 size={13} className="studio-video-spinner" />
//                                 </span>
//                               )}
//                             </div>

//                             <div className="studio-color-video-meta">
//                               <strong title={entry.colorName}>{entry.colorName}</strong>
//                               <span className={`studio-color-video-status is-${statusClass}`}>
//                                 {statusClass === 'ready' && <CheckCircle2 size={12} />}
//                                 {statusClass === 'generating' && <Loader2 size={12} className="studio-video-spinner" />}
//                                 {statusClass === 'failed' && <AlertCircle size={12} />}
//                                 {statusLabel}
//                               </span>
//                             </div>

//                             <div className="studio-color-video-card-action">
//                               {entry.canGenerate ? (
//                                 <button
//                                   type="button"
//                                   className={`studio-color-card-btn ${entry.status === 'failed' ? 'is-retry' : ''}`}
//                                   onClick={event => {
//                                     event.stopPropagation();
//                                     beginCustomerVideoGeneration(entry.colorName);
//                                   }}
//                                   disabled={startingVideoGeneration || Boolean(customerSession && !customerVideosLoaded)}
//                                 >
//                                   {entry.status === 'failed'
//                                     ? <><RefreshCw size={12} /> Retry</>
//                                     : <><Sparkles size={12} /> Generate</>}
//                                 </button>
//                               ) : entry.hasReadyVideo ? (
//                                 <span className="studio-color-card-hint">
//                                   {isSelected ? 'Playing' : 'View'}
//                                 </span>
//                               ) : entry.status === 'generating' ? (
//                                 <span className="studio-color-card-hint is-generating">Working...</span>
//                               ) : (
//                                 <span className="studio-color-card-hint">—</span>
//                               )}
//                             </div>
//                           </div>
//                         );
//                       })}
//                     </div>

//                     {isEmbed && (
//                       <span className="studio-customer-video-note">
//                         One personalized video can be generated per color. Failed generations can be retried anytime.
//                       </span>
//                     )}
//                   </div>
//                 )}
//               </div>
//             </div>
//           </main>

//           {viewMode !== 'video' && <RightSidebar
//             product={displayProduct}
//             zones={zones}
//             currentSide={currentSide}
//             onSideChange={changeSideTab}
//             selectedObject={selectedObject}
//             opacity={opacity}
//             onOpacityChange={handleOpacityChange}
//             removeBgEnabled={removeBgEnabled}
//             isRemovingBg={isRemovingBg}
//             onToggleRemoveBg={handleToggleRemoveBgQuick}
//             onFlipHorizontal={() => getActiveFabricHandle()?.flipSelectedHorizontal()}
//             onFlipVertical={() => getActiveFabricHandle()?.flipSelectedVertical()}
//             onCenterSelected={() => getActiveFabricHandle()?.centerSelected()}
//             onFitSelected={() => getActiveFabricHandle()?.fitSelectedToZone()}
//             onDeleteObject={() => getActiveFabricHandle()?.deleteSelected()}
//             onDownload3D={handleDownload3D}
//             onDownload2D={handleDownload2D}
//             onClearSide={handleClearSide}
//             onResetAll={handleResetAll}
//             layers={layers}
//             onSelectLayer={(id) => getActiveFabricHandle()?.selectLayer(id)}
//             onDeleteLayer={(id) => getActiveFabricHandle()?.deleteLayer(id)}
//             onMoveLayer={(id, dir) => getActiveFabricHandle()?.moveLayer(id, dir)}
//             getPhysicalStats={(w, h) => getActiveFabricHandle()?.getPhysicalStats(w, h) || null}
//             setPhysicalSize={(w, h, lock, azw, azh) => getActiveFabricHandle()?.setPhysicalSize(w, h, lock, azw, azh)}
//             setPhysicalPlacement={(l, t, azw, azh) => getActiveFabricHandle()?.setPhysicalPlacement(l, t, azw, azh)}
//             viewMode={viewMode}
//             imprintMethod={imprintMethod}
//             selectedZoneId={selectedZoneId}
//             onZoneSelect={setSelectedZoneId} />}
//         </div></>
//       )}

//       {showVideoGenerationConfirm && (
//         <div
//           className="studio-video-confirm-overlay"
//           onClick={() => { if (!startingVideoGeneration) closeVideoGenerationConfirm(); }}
//         >
//           <div
//             className="studio-video-confirm-dialog"
//             role="dialog"
//             aria-modal="true"
//             aria-labelledby="studio-video-confirm-title"
//             onClick={event => event.stopPropagation()}
//           >
//             <div className="studio-video-confirm-head">
//               {confirmColorThumbnail ? (
//                 <img
//                   className="studio-video-confirm-thumb"
//                   src={confirmColorThumbnail}
//                   alt={`${product.name} in ${confirmColorName}`}
//                 />
//               ) : (
//                 <span className="studio-video-confirm-icon">
//                   <Film size={22} />
//                 </span>
//               )}
//               <div>
//                 <span className="studio-video-confirm-chip">
//                   <span
//                     className="studio-video-color-dot sm"
//                     style={{ backgroundColor: confirmColorHex }}
//                     aria-hidden="true"
//                   />
//                   {confirmColorName}
//                 </span>
//                 <h2 id="studio-video-confirm-title">Generate video for {confirmColorName}?</h2>
//               </div>
//             </div>
//             <p>
//               This creates a separate personalized video for your account using your current logo
//               placement and every available product view for <strong>{confirmColorName}</strong>.
//               You can generate one video per color; failed generations can be retried. Estimated AI
//               video output cost is about US$0.12, plus image input, taxes, and provider fees.
//             </p>
//             <div className="studio-video-confirm-actions">
//               <button
//                 type="button"
//                 className="studio-video-cancel-btn"
//                 onClick={closeVideoGenerationConfirm}
//                 disabled={startingVideoGeneration}
//               >
//                 Cancel
//               </button>
//               <button
//                 type="button"
//                 className="studio-video-generate-btn"
//                 onClick={() => { void requestCustomerVideo(); }}
//                 disabled={startingVideoGeneration}
//               >
//                 {startingVideoGeneration
//                   ? <><Loader2 size={15} className="studio-video-spinner" /> Starting...</>
//                   : <><Sparkles size={15} /> Generate {confirmColorName} video</>}
//               </button>
//             </div>
//           </div>
//         </div>
//       )}
//       {showCustomerAuth && product.embed_token && (
//         <CustomerAuthModal
//           productId={product.id}
//           embedToken={product.embed_token}
//           onAuthenticated={session => {
//             setCustomerSession(session);
//             setShowCustomerAuth(false);
//             showToast(`Signed in as ${session.email}.`);
//           }}
//           onClose={() => {
//             setShowCustomerAuth(false);
//             setPendingCustomerAction(null);
//           }}
//         />
//       )}
//       {isEmbed && customerSession && (
//         <DesignHistoryDrawer
//           open={showHistoryDrawer}
//           onClose={() => setShowHistoryDrawer(false)}
//           productName={product.name}
//           saveStatus={designSaveStatus}
//           lastSavedAt={lastSavedAt}
//           autosave={savedAutosave}
//           snapshots={savedSnapshots}
//           videos={customerVideoJobs}
//           loading={designsLoading}
//           restoringId={restoringDesignId}
//           savingSnapshot={savingSnapshot}
//           getColorHex={getColorHex}
//           getColorThumbnail={getColorThumbnail}
//           onSaveSnapshot={handleSaveSnapshot}
//           onRestoreDesign={design => { void handleRestoreDesign(design); }}
//           onDeleteDesign={designId => { void handleDeleteDesign(designId); }}
//           onWatchVideo={job => {
//             handleProductColorChange(job.color_name || 'Default');
//             setSelectedCustomerVideoId(job.id);
//             setViewMode('video');
//             setShowHistoryDrawer(false);
//           }}
//           onRetryVideo={colorName => {
//             setShowHistoryDrawer(false);
//             setViewMode('video');
//             beginCustomerVideoGeneration(colorName);
//           }}
//           onOpenVideoStudio={() => {
//             setShowHistoryDrawer(false);
//             setViewMode('video');
//           }}
//         />
//       )}
//     </div>
//   );
// }







import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import './ProductCustomizer.css';
import * as THREE from 'three';
import type { Product, DesignZone } from '../types';
import type { ShapeType } from '../utils/threeBuilders';
import { getProductBaseColorHex } from '../utils/threeBuilders';
import { warpCylinder, renderTextToCanvas } from '../utils/canvasUtils';
import { preloadProductImages } from '../utils/productImages';
import { FabricImage } from 'fabric';
import FabricCanvas2D, { type FabricCanvasHandle } from './FabricCanvas2D';
import StudioNavbar from './StudioNavbar';
import LeftSidebar from './LeftSidebar';
import RightSidebar from './RightSidebar';
import type { ThreeSceneRef } from './ThreeViewport';
import ThreeViewport from './ThreeViewport';
import CustomerAuthModal from './CustomerAuthModal';
import DesignHistoryDrawer, { type SavedDesignSummary, type SaveStatus } from './DesignHistoryDrawer';
import { removeBackground } from '@imgly/background-removal';
import { normaliseToImage } from '../utils/vectorToImage';
import { AlertCircle, CheckCircle2, Download, Film, Loader2, Play, RefreshCw, Sparkles } from 'lucide-react';
import { generateProductSpecSheet } from '../utils/pdfGenerator';
import { DecalGeometry } from 'three/examples/jsm/geometries/DecalGeometry.js';
import { resolveMediaUrl } from '../utils/apiConfig';
import {
  clearCustomerSession,
  customerApiFetch,
  getCustomerId,
  getCustomerSession,
  type CustomerSession,
} from '../utils/customerAuth';
import { createDecorationSimulation, getDecorationEffect } from '../utils/embroideryPreview';

export interface CustomizationData {
  snapshotDataUrl: string;
  pdfDataUrl: string | null;
  colorName: string;
  colorHex: string;
  imprintMethod: string;
  imprintColor: string;
  pmsNumber: string;
  // quantity: number;
}

interface Props {
  product: Product;
  zones: DesignZone[];
  onBack: () => void;
  showToast: (msg: string) => void;
  isEmbed?: boolean;
  clientName?: string;
  onFinishDesign?: (data: CustomizationData) => void;
  presentationProducts?: Product[];
  onPresentationProductChange?: (product: Product) => void;
}

interface CustomerVideoJob {
  id: number;
  product_id: number;
  product_name: string;
  color_name: string;
  status: 'generating' | 'completed' | 'failed';
  video_url: string | null;
  error: string | null;
  created_at: string;
}

const CUSTOMER_VIDEO_SIDES = ['front', 'back', 'left', 'right', 'top'] as const;

function canvasToPngBlob(source: HTMLCanvasElement): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = 1536;
  canvas.height = 1536;
  const context = canvas.getContext('2d');
  if (!context) return Promise.reject(new Error('Could not prepare the design image.'));
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error('Could not export the design image.'));
    }, 'image/png');
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read the processed image.'));
    };
    reader.onerror = () => reject(new Error('Could not read the processed image.'));
    reader.readAsDataURL(blob);
  });
}

async function removeImageBackground(source: Blob): Promise<Blob> {
  return removeBackground(source, { model: 'medium' });
}

async function getFabricImageBlob(image: any): Promise<Blob> {
  if (typeof image?._sourceDataUrl === 'string') {
    const response = await fetch(image._sourceDataUrl);
    if (!response.ok) throw new Error('Could not read the selected image.');
    return response.blob();
  }

  const element = image?.getElement?.() ?? image?._originalElement;
  if (!(element instanceof HTMLImageElement) && !(element instanceof HTMLCanvasElement)) {
    throw new Error('Could not read the selected image.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = element instanceof HTMLImageElement ? element.naturalWidth : element.width;
  canvas.height = element instanceof HTMLImageElement ? element.naturalHeight : element.height;
  const context = canvas.getContext('2d');
  if (!context || canvas.width === 0 || canvas.height === 0) {
    throw new Error('Could not prepare the selected image.');
  }
  context.drawImage(element, 0, 0);

  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error('Could not read the selected image.'));
    }, 'image/png');
  });
}

function hasVisibleArtwork(source: HTMLCanvasElement): boolean {
  const sample = document.createElement('canvas');
  sample.width = 32;
  sample.height = 32;
  const context = sample.getContext('2d');
  if (!context) return false;
  context.drawImage(source, 0, 0, sample.width, sample.height);
  const pixels = context.getImageData(0, 0, sample.width, sample.height).data;
  for (let index = 3; index < pixels.length; index += 4) {
    if (pixels[index] > 8) return true;
  }
  return false;
}

function createCompactThumbnail(sourceDataUrl: string | null | undefined): Promise<string | null> {
  if (!sourceDataUrl) return Promise.resolve(null);
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 320;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round((img.naturalWidth || 320) * scale));
      canvas.height = Math.max(1, Math.round((img.naturalHeight || 320) * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) { resolve(null); return; }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.78));
    };
    img.onerror = () => resolve(null);
    img.src = sourceDataUrl;
  });
}

const SIDE_ROTATIONS: Record<string, { x: number; y: number; z: number }> = {
  front: { x: 0, y: 0, z: 0 },
  back: { x: 0, y: Math.PI, z: 0 },
  left: { x: 0, y: Math.PI / 2, z: 0 },
  right: { x: 0, y: -Math.PI / 2, z: 0 },
  top: { x: Math.PI / 2, y: 0, z: 0 },
};

// ── Zone overlay helper (draws dashed zone boundary on any canvas) ────────────────
function drawZoneOverlay(
  ctx: CanvasRenderingContext2D,
  zones: DesignZone[],
  side: string,
  W: number,
  H: number
) {
  zones.filter(z => z.side === side).forEach((z) => {
    const px = (z.x_percent / 100) * W;
    const py = (z.y_percent / 100) * H;
    const pw = (z.width_percent / 100) * W;
    const ph = (z.height_percent / 100) * H;

    ctx.save();
    ctx.translate(px + pw / 2, py + ph / 2);
    ctx.rotate(((z.angle ?? 0) * Math.PI) / 180);

    // Vibrant solid semi-opaque cyan/blue fill
    ctx.fillStyle = 'rgba(14, 165, 233, 0.45)';
    ctx.fillRect(-pw / 2, -ph / 2, pw, ph);

    // Thick solid border around zone
    ctx.setLineDash([]);
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 6;
    ctx.strokeRect(-pw / 2, -ph / 2, pw, ph);

    // Bold corner brackets
    const cs = Math.max(16, Math.min(40, Math.min(pw, ph) * 0.20));
    const hw = pw / 2;
    const hh = ph / 2;

    ctx.beginPath();
    // Top-left
    ctx.moveTo(-hw, -hh + cs); ctx.lineTo(-hw, -hh); ctx.lineTo(-hw + cs, -hh);
    // Top-right
    ctx.moveTo(hw - cs, -hh); ctx.lineTo(hw, -hh); ctx.lineTo(hw, -hh + cs);
    // Bottom-right
    ctx.moveTo(hw, hh - cs); ctx.lineTo(hw, hh); ctx.lineTo(hw - cs, hh);
    // Bottom-left
    ctx.moveTo(-hw + cs, hh); ctx.lineTo(-hw, hh); ctx.lineTo(-hw, hh - cs);

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 10;
    ctx.stroke();

    ctx.strokeStyle = '#0369a1';
    ctx.lineWidth = 6;
    ctx.stroke();

    // Center text badge: "IMPRINT ZONE"
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
    ctx.shadowBlur = 6;
    ctx.fillText('IMPRINT ZONE', 0, 0);

    ctx.restore();
  });
}

/** Returns the display key used for side-tab matching for a zone: its name if set, else its physical side. */
function zoneKey(z: DesignZone): string {
  return (z.name && z.name.trim()) ? z.name.trim() : z.side;
}

export default function ProductCustomizer({
  product,
  zones,
  onBack,
  showToast,
  isEmbed = false,
  clientName,
  presentationProducts,
  onPresentationProductChange,
}: Props) {
  // ── Side state ──────────────────────────────────────────────────────────────
  const getDefaultTab = () => {
    const firstZone = zones[0];
    if (!firstZone) return 'front';
    return (firstZone.name && firstZone.name.trim()) ? firstZone.name.trim() : firstZone.side;
  };
  const [currentSide, setCurrentSide] = useState<string>(getDefaultTab);
  const [logoZone, setLogoZone] = useState<DesignZone | null>(null);
  const [textZone, setTextZone] = useState<DesignZone | null>(null);
  // Which specific zone the user wants to target when multiple zones exist on a side
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);

  // ── Text controls ───────────────────────────────────────────────────────────
  const [customText, setCustomText] = useState('');
  const [textFont, setTextFont] = useState('Inter');
  const [textSize, setTextSize] = useState(28);
  const [textColor, setTextColor] = useState('#ffffff');
  const [textBold, setTextBold] = useState(false);
  const [textItalic, setTextItalic] = useState(false);

  // ── Selection state ──────────────────────────────────────────────────────────
  const [selectedObject, setSelectedObject] = useState<any>(null);
  const [opacity, setOpacity] = useState(100);
  // const [quantity, setQuantity] = useState(50);
  const [layers, setLayers] = useState<{ id: string; name: string; type: string; isSelected: boolean }[]>([]);

  // ── Imprint / Option states ──────────────────────────────────────────────────
  const [productColorName, setProductColorName] = useState(product.color_variants?.[0]?.name || product.color_name || 'Default');
  const [imprintLocationCount, setImprintLocationCount] = useState(2);
  const [imprintLocations, setImprintLocations] = useState<Record<string, string>>({
    'Location 1': 'Standard/Front',
    'Location 2': 'Back',
    'Location 3': 'Wraparound',
    'Location 4': 'Top',
  });
  const [imprintMethod, setImprintMethod] = useState(() => {
    return (product.imprint_methods && product.imprint_methods.length > 0)
      ? product.imprint_methods[0].name
      : 'Pad Printing';
  });
  const [imprintColor, setImprintColor] = useState('');
  const [pmsNumber, setPmsNumber] = useState('');
  const [showImprintArea, setShowImprintArea] = useState(true);

  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);

  // Free the previous preview file when it is replaced or closed
  useEffect(() => {
    if (!pdfPreviewUrl) return;
    return () => URL.revokeObjectURL(pdfPreviewUrl);
  }, [pdfPreviewUrl]);

  const PRODUCT_COLORS: Record<string, string> = {
    'Blue': '#2563eb',
    'Navy': '#17324d',
    'Red': '#dc2626',
    'Black': '#111827',
    'Green': '#15803d',
    'White': '#ffffff',
    'Silver': '#9ca3af',
    'Yellow': '#fbbf24',
    'Orange': '#f97316',
    'Teal': '#0f9f91',
    'Violet': '#7c3aed',
    'Pink': '#ec4899',
  };

  const activeColorVariant = useMemo(
    () => product.color_variants?.find(color => color.name === productColorName) || null,
    [product.color_variants, productColorName]
  );

  useEffect(() => {
    setProductColorName(product.color_variants?.[0]?.name || product.color_name || 'Default');
  }, [product.id, product.color_name, product.color_variants]);
  const displayProduct = useMemo(() => activeColorVariant ? ({
    ...product,
    image_url: activeColorVariant.image_url || product.image_url,
    back_image_url: activeColorVariant.back_image_url || product.back_image_url,
    left_image_url: activeColorVariant.left_image_url || product.left_image_url,
    right_image_url: activeColorVariant.right_image_url || product.right_image_url,
    top_image_url: activeColorVariant.top_image_url || product.top_image_url,
    model_3d_url: activeColorVariant.model_3d_url || product.model_3d_url,
    tripo_model_url: activeColorVariant.tripo_model_url || product.tripo_model_url,
    gemini_video_url: activeColorVariant.gemini_video_url || product.gemini_video_url,
    gemini_video_status: activeColorVariant.gemini_video_status || product.gemini_video_status,
    gemini_video_error: activeColorVariant.gemini_video_error || product.gemini_video_error,
  }) : product, [product, activeColorVariant]);

  const handleProductColorChange = (colorName: string) => {
    setProductColorName(colorName);
    const hex = product.color_variants?.find(color => color.name === colorName)?.hex_code
      || (colorName === product.color_name ? product.color_hex : undefined)
      || PRODUCT_COLORS[colorName];
    if (hex) {
      setDominantColor(hex);
    }
  };

  // ── 3D Placement controls ───────────────────────────────────────────────────

  const [placementMode, setPlacementMode] = useState(false);
  const [placeType, setPlaceType] = useState<'logo' | 'text'>('logo');
  const [placeText, setPlaceText] = useState('');
  const [placeFont, setPlaceFont] = useState('Inter');
  const [placeColor, setPlaceColor] = useState('#ffffff');
  const [placeSize, setPlaceSize] = useState(120);
  const [placeRotation, setPlaceRotation] = useState(0);
  const [placeOpacity, setPlaceOpacity] = useState(100);
  const [logo3DName, setLogo3DName] = useState('');
  const [pendingLogoImg, setPendingLogoImg] = useState<HTMLImageElement | null>(null);

  // ── View mode state ─────────────────────────────────────────────────────────
  const [viewMode, setViewMode] = useState<'2d' | '3d' | 'video'>('2d');
  const [videoStatus, setVideoStatus] = useState(product.gemini_video_status ?? null);
  const [videoUrl, setVideoUrl] = useState(product.gemini_video_url ?? null);
  const [videoError, setVideoError] = useState(product.gemini_video_error ?? null);
  const [showVideoGenerationConfirm, setShowVideoGenerationConfirm] = useState(false);
  const [videoGenerationColorName, setVideoGenerationColorName] = useState<string | null>(null);
  const [startingVideoGeneration, setStartingVideoGeneration] = useState(false);
  const [customerSession, setCustomerSession] = useState<CustomerSession | null>(getCustomerSession);
  const [customerVideoJobs, setCustomerVideoJobs] = useState<CustomerVideoJob[]>([]);
  const [customerVideosLoaded, setCustomerVideosLoaded] = useState(false);
  const [selectedCustomerVideoId, setSelectedCustomerVideoId] = useState<number | null>(null);
  const [showCustomerAuth, setShowCustomerAuth] = useState(false);
  const [pendingCustomerAction, setPendingCustomerAction] = useState<'video' | null>(null);
  const requiresInitialCustomerAuth = isEmbed && !customerSession && Boolean(product.embed_token);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);
  const [savedAutosave, setSavedAutosave] = useState<SavedDesignSummary | null>(null);
  const [savedSnapshots, setSavedSnapshots] = useState<SavedDesignSummary[]>([]);
  const [designsLoading, setDesignsLoading] = useState(false);
  const [designsLoaded, setDesignsLoaded] = useState(false);
  const [designSaveStatus, setDesignSaveStatus] = useState<SaveStatus>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [restoringDesignId, setRestoringDesignId] = useState<number | null>(null);
  const [savingSnapshot, setSavingSnapshot] = useState(false);
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isRestoringDesignRef = useRef(false);
  const hasAutoRestoredRef = useRef(false);
  const lastSavedSignatureRef = useRef<string>('');
  const pendingRestoreSideRef = useRef<{ side: string; objects: any[] } | null>(null);
  const videoColorOptions = useMemo(() => {
    const names = [
      product.color_name?.trim() || 'Default',
      ...(product.color_variants || []).map(color => color.name.trim()),
    ];
    return [...new Set(names.filter(Boolean))];
  }, [product.color_name, product.color_variants]);
  const activeColorName = productColorName || 'Default';
  const currentColorCustomerVideos = customerVideoJobs.filter(
    job => job.color_name === activeColorName
  );
  const latestCustomerVideo = currentColorCustomerVideos[0] ?? null;
  const selectedCustomerVideo = currentColorCustomerVideos.find(job => job.id === selectedCustomerVideoId)
    || latestCustomerVideo;
  const canUse3DView = product.allow_3d_view !== false;
  const canUseVideoView = product.allow_video_view !== false;

  const getColorHex = (colorName: string) => {
    const variant = product.color_variants?.find(color => color.name === colorName);
    return variant?.hex_code
      || (colorName === (product.color_name?.trim() || 'Default') ? product.color_hex : undefined)
      || PRODUCT_COLORS[colorName]
      || (colorName === productColorName ? dominantColor : null)
      || '#cbd5e1';
  };

  const getColorThumbnail = (colorName: string) => {
    const variant = product.color_variants?.find(color => color.name === colorName);
    const isBaseColor = colorName === (product.color_name?.trim() || 'Default');
    const url = variant?.image_url || (isBaseColor ? product.image_url : null);
    return url ? resolveMediaUrl(url) : '';
  };

  const hasVideoSourcesForColor = (colorName: string) => {
    const variant = product.color_variants?.find(color => color.name === colorName);
    const hasVariantImages = [
      variant?.image_url,
      variant?.back_image_url,
      variant?.left_image_url,
      variant?.right_image_url,
      variant?.top_image_url,
    ].some(Boolean);
    const isBaseColor = colorName === (product.color_name?.trim() || 'Default');
    const hasBaseImages = [
      product.image_url,
      product.back_image_url,
      product.left_image_url,
      product.right_image_url,
      product.top_image_url,
    ].some(Boolean);
    return hasVariantImages || ((!variant || isBaseColor) && hasBaseImages);
  };
  const getColorVideoInfo = (colorName: string) => {
    const variant = product.color_variants?.find(color => color.name === colorName);
    const isBaseColor = colorName === (product.color_name?.trim() || 'Default');
    const customerJob = customerVideoJobs.find(job => job.color_name === colorName) ?? null;
    const baseVideoUrl = variant
      ? (variant.gemini_video_url || (isBaseColor ? product.gemini_video_url : null) || null)
      : (isBaseColor ? (videoUrl || product.gemini_video_url || null) : null);
    const baseVideoStatus = variant
      ? (variant.gemini_video_status || (isBaseColor ? product.gemini_video_status : null) || null)
      : (isBaseColor ? (videoStatus || product.gemini_video_status || null) : null);
    const baseVideoError = variant
      ? (variant.gemini_video_error || (isBaseColor ? product.gemini_video_error : null) || null)
      : (isBaseColor ? (videoError || product.gemini_video_error || null) : null);
    const hasSources = hasVideoSourcesForColor(colorName);

    if (isEmbed && customerJob) {
      const hasFallback = Boolean(baseVideoUrl);
      return {
        colorName,
        customerJob,
        hasSources,
        videoUrl: customerJob.video_url || baseVideoUrl,
        status: customerJob.status,
        error: customerJob.error,
        isPersonalized: Boolean(customerJob.video_url),
        hasActiveOrCompleted: customerJob.status === 'generating' || customerJob.status === 'completed',
        canGenerate: hasSources && Boolean(product.embed_token) && customerJob.status === 'failed',
        hasReadyVideo: Boolean(customerJob.video_url || hasFallback),
      };
    }

    return {
      colorName,
      customerJob: null,
      hasSources,
      videoUrl: baseVideoUrl,
      status: baseVideoStatus,
      error: baseVideoError,
      isPersonalized: false,
      hasActiveOrCompleted: false,
      canGenerate: isEmbed && hasSources && Boolean(product.embed_token),
      hasReadyVideo: Boolean(baseVideoUrl),
    };
  };
  const colorVideoEntries = videoColorOptions.map(getColorVideoInfo);
  const readyVideosCount = colorVideoEntries.filter(entry => entry.hasReadyVideo).length;
  const generatingVideosCount = colorVideoEntries.filter(entry => entry.status === 'generating').length;
  const hasVideoSources = hasVideoSourcesForColor(activeColorName);
  const hasActiveOrCompletedCustomerVideo = currentColorCustomerVideos.some(
    job => job.status === 'generating' || job.status === 'completed'
  );
  const confirmColorName = videoGenerationColorName || activeColorName;
  const confirmColorHex = getColorHex(confirmColorName);
  const confirmColorThumbnail = getColorThumbnail(confirmColorName);

  useEffect(() => {
    if ((viewMode === '3d' && !canUse3DView) || (viewMode === 'video' && !canUseVideoView)) {
      setViewMode('2d');
    }
  }, [canUse3DView, canUseVideoView, viewMode]);

  const requireCustomerSession = (action: 'video') => {
    if (!isEmbed || customerSession) return true;
    if (!product.embed_token) {
      showToast('Customer sign in is unavailable for this product.');
      return false;
    }
    setPendingCustomerAction(action);
    setShowCustomerAuth(true);
    return false;
  };

  useEffect(() => {
    const handleExpiredSession = () => setCustomerSession(null);
    window.addEventListener('customer-auth-expired', handleExpiredSession);
    return () => window.removeEventListener('customer-auth-expired', handleExpiredSession);
  }, []);

  useEffect(() => {
    if (!isEmbed || !canUseVideoView || !customerSession || !product.embed_token) {
      setCustomerVideoJobs([]);
      setCustomerVideosLoaded(false);
      return;
    }

    let active = true;
    setCustomerVideosLoaded(false);
    const url = `/api/embed/products/${product.id}/customer/videos/list/?embed_token=${encodeURIComponent(product.embed_token)}`;
    void customerApiFetch(url)
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not load your videos.');
        if (active) {
          setCustomerVideoJobs(data.videos || []);
          setCustomerVideosLoaded(true);
        }
      })
      .catch(error => {
        if (active) {
          console.error('Could not load customer videos:', error);
          showToast('Could not load your video history.');
          setCustomerVideosLoaded(true);
        }
      });

    return () => { active = false; };
  }, [canUseVideoView, customerSession, isEmbed, product.embed_token, product.id]);

  useEffect(() => {
    const generatingJobs = customerVideoJobs.filter(job => job.status === 'generating');
    if (!isEmbed || !canUseVideoView || !customerSession || !product.embed_token || generatingJobs.length === 0) return;

    let active = true;
    const timeouts = new Set<ReturnType<typeof setTimeout>>();
    const schedulePoll = (job: CustomerVideoJob, delay: number) => {
      const timeout = setTimeout(() => {
        timeouts.delete(timeout);
        void poll(job);
      }, delay);
      timeouts.add(timeout);
    };
    const poll = async (job: CustomerVideoJob) => {
      try {
        const response = await customerApiFetch(
          `/api/embed/products/${product.id}/customer/videos/${job.id}/?embed_token=${encodeURIComponent(product.embed_token!)}`
        );
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not check video status.');
        if (!active) return;
        if (data.status === 'generating') {
          schedulePoll(job, 5000);
        } else {
          setCustomerVideoJobs(jobs => jobs.map(existingJob => existingJob.id === data.id ? data : existingJob));
        }
      } catch (error) {
        if (active) {
          console.error('Could not check customer video status:', error);
          schedulePoll(job, 10000);
        }
      }
    };

    generatingJobs.forEach(job => { void poll(job); });
    return () => {
      active = false;
      timeouts.forEach(timeout => clearTimeout(timeout));
    };
  }, [canUseVideoView, customerSession, customerVideoJobs, isEmbed, product.embed_token, product.id]);

  const requestCustomerVideo = async () => {
    const embedToken = product.embed_token;
    if (!embedToken || !canUseVideoView || startingVideoGeneration) return;
    if (!requireCustomerSession('video')) return;
    const colorName = videoGenerationColorName || productColorName || 'Default';
    setStartingVideoGeneration(true);
    try {
      fabricHandle2DRef.current?.cacheCurrentSide();
      const designViews = new Map<string, HTMLCanvasElement>();
      Object.entries(sideThumbnails3DRef.current).forEach(([view, image]) => {
        const physicalSide = zones.find(zone => zoneKey(zone) === view)?.side || view;
        if (
          CUSTOMER_VIDEO_SIDES.includes(physicalSide as typeof CUSTOMER_VIDEO_SIDES[number])
          && image.complete
          && image.naturalWidth > 0
        ) {
          const overlay = document.createElement('canvas');
          overlay.width = image.naturalWidth;
          overlay.height = image.naturalHeight;
          overlay.getContext('2d')?.drawImage(image, 0, 0);
          if (hasVisibleArtwork(overlay)) designViews.set(physicalSide, overlay);
        }
      });

      const currentPhysicalSide = zones.find(zone => zoneKey(zone) === currentSide)?.side || currentSide;
      const currentOverlay = fabricHandle2DRef.current?.getDesignOnlyCanvas(true);
      if (
        currentOverlay
        && CUSTOMER_VIDEO_SIDES.includes(currentPhysicalSide as typeof CUSTOMER_VIDEO_SIDES[number])
        && hasVisibleArtwork(currentOverlay)
      ) {
        designViews.set(currentPhysicalSide, currentOverlay);
      }

      const formData = new FormData();
      formData.append('embed_token', embedToken);
      formData.append('color_name', colorName);
      await Promise.all(Array.from(designViews.entries()).map(async ([side, canvas]) => {
        formData.append(`view_${side}`, await canvasToPngBlob(canvas), `${side}-design.png`);
      }));

      const response = await customerApiFetch(`/api/embed/products/${product.id}/customer/videos/`, {
        method: 'POST',
        body: formData,
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Could not request your personalized video.');
      }

      setCustomerVideoJobs(jobs => [{
        id: data.id,
        product_id: product.id,
        product_name: product.name,
        color_name: colorName,
        status: data.status,
        video_url: null,
        error: null,
        created_at: data.created_at,
      }, ...jobs.filter(job => job.id !== data.id)]);
      handleProductColorChange(colorName);
      setSelectedCustomerVideoId(data.id);
      setShowVideoGenerationConfirm(false);
      setVideoGenerationColorName(null);
      showToast(`Your ${colorName} video is generating.`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not request your personalized video.');
    } finally {
      setStartingVideoGeneration(false);
    }
  };

  const beginCustomerVideoGeneration = (colorName: string) => {
    handleProductColorChange(colorName);
    setVideoGenerationColorName(colorName);
    if (!requireCustomerSession('video')) return;
    setShowVideoGenerationConfirm(true);
  };

  const closeVideoGenerationConfirm = () => {
    setShowVideoGenerationConfirm(false);
    setVideoGenerationColorName(null);
  };


  // ── Background Removal state ────────────────────────────────────────────────
  const [removeBgEnabled, setRemoveBgEnabled] = useState(false);
  const [isRemovingBg, setIsRemovingBg] = useState(false);

  // ── Preloaded images ────────────────────────────────────────────────────────
  const [imagesReady, setImagesReady] = useState(false);
  const [dominantColor, setDominantColor] = useState<string | null>(null);
  const [preloadedImages, setPreloadedImages] = useState<Record<string, HTMLImageElement>>({});

  // ── Shared data refs ────────────────────────────────────────────────────────
  const preloadedImagesRef = useRef<Record<string, HTMLImageElement>>({});
  const sideObjects2DRef = useRef<Record<string, any[]>>({});
  const sideThumbnails2DRef = useRef<Record<string, HTMLImageElement>>({});
  const sideObjects3DRef = useRef<Record<string, any[]>>({});
  const sideThumbnails3DRef = useRef<Record<string, HTMLImageElement>>({});
  const texturesRef = useRef<Record<string, THREE.CanvasTexture>>({});
  const cylinderCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const shapeTypeRef = useRef<ShapeType>('flat');
  const isUpdating3DRef = useRef(false);
  const canvasRenderDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Component refs ──────────────────────────────────────────────────────────
  const fabricHandle2DRef = useRef<FabricCanvasHandle>(null);
  const fabricHandle3DRef = useRef<FabricCanvasHandle>(null);
  const threeSceneRef = useRef<ThreeSceneRef | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);

  // Helper to get the correct active fabric handle based on view mode (always use 2D canvas as source of truth)
  const getActiveFabricHandle = () => fabricHandle2DRef.current;

  // ── Cylinder canvas helper ──────────────────────────────────────────────────
  const getCylinderCanvas = (): HTMLCanvasElement => {
    if (!cylinderCanvasRef.current) {
      const c = document.createElement('canvas');
      // 1024×512 instead of 2048×1024 — quarter the GPU texture memory and
      // upload time. Zone overlays and logos are still crisp at this resolution.
      c.width = 1024;
      c.height = 512;
      cylinderCanvasRef.current = c;
    }
    return cylinderCanvasRef.current;
  };

  // ── Preload product images and extract color ────────────────────────────────
  React.useEffect(() => {
    setImagesReady(false);
    preloadedImagesRef.current = {};

    preloadProductImages(displayProduct).then(({ images, dominantColor: color }) => {
      preloadedImagesRef.current = images;
      setPreloadedImages(images);
      setDominantColor(color);
      setImagesReady(true);
    });

  }, [displayProduct]);

  // ── Global Toast Listener ───────────────────────────────────────────────────
  useEffect(() => {
    const handleToast = (e: any) => {
      if (e.detail) showToast(e.detail);
    };
    window.addEventListener('toast-msg', handleToast);
    return () => window.removeEventListener('toast-msg', handleToast);
  }, [showToast]);

  // ── Undo / Redo state (driven by FabricCanvas2D history callback) ────────────
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const handleHistoryChange = useCallback((u: boolean, r: boolean) => {
    setCanUndo(u);
    setCanRedo(r);
  }, []);

  // Keyboard shortcuts: Ctrl+Z = undo, Ctrl+Y / Ctrl+Shift+Z = redo
  useEffect(() => {
    if (requiresInitialCustomerAuth) return;
    const onKey = (e: KeyboardEvent) => {
      const ctrl = e.ctrlKey || e.metaKey;
      if (!ctrl) return;
      if (e.key === 'z' && !e.shiftKey) {
        e.preventDefault();
        fabricHandle2DRef.current?.undo();
      } else if (e.key === 'y' || (e.key === 'z' && e.shiftKey)) {
        e.preventDefault();
        fabricHandle2DRef.current?.redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [requiresInitialCustomerAuth]);


  // Fingerprint of the last design canvas used to build decals – avoid rebuilding if nothing changed
  const lastDecalHashRef = useRef<string>('');

  const update3DTextures = useCallback(() => {
    if (isUpdating3DRef.current) return;
    const ref = threeSceneRef.current;
    if (!ref) return;
    isUpdating3DRef.current = true;

    try {
      const designCanvas = fabricHandle2DRef.current?.getDesignOnlyCanvas(true);
      const decorationEffect = getDecorationEffect(imprintMethod);
      const hasRelief = decorationEffect !== 'standard';
      const reliefScale =
        decorationEffect === 'deboss' ? -0.018
        : decorationEffect === 'laser' || decorationEffect === 'etched' ? -0.010
        : decorationEffect === 'emboss' ? 0.018
        : decorationEffect === 'foil' ? 0.004
        : decorationEffect === 'embroidery' ? 0.006
        : 0;

      // ── Fast canvas fingerprint: sample every 16th pixel ─────────────
      // Skip the expensive DecalGeometry rebuild if the canvas looks identical.
      let canvasHash = 'empty';
      if (designCanvas) {
        const ctx2 = designCanvas.getContext('2d');
        if (ctx2) {
          const probe = ctx2.getImageData(0, 0, designCanvas.width, designCanvas.height);
          let h = 0;
          for (let i = 0; i < probe.data.length; i += 64) { // sample every 16th pixel
            h = ((h << 5) - h + probe.data[i]) | 0;
            h = ((h << 5) - h + probe.data[i + 1]) | 0;
            h = ((h << 5) - h + probe.data[i + 3]) | 0; // alpha matters most
          }
          canvasHash = String(h);
        }
      }
      canvasHash = `${canvasHash}:${imprintMethod}`;

      if (canvasHash === lastDecalHashRef.current) {
        isUpdating3DRef.current = false;
        return; // nothing changed — skip rebuild
      }
      lastDecalHashRef.current = canvasHash;

      const shape = shapeTypeRef.current;
      const baseColor = getProductBaseColorHex(product.name, dominantColor);

      // Handle original GLTF models using localized floating decals
      let hasOriginalModel = false;
      ref.modelGroup.traverse((child: any) => {
        if (child.userData?.isOriginalModel) hasOriginalModel = true;
      });

      if (hasOriginalModel) {
        // 1. Remove old customizer decals so we don't spam the scene on every change
        const oldDecals = ref.modelGroup.children.filter((c: any) => c.userData?.isCustomizerDecal);
        oldDecals.forEach((d: any) => {
          ref.modelGroup.remove(d);
          d.geometry.dispose();
          if (d.material) {
            const materials = Array.isArray(d.material) ? d.material : [d.material];
            materials.forEach((material: any) => {
              material.map?.dispose();
              material.bumpMap?.dispose();
              material.dispose();
            });
          }
        });

        // Ensure modelGroup's world matrix reflects the CURRENT side
        // rotation before converting stored local-space zone data into
        // world space below.
        ref.modelGroup.updateMatrixWorld(true);

        // Model size → used for ray distance and decal lift
        const modelBox = new THREE.Box3().setFromObject(ref.modelGroup);
        const modelDiag = Math.max(modelBox.getSize(new THREE.Vector3()).length(), 1);

        // 2. Build new decals for any zones that have stored 3D coordinates
        let builtDecals = 0;
        zones.forEach((z) => {
          const zAny = z as any;
          if (z.source === '3d' && zAny.point3d && zAny.normal3d && zAny.size3d) {
            builtDecals++;
            // Display key used for side-tab matching (may be a friendly name like "BACK Imprint Area")
            const displayKey = zoneKey(z);
            // Canonical physical side key always used for cache lookup ("front", "back", etc.)
            const physicalSide = z.side;

            // Get source canvas for this zone's side (either active or from thumbnail cache)
            let src: HTMLCanvasElement | null = null;

            // Is this zone's physical side the one currently being edited?
            const isCurrentSide = physicalSide === currentSide || displayKey === currentSide;
            if (isCurrentSide && designCanvas) {
              src = designCanvas;
            } else {
              // Try canonical physical side key first, then display key as fallback
              const thumbImg =
                sideThumbnails3DRef.current[physicalSide] ||
                sideThumbnails3DRef.current[displayKey];
              if (thumbImg) {
                const t = document.createElement('canvas');
                t.width = 1024; t.height = 1024;
                const tCtx = t.getContext('2d');
                if (tCtx) tCtx.drawImage(thumbImg, 0, 0, 1024, 1024);
                src = t;
              }
            }

            if (!src) return;

            // Crop the 2D source EXACTLY to the 2D zone bounds so it perfectly fills the physical decal plane
            // We match strictly by `name` first to ensure multi-zone setups map correctly (Area 1 -> Area 1).
            const z2 =
              zones.find(zz => zz.side === z.side && zz.source !== '3d' && zz.name === z.name) ||
              zones.find(zz => zz.side === z.side && zz.source !== '3d') ||
              z;
            const sx = (z2.x_percent / 100) * src.width;
            const sy = (z2.y_percent / 100) * src.height;
            const sw = (z2.width_percent / 100) * src.width;
            const sh = (z2.height_percent / 100) * src.height;

            const decalCanvas = document.createElement('canvas');
            decalCanvas.width = 1024;
            decalCanvas.height = 1024;
            const ctx = decalCanvas.getContext('2d')!;
            ctx.drawImage(src, sx, sy, sw, sh, 0, 0, 1024, 1024);

            const decoration = decorationEffect === 'standard'
              ? null
              : createDecorationSimulation(decalCanvas, imprintMethod);
            const decalTextureCanvas = decoration?.texture || decalCanvas;
            const tex = new THREE.CanvasTexture(decalTextureCanvas);
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = 4;
            const bumpMap = decoration ? new THREE.CanvasTexture(decoration.heightMap) : null;
            if (bumpMap) {
              bumpMap.colorSpace = THREE.NoColorSpace;
              bumpMap.needsUpdate = true;
            }
            const normalMap = decoration?.normalMap
              ? new THREE.CanvasTexture(decoration.normalMap)
              : null;
            if (normalMap) {
              normalMap.colorSpace = THREE.NoColorSpace;
              normalMap.needsUpdate = true;
            }

            // ── point3d / normal3d are stored in the model's own default,
            // UNROTATED local frame — however the setup tool originally
            // captured them. `modelGroup` gets rotated per side tab (see
            // SIDE_ROTATIONS), so these values must be converted into the
            // model's CURRENT world space before being used for raycasting
            // or DecalGeometry, both of which operate in world space. Using
            // them raw only ever "worked" on the front tab, where
            // modelGroup's rotation is identity (local space == world
            // space there) — every other side was silently feeding the
            // raycast and decal box the wrong coordinate space entirely,
            // which is what produced the garbage/misplaced decals.
            const localPt = new THREE.Vector3(...zAny.point3d!);
            const localNrm = new THREE.Vector3(...zAny.normal3d!).normalize();
            const [sW, sH] = zAny.size3d!;

            const worldPt = localPt.clone().applyMatrix4(ref.modelGroup.matrixWorld);
            const worldNrm = localNrm.clone().transformDirection(ref.modelGroup.matrixWorld).normalize();

            const buildQuat = (nrm: THREE.Vector3) => {
              const zAxis = nrm.clone().normalize();
              let yAxis = new THREE.Vector3(0, 1, 0);
              if (Math.abs(zAxis.dot(yAxis)) > 0.95) yAxis.set(0, 0, 1);
              const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();
              yAxis.crossVectors(zAxis, xAxis).normalize();
              const basis = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
              const q = new THREE.Quaternion().setFromRotationMatrix(basis);
              if (z.angle) {
                const roll = new THREE.Quaternion().setFromAxisAngle(nrm, (z.angle * Math.PI) / 180);
                q.premultiply(roll);
              }
              return q;
            };

            // World-space orientation — feeds DecalGeometry, which needs its
            // position/orientation params in world space to match
            // targetMesh's current (possibly rotated) world pose.
            const worldQuat = buildQuat(worldNrm);
            // Local-space orientation — only used for the PlaneGeometry
            // fallback below, which stays in modelGroup's local frame.
            const localQuat = buildQuat(localNrm);

            // Cast from FAR outside along the normal so we always hit the OUTER surface,
            // and ignore our own decals.
            const candidateMeshes: THREE.Object3D[] = [];
            ref.modelGroup.traverse((c: any) => {
              if (c.isMesh && c.visible && !c.userData?.isCustomizerDecal) candidateMeshes.push(c);
            });

            const raycaster = new THREE.Raycaster();
            const rayDist = modelDiag * 2;
            raycaster.set(
              worldPt.clone().addScaledVector(worldNrm, rayDist),
              worldNrm.clone().negate()
            );
            raycaster.far = rayDist * 2;
            const hits = raycaster.intersectObjects(candidateMeshes, false);

            let targetMesh: THREE.Mesh | null = (hits[0]?.object as THREE.Mesh) ?? null;
            // Center the decal on the REAL surface point, not the stored (possibly inside) point
            const decalCenter = hits[0] ? hits[0].point.clone() : worldPt.clone();

            if (!targetMesh && candidateMeshes.length) targetMesh = candidateMeshes[0] as THREE.Mesh;

            let geo: THREE.BufferGeometry;
            let isWorldSpaceGeo = false;
            if (targetMesh) {
              const orientation = new THREE.Euler().setFromQuaternion(worldQuat);
              // Deeper box so it reliably intersects wrinkled / curved cloth
              const sDepth = Math.max(0.1, Math.max(sW, sH) * 0.25);
              const size = new THREE.Vector3(sW, sH, sDepth);
              try {
                geo = new DecalGeometry(targetMesh, decalCenter, orientation, size);
                isWorldSpaceGeo = true;

                // Lift the decal slightly off the surface along its normals (world space)
                const pos = geo.getAttribute('position') as THREE.BufferAttribute;
                const nrmAttr = geo.getAttribute('normal') as THREE.BufferAttribute;
                const lift = modelDiag * 0.003;
                if (pos && nrmAttr) {
                  for (let i = 0; i < pos.count; i++) {
                    pos.setXYZ(
                      i,
                      pos.getX(i) + nrmAttr.getX(i) * lift,
                      pos.getY(i) + nrmAttr.getY(i) * lift,
                      pos.getZ(i) + nrmAttr.getZ(i) * lift
                    );
                  }
                  pos.needsUpdate = true;
                }
              } catch (e) {
                console.error('Decal err', e);
                geo = new THREE.PlaneGeometry(sW, sH);
              }
            } else {
              geo = new THREE.PlaneGeometry(sW, sH);
            }

            const materialOptions = {
              map: tex,
              transparent: true,
              alphaTest: 0.01,
              depthTest: true,
              depthWrite: false,
              polygonOffset: true,
              polygonOffsetFactor: -10,
              polygonOffsetUnits: -10,
              side: THREE.FrontSide,
            };
            const mat = decoration
              ? new THREE.MeshStandardMaterial({
                  ...materialOptions,
                  bumpMap,
                  normalMap,
                  normalScale: new THREE.Vector2(1.2, 1.2),
                  bumpScale: decoration.bumpScale,
                  roughness: decoration.roughness,
                  metalness: decoration.metalness,
                })
              : new THREE.MeshBasicMaterial(materialOptions);

            const decalMesh = new THREE.Mesh(geo, mat);
            decalMesh.userData.isCustomizerDecal = true;
            decalMesh.renderOrder = 999;

            if (isWorldSpaceGeo) {
              // DecalGeometry vertices are baked directly into WORLD space
              // (position/orientation above were world-space). `attach()` —
              // unlike plain `add()` — automatically compensates for
              // modelGroup's current rotation so the already-world-baked
              // vertices aren't transformed a SECOND time at render. That
              // double-transform (previously using plain `add()`) is what
              // was corrupting decals on every rotated side; it was invisible
              // on "front" only because modelGroup's rotation is identity
              // there, so double-applying it was harmless.
              ref.modelGroup.attach(decalMesh);
            } else {
              // PlaneGeometry fallback is built in LOCAL space, so a plain
              // local position/quaternion + regular `add()` is correct here.
              decalMesh.position.copy(localPt).addScaledVector(localNrm, 0.025);
              decalMesh.quaternion.copy(localQuat);
              ref.modelGroup.add(decalMesh);
            }
          }
        });

        // If we successfully built at least one geometry-projected decal, we're done.
        // If no 3D-coordinate zones existed, fall through to the cylinder canvas path
        // below so the logo painted on the 2D canvas is still projected onto the model.
        if (builtDecals > 0) {
          isUpdating3DRef.current = false;
          requestRenderRef.current?.();
          return;
        }
      } // ── end if (hasOriginalModel) ────────────────────────────────────────
      // Fall-through: GLTF with no 3D-coordinate zones (or non-GLTF shapes)
      // → paint the design onto the cylinder/face canvas texture so it appears on the model.

      const drawDesignIntoImprint = (
        ctx: CanvasRenderingContext2D,
        side: string,
        W: number,
        H: number,
        src: HTMLCanvasElement | null,
        tabKey: string,
        bumpCtx?: CanvasRenderingContext2D | null
      ) => {
        if (!src) return;
        const decoration = decorationEffect === 'standard'
          ? null
          : createDecorationSimulation(src, imprintMethod);
        const previewSource = decoration?.texture || src;

        // 3D imprint (where brackets are drawn on the model) — prefer the zone
        // that matches THIS tab first, so two zones sharing the same physical
        // side (e.g. "FRONT Imprint Area" and "FRONT Imprint Area1") don't get
        // cross-mapped into one another.
        const zone3D =
          zones.find(z => z.side === side && z.source === '3d' && zoneKey(z) === tabKey) ||
          zones.find(z => z.side === side && z.source === '3d') ||
          zones.find(z => {
            const n = ((z.name || '') as string).toLowerCase();
            return z.side === side && n.includes('imprint');
          });

        // 2D zone (where Fabric places the logo on the 2D canvas) — same name-first matching
        const zone2D =
          zones.find(z => z.side === side && z.source !== '3d' && zoneKey(z) === tabKey) ||
          zones.find(z => z.side === side && z.source !== '3d') ||
          zones.find(z => z.side === side && z.source === '2d') ||
          zones.find(z => z.side === side);

        const drawSource = (target: CanvasRenderingContext2D, image: HTMLCanvasElement) => {
          if (zone3D && zone2D) {
            const sx = (zone2D.x_percent / 100) * image.width;
            const sy = (zone2D.y_percent / 100) * image.height;
            const sw = (zone2D.width_percent / 100) * image.width;
            const sh = (zone2D.height_percent / 100) * image.height;
            const dx = (zone3D.x_percent / 100) * W;
            const dy = (zone3D.y_percent / 100) * H;
            const dw = (zone3D.width_percent / 100) * W;
            const dh = (zone3D.height_percent / 100) * H;
            target.drawImage(image, sx, sy, sw, sh, dx, dy, dw, dh);
          } else if (zone3D) {
            const dx = (zone3D.x_percent / 100) * W;
            const dy = (zone3D.y_percent / 100) * H;
            const dw = (zone3D.width_percent / 100) * W;
            const dh = (zone3D.height_percent / 100) * H;
            target.drawImage(image, dx, dy, dw, dh);
          } else {
            target.drawImage(image, 0, 0, W, H);
          }
        };

        drawSource(ctx, previewSource);
        if (bumpCtx && decoration) drawSource(bumpCtx, decoration.heightMap);
      };

      if (shape === 'cylinder') {
        const cc = getCylinderCanvas();
        const ctx = cc.getContext('2d');
        if (!ctx) { isUpdating3DRef.current = false; return; }
        const cylinderBumpCanvas = document.createElement('canvas');
        cylinderBumpCanvas.width = 1024;
        cylinderBumpCanvas.height = 512;
        const cylinderBumpContext = cylinderBumpCanvas.getContext('2d');
        if (cylinderBumpContext) {
          cylinderBumpContext.fillStyle = 'rgb(128, 128, 128)';
          cylinderBumpContext.fillRect(0, 0, 1024, 512);
        }

        // For GLTF models we don't repaint with base color (preserve their own textures),
        // but we still need to composite the cylinder canvas on top so designs appear.
        // For fallback shapes, fill the whole canvas with the product base color first.
        if (!hasOriginalModel) {
          ctx.fillStyle = baseColor;
          // Canvas is now 1024×512 — each quadrant is 256×512
          ctx.fillRect(0, 0, 1024, 512);
        } else {
          // For GLTF: clear to transparent so only the artwork pixels composite over the model's own texture
          ctx.clearRect(0, 0, 1024, 512);
        }

        const sidesToDraw = [
          { side: 'back', x: 0 },
          { side: 'right', x: 256 },
          { side: 'front', x: 512 },
          { side: 'left', x: 768 },
        ];

        sidesToDraw.forEach(item => {
          const tabKeysForSide: string[] = [];
          const seen = new Set<string>();
          zones.forEach(z => {
            if (z.side === item.side) {
              const key = zoneKey(z);
              if (!seen.has(key)) {
                seen.add(key);
                tabKeysForSide.push(key);
              }
            }
          });
          if (tabKeysForSide.length === 0) tabKeysForSide.push(item.side);

          const stripCanvas = document.createElement('canvas');
          stripCanvas.width = 256;
          stripCanvas.height = 512;
          const sCtx = stripCanvas.getContext('2d');
          if (!sCtx) return;
          const bumpStripCanvas = document.createElement('canvas');
          bumpStripCanvas.width = 256;
          bumpStripCanvas.height = 512;
          const bumpStripContext = bumpStripCanvas.getContext('2d');

          sCtx.fillStyle = baseColor;
          sCtx.fillRect(0, 0, 256, 512);
          if (bumpStripContext) {
            bumpStripContext.fillStyle = 'rgb(128, 128, 128)';
            bumpStripContext.fillRect(0, 0, 256, 512);
          }

          drawZoneOverlay(sCtx, zones, item.side, 256, 512);

          tabKeysForSide.forEach(tabKey => {
            let src: HTMLCanvasElement | null = null;
            if (tabKey === currentSide && designCanvas) {
              src = designCanvas;
            } else {
              const thumbImg = sideThumbnails3DRef.current[tabKey];
              if (thumbImg) {
                const t = document.createElement('canvas');
                t.width = 256;
                t.height = 512;
                const tCtx = t.getContext('2d');
                if (tCtx) tCtx.drawImage(thumbImg, 0, 0, 256, 512);
                src = t;
              }
            }
            drawDesignIntoImprint(sCtx, item.side, 256, 512, src, tabKey, bumpStripContext);
          });

          ctx.drawImage(stripCanvas, item.x, 0, 256, 512);
          cylinderBumpContext?.drawImage(bumpStripCanvas, item.x, 0, 256, 512);
        });

        const cylinderBumpKey = 'cylinder_embroidery_bump';
        let cylinderBumpTexture: THREE.CanvasTexture | null = null;
        if (hasRelief && cylinderBumpContext) {
          cylinderBumpTexture = texturesRef.current[cylinderBumpKey];
          if (!cylinderBumpTexture) {
            cylinderBumpTexture = new THREE.CanvasTexture(cylinderBumpCanvas);
            texturesRef.current[cylinderBumpKey] = cylinderBumpTexture;
          } else {
            const existingCanvas = cylinderBumpTexture.image as HTMLCanvasElement;
            const existingContext = existingCanvas.getContext('2d');
            existingContext?.clearRect(0, 0, existingCanvas.width, existingCanvas.height);
            existingContext?.drawImage(cylinderBumpCanvas, 0, 0);
          }
          cylinderBumpTexture.needsUpdate = true;
        }

        ref.modelGroup.traverse((child: any) => {
          if (child.isMesh && child.material) {
            const mats = Array.isArray(child.material) ? child.material : [child.material];
            mats.forEach((mat: any) => {
              if (!texturesRef.current['cylinder']) {
                const cylTex = new THREE.CanvasTexture(cc);
                cylTex.colorSpace = THREE.SRGBColorSpace;
                cylTex.wrapS = THREE.RepeatWrapping;
                cylTex.wrapT = THREE.RepeatWrapping;
                texturesRef.current['cylinder'] = cylTex;
              }
              mat.bumpMap = cylinderBumpTexture;
              mat.bumpScale = reliefScale;
              if (cylinderBumpTexture) cylinderBumpTexture.needsUpdate = true;
              // For GLTF models: use alphaMap so the design overlays on top of
              // the model's own PBR texture without replacing it entirely.
              // For fallback shapes: replace the map directly (the canvas IS the full texture).
              if (hasOriginalModel) {
                // Apply as the primary map but keep transparency so model colour shows through empty areas
                mat.map = texturesRef.current['cylinder'];
                mat.transparent = true;
                mat.alphaTest = 0.0;
                mat.needsUpdate = true;
              } else {
                if (!mat.map || mat.map.image !== cc) {
                  mat.map = texturesRef.current['cylinder'];
                }
                mat.needsUpdate = true;
              }
              mat.map.needsUpdate = true;
            });
          }
        });
      } else {
        const getMaterialForSide = (sideName: string): any => {
          const child: any = ref.modelGroup.children.find((c: any) => c.name === sideName);
          if (child && child.material && !Array.isArray(child.material)) {
            return child.material;
          }

          const mainMesh: any = ref.modelGroup.children.find((c: any) => c.name === 'front' || c.isMesh);
          if (mainMesh && mainMesh.material) {
            if (Array.isArray(mainMesh.material)) {
              if (sideName === 'right') return mainMesh.material[0];
              if (sideName === 'left') return mainMesh.material[1];
              if (sideName === 'top') return mainMesh.material[2];
              if (sideName === 'front') return mainMesh.material[4];
              if (sideName === 'back') return mainMesh.material[5];
            } else {
              if (sideName === 'front') return mainMesh.material;
            }
          }
          return null;
        };

        const updateFaceForSide = (physicalSide: string, tabKeys: string[]) => {
          const mat = getMaterialForSide(physicalSide);
          if (!mat) return;

          // Check if this is an original model mesh
          const isOriginalModel = ref.modelGroup.children.some((child: any) =>
            child.userData?.isOriginalModel && child.name === physicalSide
          );

          // Don't override original model textures
          if (isOriginalModel) return;

          // Don't override color - preserve original model color

          const compositeCanvas = document.createElement('canvas');
          // 512×512 texture is sufficient for the 3D face — 4× less GPU texture
          // memory and upload cost than 1024×1024, with no visible quality loss.
          compositeCanvas.width = 512;
          compositeCanvas.height = 512;
          const cCtx = compositeCanvas.getContext('2d');
          const bumpCanvas = document.createElement('canvas');
          bumpCanvas.width = 512;
          bumpCanvas.height = 512;
          const bumpContext = bumpCanvas.getContext('2d');
          if (!cCtx || !bumpContext) return;

          cCtx.fillStyle = baseColor;
          cCtx.fillRect(0, 0, 512, 512);
          bumpContext.fillStyle = 'rgb(128, 128, 128)';
          bumpContext.fillRect(0, 0, 512, 512);

          drawZoneOverlay(cCtx, zones, physicalSide, 512, 512);

          tabKeys.forEach(tabKey => {
            let src: HTMLCanvasElement | null = null;
            if (tabKey === currentSide && designCanvas) {
              src = designCanvas;
            } else {
              const thumbImg = sideThumbnails3DRef.current[tabKey];
              if (thumbImg) {
                const t = document.createElement('canvas');
                t.width = 512;
                t.height = 512;
                const tCtx = t.getContext('2d');
                if (tCtx) tCtx.drawImage(thumbImg, 0, 0, 512, 512);
                src = t;
              }
            }
            drawDesignIntoImprint(cCtx, physicalSide, 512, 512, src, tabKey, bumpContext);
          });

          if (!texturesRef.current[physicalSide]) {
            texturesRef.current[physicalSide] = new THREE.CanvasTexture(compositeCanvas);
          } else {
            const existingTexture = texturesRef.current[physicalSide];
            const existingCanvas = existingTexture.image as HTMLCanvasElement;
            const eCtx = existingCanvas.getContext('2d');
            if (eCtx) {
              eCtx.clearRect(0, 0, 1024, 1024);
              eCtx.drawImage(compositeCanvas, 0, 0);
            }
          }

          mat.map = texturesRef.current[physicalSide];
          texturesRef.current[physicalSide].needsUpdate = true;
          const bumpKey = `${physicalSide}_embroidery_bump`;
          if (hasRelief) {
            let bumpTexture = texturesRef.current[bumpKey];
            if (!bumpTexture) {
              bumpTexture = new THREE.CanvasTexture(bumpCanvas);
              texturesRef.current[bumpKey] = bumpTexture;
            } else {
              const existingCanvas = bumpTexture.image as HTMLCanvasElement;
              const existingContext = existingCanvas.getContext('2d');
              existingContext?.clearRect(0, 0, existingCanvas.width, existingCanvas.height);
              existingContext?.drawImage(bumpCanvas, 0, 0);
            }
            mat.bumpMap = bumpTexture;
            bumpTexture.needsUpdate = true;
          } else {
            mat.bumpMap = null;
          }
          mat.bumpScale = reliefScale;
          mat.needsUpdate = true;
        };

        const physicalToTabs: Record<string, string[]> = {};
        const seen = new Set<string>();
        zones.forEach(z => {
          const key = zoneKey(z);
          if (!seen.has(key)) {
            seen.add(key);
            if (!physicalToTabs[z.side]) physicalToTabs[z.side] = [];
            physicalToTabs[z.side].push(key);
          }
        });

        if (Object.keys(physicalToTabs).length > 0) {
          Object.entries(physicalToTabs).forEach(([physicalSide, tabKeys]) => {
            updateFaceForSide(physicalSide, tabKeys);
          });
        } else {
          ['front', 'back', 'left', 'right', 'top'].forEach(s => updateFaceForSide(s, [s]));
        }
      }
    } finally {
      isUpdating3DRef.current = false;
      // Signal the demand-driven render loop to draw one fresh frame
      requestRenderRef.current?.();
    }
  }, [currentSide, product.name, dominantColor, zones, imprintMethod]);

  useEffect(() => {
    update3DTextures();
  }, [imprintMethod, update3DTextures]);

  // Single shared debounce so we never rebuild 3D textures more than once per
  // burst of changes, whichever call site triggers it.
  // 120 ms gives the user time to finish a drag/resize without triggering
  // multiple full texture rebuilds per gesture.
  const scheduleUpdate3D = useCallback(() => {
    if (canvasRenderDebounceRef.current) clearTimeout(canvasRenderDebounceRef.current);
    canvasRenderDebounceRef.current = setTimeout(() => {
      canvasRenderDebounceRef.current = null;
      update3DTextures();
    }, 120);
  }, [update3DTextures]);



  // ── Side tab change ──────────────────────────────────────────────────────────
  const changeSideTab = (tabKey: string) => {
    if (tabKey === currentSide) return;

    // Always cache both before changing the active side
    fabricHandle2DRef.current?.cacheCurrentSide();
    fabricHandle3DRef.current?.cacheCurrentSide();

    // Resolve physical side for 3D rotation
    const matchingZone = zones.find(z => zoneKey(z) === tabKey);
    const physicalSide = matchingZone ? matchingZone.side : tabKey;

    const ref = threeSceneRef.current;
    if (ref) {
      const rot = SIDE_ROTATIONS[physicalSide] || SIDE_ROTATIONS['front'];
      ref.modelGroup.rotation.set(rot.x, rot.y, rot.z);
      ref.controls.target.set(0, 0, 0);
      ref.camera.position.set(0, 1.5, 3.5);
    }

    setCurrentSide(tabKey);
    setSelectedObject(null);
    setLayers([]);

    // After React commits the new side, refresh layers + force 3D texture update
    queueMicrotask(() => {
      const handle = getActiveFabricHandle();
      if (handle) {
        setLayers(handle.getLayers());
      }
      update3DTextures();
    });
  };

  const handleViewChange = (mode: '2d' | '3d' | 'video') => {
    fabricHandle2DRef.current?.cacheCurrentSide();
    fabricHandle3DRef.current?.cacheCurrentSide();
    setViewMode(mode);
    if (mode === '3d') queueMicrotask(() => update3DTextures());
  };

  // ── Handlers ─────────────────────────────────────────────────────────────────
  const handleAddText = () => {
    if (!customText.trim()) {
      showToast(' Please enter some text!');
      return;
    }
    const id = Math.random().toString(36).substring(2, 11);

    // Add to both canvases
    fabricHandle2DRef.current?.addText(customText, textFont, textSize, textColor, textBold, textItalic, id);
    fabricHandle3DRef.current?.addText(customText, textFont, textSize, textColor, textBold, textItalic, id);

    // Force relative sync so the object lands inside the matching 3D imprint zone
    queueMicrotask(() => {
      const active = getActiveFabricHandle();
      const other = viewMode === '2d' ? fabricHandle3DRef.current : fabricHandle2DRef.current;

      if (active && other) {
        // Prefer the existing relative-stats API used by onObjectModified
        const stats = (active as any).getRelativeStats?.(id);
        if (stats) {
          other.applyRelativeStats(id, stats);
        }
      }

      fabricHandle2DRef.current?.cacheCurrentSide();
      fabricHandle3DRef.current?.cacheCurrentSide();
      scheduleUpdate3D();

      if (active) {
        setLayers(active.getLayers());
      }
    });

    setCustomText('');
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;

    let file = rawFile;
    const isVector = rawFile.name.match(/\.(pdf|ai|eps)$/i);
    if (isVector) {
      showToast(' Rendering vector file...');
      try {
        file = await normaliseToImage(rawFile);
      } catch (err) {
        showToast(' Failed to render vector file.');
        console.error(err);
        return;
      }
    }

    const processLogo = (fileObj: File) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const dataUrl = ev.target?.result as string;
        if (!dataUrl) return;

        const id = Math.random().toString(36).substring(2, 11);

        // Add to both canvases
        fabricHandle2DRef.current?.addLogoFile(dataUrl, id);
        fabricHandle3DRef.current?.addLogoFile(dataUrl, id);


        queueMicrotask(() => {
          // Force logo into the imprint zone on the 2D canvas
          fabricHandle2DRef.current?.fitSelectedToZone?.();
          fabricHandle2DRef.current?.centerSelected?.();

          fabricHandle2DRef.current?.cacheCurrentSide();
          fabricHandle3DRef.current?.cacheCurrentSide();
          scheduleUpdate3D();

          const active = getActiveFabricHandle();
          if (active) setLayers(active.getLayers());
        });
      };
      reader.readAsDataURL(fileObj);
    };

    if (removeBgEnabled) {
      setIsRemovingBg(true);
      showToast('Removing background... this may take a moment.');
      try {
        const blob = await removeImageBackground(file);
        const newFile = new File([blob], file.name.replace(/\.[^/.]+$/, "") + ".png", { type: "image/png" });
        processLogo(newFile);
        showToast('Background removed!');
      } catch (err) {
        console.error('Bg removal error:', err);
        showToast('Failed to remove background. Using original image.');
        processLogo(file);
      } finally {
        setIsRemovingBg(false);
      }
    } else {
      processLogo(file);
    }
    e.target.value = '';
  };

  const handleObjectModified = useCallback((id: string, stats: any) => {
    if (viewMode === '2d') {
      fabricHandle3DRef.current?.applyRelativeStats(id, stats);
    } else {
      fabricHandle2DRef.current?.applyRelativeStats(id, stats);
    }
    // Don't call update3DTextures() directly here — the object's own
    // fc.renderAll() already fires Fabric's 'after:render' event, which
    // routes through handleCanvasRender's debounce below. Calling it here too
    // meant every drag/resize triggered TWO full decal/texture rebuilds.
  }, [viewMode]);

  const handleOpacityChange = (v: number) => {
    setOpacity(v);
    getActiveFabricHandle()?.setOpacity(v);
  };

  const handleDownload2D = () => {
    const snap = fabricHandle2DRef.current?.getSnapshot();
    if (!snap) return;
    const link = document.createElement('a');
    link.download = `${product.name}_${currentSide}_custom.png`;
    link.href = snap;
    link.click();
    showToast('2D Design downloaded!');
  };

  const handleDownload3D = () => {
    const ref = threeSceneRef.current;
    if (!ref) return;
    ref.renderer.render(ref.scene, ref.camera);
    const dataURL = ref.renderer.domElement.toDataURL('image/png');
    const link = document.createElement('a');
    link.download = `${product.name}_3d_preview.png`;
    link.href = dataURL;
    link.click();
    showToast(' 3D Preview downloaded!');
  };

  // ── Capture helpers (used by Download + Email) ──────────────────────────────
  const capture2DSnapshot = (): string | null => {
    fabricHandle2DRef.current?.cacheCurrentSide();
    return fabricHandle2DRef.current?.getSnapshot() ?? null;
  };

  // The 3D canvas is display:none while in 2D view, so briefly switch to 3D,
  // render, capture, then switch back.
  const capture3DSnapshot = async (): Promise<string | null> => {
    const previousMode = viewMode;
    if (previousMode !== '3d') {
      setViewMode('3d');
      await new Promise(r => setTimeout(r, 200)); // let the viewport size itself
    }
    update3DTextures();

    const ref = threeSceneRef.current;
    let url: string | null = null;
    if (ref) {
      ref.renderer.render(ref.scene, ref.camera);
      url = ref.renderer.domElement.toDataURL('image/png');
    }

    if (previousMode !== '3d') setViewMode(previousMode);
    return url;
  };

  const dataUrlToFile = async (dataUrl: string, filename: string): Promise<File> => {
    const blob = await (await fetch(dataUrl)).blob();
    return new File([blob], filename, { type: 'image/png' });
  };

  const triggerDownload = (href: string, filename: string) => {
    const a = document.createElement('a');
    a.href = href;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const safeName = () => product.name.replace(/[^a-z0-9]+/gi, '_');

  // ── Download (2D / 3D / both) ───────────────────────────────────────────────
  const handleDownloadChoice = async (which: '2d' | '3d' | 'both') => {
    if (which === '2d' || which === 'both') {
      const snap = capture2DSnapshot();
      if (snap) {
        triggerDownload(snap, `${safeName()}_${currentSide}_2D.png`);
        showToast('2D design downloaded!');
      } else {
        showToast('Could not capture 2D design.');
      }
    }

    if (which === 'both') await new Promise(r => setTimeout(r, 400)); // avoid browser blocking multi-download

    if (which === '3d' || which === 'both') {
      const snap = await capture3DSnapshot();
      if (snap) {
        triggerDownload(snap, `${safeName()}_3D.png`);
        showToast('3D preview downloaded!');
      } else {
        showToast('Could not capture 3D preview.');
      }
    }
  };

  // ── Email (2D + 3D attached) ────────────────────────────────────────────────
  const handleEmailDesign = async () => {
    showToast('Preparing images...');
    const snap2D = capture2DSnapshot();
    const snap3D = await capture3DSnapshot();

    if (!snap2D && !snap3D) {
      showToast('Nothing to send yet.');
      return;
    }

    const files: File[] = [];
    if (snap2D) files.push(await dataUrlToFile(snap2D, `${safeName()}_${currentSide}_2D.png`));
    if (snap3D) files.push(await dataUrlToFile(snap3D, `${safeName()}_3D.png`));

    const subject = `My custom design – ${product.name}`;
    const body =
      `Hi,\n\nHere is my custom design for ${product.name}.\n\n` +
      `Colour: ${productColorName || 'Default'}\n` +
      `Imprint method: ${imprintMethod}\n` +
      `Imprint colour: ${imprintColor} (${pmsNumber})\n`;

    // Preferred: native share sheet / mail app with files attached
    if (navigator.canShare && navigator.canShare({ files })) {
      try {
        await navigator.share({ files, title: subject, text: body });
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return; // user closed the sheet
        console.error('Share failed, falling back', err);
      }
    }

    // Fallback: download the images and open a blank draft to attach them to
    files.forEach((f, i) => {
      setTimeout(() => triggerDownload(URL.createObjectURL(f), f.name), i * 400);
    });
    window.location.href =
      `mailto:?subject=${encodeURIComponent(subject)}` +
      `&body=${encodeURIComponent(body + '\n(Please attach the downloaded 2D and 3D images.)')}`;
    showToast('Images downloaded – attach them to the email.');
  };

  const handleDownloadPDF = async () => {
    if (generatingPdf) return;
    setGeneratingPdf(true);
    try {
      showToast('Generating PDF proof...');

      let threeDSnapshotDataUrl: string | null = null;
      if (threeSceneRef.current) {
        threeSceneRef.current.renderer.render(threeSceneRef.current.scene, threeSceneRef.current.camera);
        threeDSnapshotDataUrl = threeSceneRef.current.renderer.domElement.toDataURL('image/jpeg', 0.70);
      }

      let twoDSnapshotDataUrl: string | null = null;
      if (fabricHandle2DRef.current) {
        const snap = fabricHandle2DRef.current.getSnapshot();
        if (snap) {
          twoDSnapshotDataUrl = await new Promise<string>(res => {
            const img = new Image();
            img.onload = () => {
              const maxPx = 600;
              const ratio = img.width / img.height;
              const w = ratio >= 1 ? maxPx : Math.round(maxPx * ratio);
              const h = ratio >= 1 ? Math.round(maxPx / ratio) : maxPx;
              const c = document.createElement('canvas');
              c.width = w; c.height = h;
              const ctx = c.getContext('2d')!;
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, w, h);
              ctx.drawImage(img, 0, 0, w, h);
              res(c.toDataURL('image/jpeg', 0.70));
            };
            img.onerror = () => res(snap);
            img.src = snap;
          });
        }
      }

      // Only include 2D thumbnails in the PDF
      const sideThumbnailsDataUrls: Record<string, string> = {};
      Object.entries(sideThumbnails2DRef.current).forEach(([k, img]) => {
        if (img && img.src && img.src.startsWith('data:image/')) {
          sideThumbnailsDataUrls[k] = img.src;
        }
      });
      // Always use the freshest 2D snapshot for the current side
      if (twoDSnapshotDataUrl) {
        sideThumbnailsDataUrls[currentSide] = twoDSnapshotDataUrl;
      }

      const pdfDataUrl = await generateProductSpecSheet({
        product,
        customerId: getCustomerId(customerSession),
        customerName: customerSession?.name || null,
        customerEmail: customerSession?.email || null,
        colorName: productColorName || 'Default',
        colorHex: dominantColor || '#cccccc',
        imprintMethod,
        imprintColor,
        pmsNumber,
        imprintLocationCount,
        imprintLocations,
        // quantity,
        zones,
        twoDSnapshotDataUrl,
        threeDSnapshotDataUrl: null,
        sideThumbnails: sideThumbnailsDataUrls,
      }, true);
      if (!pdfDataUrl) throw new Error('No PDF was returned.');
      const pdfBlob = await (await fetch(pdfDataUrl)).blob();
      const url = URL.createObjectURL(new Blob([pdfBlob], { type: 'application/pdf' }));
      triggerDownload(url, `${safeName()}_design.pdf`);
      setPdfPreviewUrl(url);
      showToast('PDF downloaded successfully');
    } catch (e) {
      console.error(e);
      showToast('Failed to generate PDF');
    } finally {
      setGeneratingPdf(false);
    }
  };

  useEffect(() => {
    if (!customerSession || !pendingCustomerAction) return;
    setPendingCustomerAction(null);
    setShowCustomerAuth(false);
    setShowVideoGenerationConfirm(true);
  }, [customerSession, pendingCustomerAction]);


  const handleClearSide = () => getActiveFabricHandle()?.clearSide();

  const handleResetAll = () => {
    const seen = new Set<string>();
    zones.forEach(z => {
      const key = zoneKey(z);
      if (!seen.has(key)) {
        seen.add(key);
        sideObjects2DRef.current[key] = [];
        sideObjects3DRef.current[key] = [];
      }
    });
    if (seen.size === 0) {
      ['front', 'back', 'left', 'right', 'top'].forEach(s => {
        sideObjects2DRef.current[s] = [];
        sideObjects3DRef.current[s] = [];
      });
    }
    sideThumbnails2DRef.current = {};
    sideThumbnails3DRef.current = {};
    fabricHandle2DRef.current?.clearSide();
    fabricHandle3DRef.current?.clearSide();
    update3DTextures();
    showToast('Reset complete.');
  };

  const handleLogo3DUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;
    setLogo3DName(rawFile.name);

    let file = rawFile;
    const isVector = rawFile.name.match(/\.(pdf|ai|eps)$/i);
    if (isVector) {
      showToast('Rendering vector file...');
      try {
        file = await normaliseToImage(rawFile);
      } catch (err) {
        showToast('Failed to render vector file.');
        console.error(err);
        return;
      }
    }

    let imageSource: File | Blob = file;

    if (removeBgEnabled) {
      setIsRemovingBg(true);
      showToast('Removing background... this may take a moment.');
      try {
        imageSource = await removeImageBackground(file);
        showToast('Background removed!');
      } catch (err) {
        console.error('Bg removal error:', err);
        showToast('Failed to remove background. Using original image.');
      } finally {
        setIsRemovingBg(false);
      }
    }

    const url = URL.createObjectURL(imageSource);
    const img = new Image();
    img.onload = () => {
      setPendingLogoImg(img);
      showToast('Logo ready — click the 3D model!');
    };
    img.src = url;
    e.target.value = '';
  };

  const handleAdd3DEmoji = (emoji: string) => {
    const sz = 160;
    const ec = document.createElement('canvas');
    ec.width = sz; ec.height = sz;
    const ctx = ec.getContext('2d');
    if (ctx) {
      ctx.font = `${Math.floor(sz * 0.72)}px serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(emoji, sz / 2, sz / 2);
    }
    const img = new Image();
    img.onload = () => {
      setPendingLogoImg(img);
      showToast('Preset selected — click the 3D model!');
    };
    img.src = ec.toDataURL();
  };

  const handleUndoDecal = () => {
    getActiveFabricHandle()?.undoDecal();
  };

  const handleClearDecals = () => {
    getActiveFabricHandle()?.clearDecals();
  };

  const handleStampDecal = (
    u: number,
    v: number,
    hitObject: THREE.Object3D,
    materialIndex: number | undefined,
    resolvedTargetSide?: string,
    resolvedLocalU?: number
  ) => {
    const shape = shapeTypeRef.current;
    let targetSide: string;
    let localU: number;

    if (resolvedTargetSide !== undefined && resolvedLocalU !== undefined) {
      targetSide = resolvedTargetSide;
      localU = resolvedLocalU;
    } else {
      targetSide = currentSide;
      localU = u;

      let fallbackHitSide = 'front';
      if (shape === 'cylinder') {
        if (u >= 0.0 && u < 0.25) fallbackHitSide = 'back';
        else if (u >= 0.25 && u < 0.5) fallbackHitSide = 'right';
        else if (u >= 0.5 && u < 0.75) fallbackHitSide = 'front';
        else fallbackHitSide = 'left';
        localU = (u % 0.25) / 0.25;
      } else {
        if (['front', 'back', 'left', 'right', 'top'].includes(hitObject.name)) {
          fallbackHitSide = hitObject.name;
        } else {
          const matIndex = materialIndex;
          if (matIndex === 0) fallbackHitSide = 'right';
          else if (matIndex === 1) fallbackHitSide = 'left';
          else if (matIndex === 2) fallbackHitSide = 'top';
          else if (matIndex === 4) fallbackHitSide = 'front';
          else if (matIndex === 5) fallbackHitSide = 'back';
        }
      }

      const currentZoneConfig = zones.find(z => zoneKey(z) === currentSide);

      if (currentZoneConfig && currentZoneConfig.side === fallbackHitSide) {
        targetSide = currentSide;
      } else {
        const matchingZone = zones.find(z => z.side === fallbackHitSide);
        if (matchingZone) {
          targetSide = zoneKey(matchingZone);
        } else {
          targetSide = fallbackHitSide;
        }
      }
    }

    // Physical side for imprint lookup
    const matchingZoneForSide = zones.find(z => zoneKey(z) === targetSide);
    const physicalSide = matchingZoneForSide ? matchingZoneForSide.side : targetSide;

    // 3D imprint zone = allowed print area on the model
    const imprintZone =
      zones.find(z => {
        const name = ((z.name || '') as string).toLowerCase();
        return (
          z.side === physicalSide &&
          (z.source === '3d' ||
            (z as any).zone_type === 'imprint' ||
            name.includes('imprint'))
        );
      }) ||
      zones.find(z => z.side === physicalSide && z.source === '3d') ||
      zones.find(z => z.side === physicalSide);

    // ── Always place at the center of the imprint zone ───────────────────────
    // Express the target position as FRACTIONS (0..1) of the imprint zone
    // rather than as raw pixels against *today's* canvas size. If this stamp
    // requires switching to a different side tab first, the canvas can be
    // rebuilt at a different pixel size (different background image aspect
    // ratio) before the object is actually added — resolving to raw pixels up
    // front used stale dimensions and could place (or clip) the decal in the
    // wrong spot, which is why 3D-placed logos sometimes failed to show up.
    let xFrac: number;
    let yFrac: number;

    if (imprintZone) {
      xFrac = (imprintZone.x_percent + imprintZone.width_percent / 2) / 100;
      yFrac = (imprintZone.y_percent + imprintZone.height_percent / 2) / 100;
    } else {
      // No zone defined — fall back to direct UV mapping
      xFrac = localU;
      yFrac = v;
    }

    const opacityVal = placeOpacity / 100;

    // Build and add the fabric object using whatever the canvas size is AT THE
    // MOMENT we actually add it (i.e. after any side switch has resolved).
    const buildAndAddFabricObject = () => {
      const canvasSize = fabricHandle2DRef.current?.getCanvasSize() ?? { width: 600, height: 600 };
      const canvasX = xFrac * canvasSize.width;
      const canvasY = yFrac * canvasSize.height;

      if (placeType === 'text') {
        const text = (placeText || 'Text').trim();
        const fontSize = Math.round(placeSize * 0.25);

        const unwarpedCanvas = renderTextToCanvas(text, placeFont, fontSize, placeColor, true, false);
        const warpedCanvas = shape === 'cylinder' ? warpCylinder(unwarpedCanvas, 0.90, 0.12) : unwarpedCanvas;

        const fObj = new FabricImage(warpedCanvas, {
          left: canvasX,
          top: canvasY,
          originX: 'center',
          originY: 'center',
          scaleX: 0.5,
          scaleY: 0.5,
          angle: placeRotation,
          opacity: opacityVal,
          name: '__decal__'
        });
        (fObj as any)._unwarpedElement = unwarpedCanvas;

        fabricHandle2DRef.current?.addStampedObject(fObj);
        showToast(`Design stamped on ${targetSide.toUpperCase()}!`);
        scheduleUpdate3D();
      } else if (pendingLogoImg) {
        const unwarpedCanvas = document.createElement('canvas');
        unwarpedCanvas.width = pendingLogoImg.naturalWidth || pendingLogoImg.width;
        unwarpedCanvas.height = pendingLogoImg.naturalHeight || pendingLogoImg.height;
        const uCtx = unwarpedCanvas.getContext('2d');
        if (uCtx) uCtx.drawImage(pendingLogoImg, 0, 0);

        const warpedCanvas = shape === 'cylinder' ? warpCylinder(unwarpedCanvas, 0.90, 0.12) : unwarpedCanvas;
        const scale = (placeSize * 0.25) / Math.max(warpedCanvas.width, warpedCanvas.height);

        const fImg = new FabricImage(warpedCanvas, {
          left: canvasX,
          top: canvasY,
          originX: 'center',
          originY: 'center',
          scaleX: scale,
          scaleY: scale,
          angle: placeRotation,
          opacity: opacityVal,
          name: '__decal__'
        });
        (fImg as any)._unwarpedElement = unwarpedCanvas;

        fabricHandle2DRef.current?.addStampedObject(fImg);
        showToast(`Design stamped on ${targetSide.toUpperCase()}!`);
        scheduleUpdate3D();
      } else {
        showToast('Choose a logo or type text first!');
      }
    };

    if (targetSide && targetSide !== currentSide) {
      changeSideTab(targetSide);
      // Wait for the side switch (async state update + canvas rebuild/restore)
      // to actually land before resolving canvas size and adding the object.
      setTimeout(buildAndAddFabricObject, 60);
    } else {
      buildAndAddFabricObject();
    }
  };


  const handleSelectionChange = (obj: any) => {
    setSelectedObject(obj);
    if (obj) {
      const v = Math.round((obj.opacity ?? 1) * 100);
      setOpacity(v);
    }
    const handle = getActiveFabricHandle();
    if (handle) {
      setLayers(handle.getLayers());
    }
  };

  const handleCanvasRender = useCallback(() => {
    // Debounce: only run 3D texture sync once canvas activity settles (80ms)
    if (canvasRenderDebounceRef.current) clearTimeout(canvasRenderDebounceRef.current);
    canvasRenderDebounceRef.current = setTimeout(() => {
      canvasRenderDebounceRef.current = null;

      // Update layers UI (cheap — just reads object list)
      const handle2D = fabricHandle2DRef.current;
      if (handle2D) setLayers(handle2D.getLayers());

      // Only sync 3D textures when the 3D viewport is visible
      if (viewMode === '3d') {
        update3DTextures();
      }

      // Schedule debounced auto-save for signed-in customers
      if (isEmbed && customerSession && designsLoaded && !isRestoringDesignRef.current) {
        scheduleAutosaveRef.current();
      }
    }, 80);
  }, [update3DTextures, viewMode, isEmbed, customerSession, designsLoaded]);

  const handleSetZones = (logo: DesignZone | null, text: DesignZone | null) => {
    setLogoZone(logo);
    setTextZone(text);
  };

  const handleToggleRemoveBgQuick = () => {
    const active = getActiveFabricHandle();
    const selectedImage = selectedObject?.type === 'image'
      && selectedObject.name !== '__bg__'
      && selectedObject.name !== '__zone__';

    if (selectedImage) {
      if (!active || !selectedObject.id) {
        showToast('Could not find the selected image on the canvas.');
        return;
      }

      void (async () => {
        setIsRemovingBg(true);
        showToast('Removing background... this may take a moment.');
        try {
          const output = await removeImageBackground(await getFabricImageBlob(selectedObject));
          const dataUrl = await blobToDataUrl(output);
          const otherCanvas = active === fabricHandle2DRef.current
            ? fabricHandle3DRef.current
            : fabricHandle2DRef.current;
          const [updatedSelected, updatedOther] = await Promise.all([
            active.replaceSelectedImageSource(dataUrl),
            otherCanvas?.replaceImageSource(selectedObject.id, dataUrl) ?? false,
          ]);
          if (!updatedSelected && !updatedOther) {
            throw new Error('Could not update the selected logo.');
          }
          fabricHandle2DRef.current?.cacheCurrentSide();
          fabricHandle3DRef.current?.cacheCurrentSide();
          scheduleUpdate3D();
          showToast('Background removed!');
        } catch (error) {
          console.error('Bg removal error:', error);
          showToast(error instanceof Error ? error.message : 'Failed to remove the background.');
        } finally {
          setIsRemovingBg(false);
        }
      })();
      return;
    }

    if (selectedObject) {
      showToast('Select an image layer to remove its background, or deselect it to set automatic removal for the next upload.');
      return;
    }

    const next = !removeBgEnabled;
    setRemoveBgEnabled(next);
    showToast(next
      ? 'Background removal enabled for the next upload. Select a logo and use Remove BG to process it now.'
      : 'Background removal disabled.');
  };

  const unitPrice = 14.24;
  const decorationPrice = 1.25;
  const setupFee = 35;
  const shippingEstimate = 4;
  // const totalPrice = quantity * unitPrice + setupFee + shippingEstimate;

  const zones2D = useMemo(() => zones.filter(z => z.source !== '3d'), [zones]);
  const zones3D = useMemo(() => zones.filter(z => z.source === '3d'), [zones]);
  const buildDesignSnapshot = useCallback(async () => {
    fabricHandle2DRef.current?.snapshotCurrentSide();
    const rawSideObjects: Record<string, any[]> = {};
    const signatureParts: Record<string, any[]> = {};
    Object.entries(sideObjects2DRef.current).forEach(([side, items]) => {
      if (Array.isArray(items) && items.length > 0) {
        rawSideObjects[side] = JSON.parse(JSON.stringify(items));
        signatureParts[side] = items.map((o: any) => ({
          id: o.id,
          name: o.name,
          left: Math.round((o.left || 0) * 10) / 10,
          top: Math.round((o.top || 0) * 10) / 10,
          scaleX: Math.round((o.scaleX || 1) * 1000) / 1000,
          scaleY: Math.round((o.scaleY || 1) * 1000) / 1000,
          angle: Math.round((o.angle || 0) * 10) / 10,
          opacity: Math.round((o.opacity ?? 1) * 100) / 100,
          flipX: !!o.flipX,
          flipY: !!o.flipY,
          srcLen: typeof o._sourceDataUrl === 'string' ? o._sourceDataUrl.length : 0,
        }));
      }
    });

    const payload = {
      color_name: productColorName || 'Default',
      imprint_method: imprintMethod,
      imprint_color: imprintColor,
      pms_number: pmsNumber,
      active_side: currentSide,
      design_data: {
        sideObjects: rawSideObjects,
        imprintLocations,
        imprintLocationCount,
      },
    };

    const signature = JSON.stringify({
      color_name: payload.color_name,
      imprint_method: payload.imprint_method,
      imprint_color: payload.imprint_color,
      pms_number: payload.pms_number,
      active_side: payload.active_side,
      imprintLocations,
      imprintLocationCount,
      sides: signatureParts,
    });

    const layerCount = Object.values(rawSideObjects).reduce((sum, items) => sum + items.length, 0);
    let thumbnail: string | null = null;
    try {
      const snap = fabricHandle2DRef.current?.getSnapshot();
      thumbnail = await createCompactThumbnail(snap);
    } catch {
      thumbnail = null;
    }

    return { payload, signature, layerCount, thumbnail };
  }, [productColorName, imprintMethod, imprintColor, pmsNumber, currentSide, imprintLocations, imprintLocationCount]);

  const applySavedDesign = useCallback((design: SavedDesignSummary, notify = true) => {
    const sideData = design.design_data?.sideObjects || {};
    isRestoringDesignRef.current = true;

    // Clear existing side caches and repopulate from saved design
    const nextSides: Record<string, any[]> = {};
    Object.entries(sideData).forEach(([side, items]) => {
      if (Array.isArray(items)) {
        nextSides[side] = JSON.parse(JSON.stringify(items));
      }
    });
    sideObjects2DRef.current = nextSides;
    sideObjects3DRef.current = JSON.parse(JSON.stringify(nextSides));
    sideThumbnails2DRef.current = {};
    sideThumbnails3DRef.current = {};

    if (design.color_name) {
      handleProductColorChange(design.color_name);
    }
    if (design.imprint_method) setImprintMethod(design.imprint_method);
    if (design.imprint_color) setImprintColor(design.imprint_color);
    if (design.pms_number) setPmsNumber(design.pms_number);
    if (design.design_data?.imprintLocations) {
      setImprintLocations(design.design_data.imprintLocations);
    }
    if (typeof design.design_data?.imprintLocationCount === 'number') {
      setImprintLocationCount(design.design_data.imprintLocationCount);
    }

    const targetSide = design.active_side || currentSide;
    const targetObjects = nextSides[targetSide] || [];

    if (targetSide !== currentSide) {
      pendingRestoreSideRef.current = { side: targetSide, objects: targetObjects };
      changeSideTab(targetSide);
      setTimeout(() => {
        const pending = pendingRestoreSideRef.current;
        if (pending) {
          pendingRestoreSideRef.current = null;
          fabricHandle2DRef.current?.restoreObjects(pending.objects);
        }
        setTimeout(() => {
          isRestoringDesignRef.current = false;
          lastDecalHashRef.current = '';
          update3DTextures();
        }, 120);
      }, 120);
    } else {
      fabricHandle2DRef.current?.restoreObjects(targetObjects);
      setTimeout(() => {
        isRestoringDesignRef.current = false;
        lastDecalHashRef.current = '';
        update3DTextures();
      }, 120);
    }

    // Update last saved signature so restoring does not immediately trigger a redundant autosave
    const sigSides: Record<string, any[]> = {};
    Object.entries(nextSides).forEach(([side, items]) => {
      if (items.length > 0) {
        sigSides[side] = items.map((o: any) => ({
          id: o.id,
          name: o.name,
          left: Math.round((o.left || 0) * 10) / 10,
          top: Math.round((o.top || 0) * 10) / 10,
          scaleX: Math.round((o.scaleX || 1) * 1000) / 1000,
          scaleY: Math.round((o.scaleY || 1) * 1000) / 1000,
          angle: Math.round((o.angle || 0) * 10) / 10,
          opacity: Math.round((o.opacity ?? 1) * 100) / 100,
          flipX: !!o.flipX,
          flipY: !!o.flipY,
          srcLen: typeof o._sourceDataUrl === 'string' ? o._sourceDataUrl.length : 0,
        }));
      }
    });
    lastSavedSignatureRef.current = JSON.stringify({
      color_name: design.color_name || productColorName || 'Default',
      imprint_method: design.imprint_method || imprintMethod,
      imprint_color: design.imprint_color || imprintColor,
      pms_number: design.pms_number || pmsNumber,
      active_side: targetSide,
      imprintLocations: design.design_data?.imprintLocations || imprintLocations,
      imprintLocationCount: design.design_data?.imprintLocationCount ?? imprintLocationCount,
      sides: sigSides,
    });

    if (notify) {
      showToast(design.is_autosave ? 'Restored your last saved design.' : `Restored "${design.name}".`);
    }
  }, [currentSide, imprintColor, imprintLocationCount, imprintLocations, imprintMethod, pmsNumber, productColorName, showToast, update3DTextures]);

  const performAutosave = useCallback(async () => {
    if (!isEmbed || !customerSession || !product.embed_token || isRestoringDesignRef.current) return;
    if (!imagesReady) return;
    const { payload, signature, layerCount, thumbnail } = await buildDesignSnapshot();
    if (signature === lastSavedSignatureRef.current) return;
    if (layerCount === 0 && !savedAutosave) return;

    setDesignSaveStatus('saving');
    try {
      const response = await customerApiFetch(`/api/embed/products/${product.id}/customer/designs/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          embed_token: product.embed_token,
          is_autosave: true,
          thumbnail,
          ...payload,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not auto-save design.');
      lastSavedSignatureRef.current = signature;
      setSavedAutosave({ ...data, design_data: payload.design_data });
      setLastSavedAt(data.updated_at);
      setDesignSaveStatus('saved');
    } catch (error) {
      console.error('Auto-save failed:', error);
      setDesignSaveStatus('error');
    }
  }, [buildDesignSnapshot, customerSession, imagesReady, isEmbed, product.embed_token, product.id, savedAutosave]);

  const scheduleAutosaveRef = useRef<() => void>(() => {});
  scheduleAutosaveRef.current = () => {
    if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = setTimeout(() => {
      autosaveTimerRef.current = null;
      void performAutosave();
    }, 2200);
  };

  useEffect(() => {
    return () => {
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    };
  }, []);

  // Load saved designs when customer logs in for this product
  useEffect(() => {
    if (!isEmbed || !customerSession || !product.embed_token) {
      setSavedAutosave(null);
      setSavedSnapshots([]);
      setDesignsLoaded(false);
      setDesignSaveStatus('idle');
      setLastSavedAt(null);
      hasAutoRestoredRef.current = false;
      lastSavedSignatureRef.current = '';
      setShowHistoryDrawer(false);
      return;
    }

    let active = true;
    setDesignsLoading(true);
    const url = `/api/embed/products/${product.id}/customer/designs/?embed_token=${encodeURIComponent(product.embed_token)}`;
    void customerApiFetch(url)
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not load saved designs.');
        if (!active) return;
        const autosave: SavedDesignSummary | null = data.autosave || null;
        setSavedAutosave(autosave);
        setSavedSnapshots(Array.isArray(data.snapshots) ? data.snapshots : []);
        if (autosave) {
          setLastSavedAt(autosave.updated_at);
          setDesignSaveStatus('saved');
        }
        setDesignsLoaded(true);
      })
      .catch(error => {
        if (active) {
          console.error('Could not load saved designs:', error);
          setDesignsLoaded(true);
        }
      })
      .finally(() => {
        if (active) setDesignsLoading(false);
      });

    return () => { active = false; };
  }, [customerSession, isEmbed, product.embed_token, product.id]);

  // Automatically restore latest saved design once images are ready after login
  useEffect(() => {
    if (!isEmbed || !customerSession || !designsLoaded || !imagesReady) return;
    if (hasAutoRestoredRef.current) return;
    hasAutoRestoredRef.current = true;
    if (!savedAutosave || savedAutosave.layer_count === 0) return;
    const timer = setTimeout(() => {
      applySavedDesign(savedAutosave, true);
    }, 180);
    return () => clearTimeout(timer);
  }, [applySavedDesign, customerSession, designsLoaded, imagesReady, isEmbed, savedAutosave]);

  // Auto-save when customer changes color or imprint settings
  useEffect(() => {
    if (!isEmbed || !customerSession || !designsLoaded || !imagesReady || isRestoringDesignRef.current) return;
    scheduleAutosaveRef.current();
  }, [customerSession, designsLoaded, imagesReady, imprintColor, imprintLocationCount, imprintLocations, imprintMethod, isEmbed, pmsNumber, productColorName]);

  const handleSaveSnapshot = async (customName: string): Promise<boolean> => {
    if (!product.embed_token || !customerSession) return false;
    setSavingSnapshot(true);
    try {
      const { payload, thumbnail, signature } = await buildDesignSnapshot();
      const snapshotName = customName || `${payload.color_name} · ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      const response = await customerApiFetch(`/api/embed/products/${product.id}/customer/designs/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          embed_token: product.embed_token,
          name: snapshotName,
          is_autosave: false,
          thumbnail,
          ...payload,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not save snapshot.');
      lastSavedSignatureRef.current = signature;
      setSavedSnapshots(current => [data, ...current].slice(0, 30));
      setLastSavedAt(data.updated_at);
      setDesignSaveStatus('saved');
      showToast(`Saved "${data.name}".`);
      return true;
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not save design version.');
      return false;
    } finally {
      setSavingSnapshot(false);
    }
  };

  const handleRestoreDesign = async (design: SavedDesignSummary) => {
    if (!product.embed_token || !customerSession) return;
    setRestoringDesignId(design.id);
    try {
      let fullDesign = design;
      if (!design.design_data) {
        const response = await customerApiFetch(
          `/api/embed/products/${product.id}/customer/designs/${design.id}/?embed_token=${encodeURIComponent(product.embed_token)}`
        );
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not load saved design.');
        fullDesign = data;
      }
      if (viewMode === 'video') setViewMode('2d');
      applySavedDesign(fullDesign, true);
      setShowHistoryDrawer(false);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not restore saved design.');
    } finally {
      setRestoringDesignId(null);
    }
  };

  const handleDeleteDesign = async (designId: number) => {
    if (!product.embed_token || !customerSession) return;
    try {
      const response = await customerApiFetch(
        `/api/embed/products/${product.id}/customer/designs/${designId}/?embed_token=${encodeURIComponent(product.embed_token)}`,
        { method: 'DELETE' }
      );
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Could not delete saved design.');
      }
      if (savedAutosave?.id === designId) {
        setSavedAutosave(null);
        lastSavedSignatureRef.current = '';
      } else {
        setSavedSnapshots(current => current.filter(item => item.id !== designId));
      }
      showToast('Saved design removed.');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not delete saved design.');
    }
  };

  const activeColorVideoInfo = getColorVideoInfo(activeColorName);
  const currentVideoUrl = activeColorVideoInfo.videoUrl;
  const activeVideoStatus = activeColorVideoInfo.status;
  const activeVideoError = activeColorVideoInfo.error;
  const activeColorHex = getColorHex(activeColorName);
  const activeColorThumbnail = getColorThumbnail(activeColorName);
  const activeColorIsPersonalized = activeColorVideoInfo.isPersonalized;
  if (requiresInitialCustomerAuth && product.embed_token) {
    return (
      <div className="studio-customizer">
        <CustomerAuthModal
          productId={product.id}
          embedToken={product.embed_token}
          required
          onAuthenticated={session => {
            setCustomerSession(session);
            setShowCustomerAuth(false);
            showToast(`Signed in as ${session.email}.`);
          }}
        />
      </div>
    );
  }

  return (
    <div className="studio-customizer">

      <StudioNavbar
        brandName={isEmbed ? (clientName || 'Neura 3D') : 'Neura 3D'}
        productName={product.name}
        productId={product.id}
        presentationProducts={presentationProducts}
        onPresentationProductChange={onPresentationProductChange ? id => {
          const next = presentationProducts?.find(item => item.id === id);
          if (next) onPresentationProductChange(next);
        } : undefined}
        onBack={onBack}
        viewMode={viewMode}
        onViewChange={handleViewChange}
        canUse3DView={canUse3DView}
        canUseVideoView={canUseVideoView}
        isEmbed={isEmbed}
        signedIn={Boolean(customerSession)}
        userEmail={customerSession?.email}
        onSignIn={() => setShowCustomerAuth(true)}
        onSignOut={() => {
          clearCustomerSession();
          setCustomerSession(null);
          showToast('You have signed out.');
        }}
        showImprintArea={showImprintArea}
        onToggleZones={() => setShowImprintArea(visible => !visible)}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={() => fabricHandle2DRef.current?.undo()}
        onRedo={() => fabricHandle2DRef.current?.redo()}
        historyOpen={showHistoryDrawer}
        historyCount={savedSnapshots.length + (savedAutosave ? 1 : 0) + customerVideoJobs.length}
        saveStatus={designSaveStatus}
        onOpenHistory={() => setShowHistoryDrawer(true)}
        ready={imagesReady}
        generatingPdf={generatingPdf}
        onDownloadPdf={() => { void handleDownloadPDF(); }}
        onDownloadImage={which => { void handleDownloadChoice(which); }}
        onEmail={() => { void handleEmailDesign(); }}
      />

      {!imagesReady ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, height: '100%', gap: '1rem', color: '#64748b' }}>
          <Loader2 size={48} style={{ animation: 'spin 1s linear infinite' }} />
          <p style={{ fontWeight: 500, fontSize: '1.2rem' }}>Preparing Product Editor...</p>
          <style>{`
            @keyframes spin {
              from { transform: rotate(0deg); }
              to { transform: rotate(360deg); }
            }
          `}</style>
        </div>
      ) : (
        <><div className={`studio-workspace ${viewMode === 'video' ? 'video-mode' : ''}`}>
          {viewMode !== 'video' && <LeftSidebar
            customText={customText}
            setCustomText={setCustomText}
            textFont={textFont}
            setTextFont={setTextFont}
            textSize={textSize}
            setTextSize={setTextSize}
            textColor={textColor}
            setTextColor={setTextColor}
            onAddText={handleAddText}
            onLogoUpload={handleLogoUpload}
            selectedObject={selectedObject}
            opacity={opacity}
            onOpacityChange={handleOpacityChange}
            onBringFront={() => getActiveFabricHandle()?.bringFront()}
            onSendBack={() => getActiveFabricHandle()?.sendBack()}
            onDeleteObject={() => getActiveFabricHandle()?.deleteSelected()}
            currentSide={currentSide}
            onSideChange={changeSideTab}
            productColorName={productColorName}
            setProductColorName={handleProductColorChange}
            baseColorName={product.color_name}
            baseColorHex={product.color_hex}
            imprintLocationCount={imprintLocationCount}
            setImprintLocationCount={setImprintLocationCount}
            imprintLocations={imprintLocations}
            setImprintLocations={setImprintLocations}
            imprintMethod={imprintMethod}
            setImprintMethod={setImprintMethod}
            imprintColor={imprintColor}
            setImprintColor={setImprintColor}
            pmsNumber={pmsNumber}
            setPmsNumber={setPmsNumber}
            showImprintArea={showImprintArea}
            setShowImprintArea={setShowImprintArea}
            availableImprintMethods={product.imprint_methods || []}
            productMaterial={product.material}
            placementMode={placementMode}
            setPlacementMode={setPlacementMode}
            placeType={placeType}
            setPlaceType={setPlaceType}
            placeText={placeText}
            setPlaceText={setPlaceText}
            placeFont={placeFont}
            setPlaceFont={setPlaceFont}
            placeColor={placeColor}
            setPlaceColor={setPlaceColor}
            onLogo3DUpload={handleLogo3DUpload}
            onUndoDecal={handleUndoDecal}
            onClearDecals={handleClearDecals}
            logo3DName={logo3DName}
            removeBgEnabled={removeBgEnabled}
            setRemoveBgEnabled={setRemoveBgEnabled}
            isRemovingBg={isRemovingBg}
            zones={zones}
            colorVariants={product.color_variants}
            activeZoneDecorationMethods={
              // Collect all decoration_methods from ALL zones on the product and flatten/dedupe
              Array.from(new Set(
                zones
                  .filter(z => (z.decoration_methods?.length ?? 0) > 0)
                  .flatMap(z => z.decoration_methods ?? [])
              ))
            } />}

          <main className="studio-main">

            <div
              className="studio-2d-viewport-container"
              style={viewMode === '2d' ? { display: 'flex' } : { display: 'none' }}
            >
              <FabricCanvas2D
                ref={fabricHandle2DRef}
                product={displayProduct}
                currentSide={currentSide}
                physicalSide={zones.find(zone => zoneKey(zone) === currentSide)?.side || currentSide}
                selectedZoneId={selectedZoneId}
                zones={zones}
                sideObjects={sideObjects2DRef}
                sideThumbnails={sideThumbnails3DRef}
                onSelectionChange={handleSelectionChange}
                onCanvasRender={handleCanvasRender}
                onSetZones={handleSetZones}
                showToast={showToast}
                showImprintArea={showImprintArea}
                onBackgroundLoaded={() => {
                  if (!shapeTypeRef.current) {
                    shapeTypeRef.current = 'cylinder';
                  }
                }}
                onObjectModified={handleObjectModified}
                onHistoryChange={handleHistoryChange}
                viewMode={viewMode} />
            </div>

            <div style={{ display: viewMode === '3d' ? 'block' : 'none', width: '100%', height: '100%' }}>
              <ThreeViewport
                product={displayProduct}
                currentSide={currentSide}
                zones={zones3D}
                dominantColor={dominantColor}
                preloadedImages={preloadedImages}
                imagesReady={imagesReady}
                cylinderCanvas={getCylinderCanvas()}
                textures={texturesRef}
                sideThumbnails={sideThumbnails3DRef}
                onThreeReady={(sceneRef) => { threeSceneRef.current = sceneRef; }}
                onShapeResolved={(shape) => { shapeTypeRef.current = shape; }}
                onModelBuilt={() => {
                  update3DTextures();
                }}
                onSideChange={changeSideTab}
                imprintMethod={imprintMethod}
                placementMode={placementMode}
                placeSize={placeSize}
                onStampDecal={handleStampDecal}
                onRequestRender={(fn) => { requestRenderRef.current = fn; }} />
            </div>

            <div className="studio-video-viewport" style={{ display: viewMode === 'video' ? 'flex' : 'none' }}>
              <div className="studio-video-shell">
                <div className="studio-video-header">
                  <div className="studio-video-header-title">
                    <span
                      className="studio-video-color-dot"
                      style={{ backgroundColor: activeColorHex }}
                      aria-hidden="true"
                    />
                    <div>
                      <strong>{activeColorName}</strong>
                      <span>
                        {readyVideosCount} of {colorVideoEntries.length} color{colorVideoEntries.length === 1 ? '' : 's'} ready
                        {generatingVideosCount > 0 ? ` · ${generatingVideosCount} generating` : ''}
                      </span>
                    </div>
                  </div>
                  <div className="studio-video-header-actions">
                    {generatingVideosCount > 0 && (
                      <span className="studio-video-pill generating">
                        <Loader2 size={13} className="studio-video-spinner" />
                        {generatingVideosCount} in progress
                      </span>
                    )}
                    {isEmbed && hasVideoSources && Boolean(product.embed_token) && !hasActiveOrCompletedCustomerVideo && (
                      <button
                        type="button"
                        className="studio-video-generate-btn"
                        onClick={() => beginCustomerVideoGeneration(activeColorName)}
                        disabled={startingVideoGeneration || Boolean(customerSession && !customerVideosLoaded)}
                      >
                        {latestCustomerVideo?.status === 'failed'
                          ? <><RefreshCw size={15} /> Retry {activeColorName} video</>
                          : <><Sparkles size={15} /> Generate {activeColorName} video</>}
                      </button>
                    )}
                    {currentVideoUrl && (
                      <a
                        className="studio-video-download-btn"
                        href={resolveMediaUrl(currentVideoUrl)}
                        download={`${product.name}-${activeColorName}.mp4`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Download size={15} />
                        Download
                      </a>
                    )}
                  </div>
                </div>

                <div className="studio-video-stage">
                  {currentVideoUrl ? (
                    <div className="studio-video-player-wrap">
                      <span className="studio-video-stage-badge">
                        <span
                          className="studio-video-color-dot sm"
                          style={{ backgroundColor: activeColorHex }}
                          aria-hidden="true"
                        />
                        {activeColorName}
                        <i aria-hidden="true">·</i>
                        {activeColorIsPersonalized ? 'Your custom video' : 'Product preview'}
                      </span>
                      <video
                        key={currentVideoUrl}
                        className="studio-video-player"
                        src={resolveMediaUrl(currentVideoUrl)}
                        poster={activeColorThumbnail || resolveMediaUrl(displayProduct.image_url)}
                        controls
                        loop
                        muted
                        playsInline
                        preload="metadata"
                        aria-label={`${product.name} ${activeColorName} AI-generated product video`}
                      />
                    </div>
                  ) : (
                    <div className={`studio-video-empty ${activeVideoStatus === 'failed' ? 'is-failed' : ''} ${activeVideoStatus === 'generating' ? 'is-generating' : ''}`}>
                      {activeColorThumbnail && (
                        <div className="studio-video-empty-preview">
                          <img src={activeColorThumbnail} alt={`${product.name} in ${activeColorName}`} />
                          {activeVideoStatus === 'generating' && (
                            <span className="studio-video-empty-ring">
                              <Loader2 size={26} className="studio-video-spinner" />
                            </span>
                          )}
                        </div>
                      )}
                      {!activeColorThumbnail && (
                        <div className="studio-video-empty-icon">
                          {activeVideoStatus === 'generating'
                            ? <Loader2 size={28} className="studio-video-spinner" />
                            : activeVideoStatus === 'failed'
                              ? <AlertCircle size={28} />
                              : <Film size={28} />}
                        </div>
                      )}
                      <strong>
                        {activeVideoStatus === 'generating'
                          ? `Generating ${activeColorName} video...`
                          : activeVideoStatus === 'failed'
                            ? `${activeColorName} video failed`
                            : isEmbed
                              ? (hasVideoSources ? `No video for ${activeColorName} yet` : `No images for ${activeColorName}`)
                              : `No AI video for ${activeColorName} yet`}
                      </strong>
                      <span>
                        {activeVideoStatus === 'generating'
                          ? 'You can switch to another color and keep creating videos — this preview updates automatically when ready.'
                          : activeVideoStatus === 'failed'
                            ? (activeVideoError || 'Something went wrong. Please retry generating this color.')
                            : isEmbed
                              ? (hasVideoSources
                                ? `Generate a personalized video using your current logo placement on every available view of ${activeColorName}.`
                                : 'This color does not have source product images uploaded yet.')
                              : 'Video generation is available to signed-in customers in the storefront.'}
                      </span>
                      {isEmbed && hasVideoSources && Boolean(product.embed_token) && !hasActiveOrCompletedCustomerVideo && (
                        <button
                          type="button"
                          className="studio-video-generate-btn"
                          onClick={() => beginCustomerVideoGeneration(activeColorName)}
                          disabled={startingVideoGeneration || Boolean(customerSession && !customerVideosLoaded)}
                        >
                          {latestCustomerVideo?.status === 'failed'
                            ? <><RefreshCw size={15} /> Retry video generation</>
                            : <><Sparkles size={15} /> Generate {activeColorName} video</>}
                        </button>
                      )}
                      {!customerSession && isEmbed && (
                        <span className="studio-customer-video-note">Sign in to save and track your generated videos.</span>
                      )}
                    </div>
                  )}
                </div>

                {colorVideoEntries.length > 0 && (
                  <div className="studio-color-video-panel" aria-label="Videos by color">
                    <div className="studio-color-video-panel-head">
                      <div>
                        <strong>Color videos</strong>
                        <span>
                          {isEmbed
                            ? 'Select a color to preview or generate its own video with your design.'
                            : 'Select a color to preview its video.'}
                        </span>
                      </div>
                      <span className="studio-color-video-count">
                        {readyVideosCount} / {colorVideoEntries.length} ready
                      </span>
                    </div>

                    <div className="studio-color-video-grid">
                      {colorVideoEntries.map(entry => {
                        const isSelected = entry.colorName === activeColorName;
                        const thumb = getColorThumbnail(entry.colorName);
                        const hex = getColorHex(entry.colorName);
                        const statusLabel = entry.status === 'generating'
                          ? 'Generating'
                          : entry.status === 'failed'
                            ? 'Failed'
                            : entry.hasReadyVideo
                              ? 'Ready'
                              : !entry.hasSources
                                ? 'No images'
                                : 'Not generated';
                        const statusClass = entry.status === 'generating'
                          ? 'generating'
                          : entry.status === 'failed'
                            ? 'failed'
                            : entry.hasReadyVideo
                              ? 'ready'
                              : 'idle';

                        return (
                          <div
                            key={entry.colorName}
                            role="button"
                            tabIndex={0}
                            aria-pressed={isSelected}
                            className={`studio-color-video-card ${isSelected ? 'is-selected' : ''} is-${statusClass}`}
                            onClick={() => {
                              handleProductColorChange(entry.colorName);
                              setSelectedCustomerVideoId(entry.customerJob?.id ?? null);
                            }}
                            onKeyDown={event => {
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                handleProductColorChange(entry.colorName);
                                setSelectedCustomerVideoId(entry.customerJob?.id ?? null);
                              }
                            }}
                          >
                            <div className="studio-color-video-thumb">
                              {thumb ? (
                                <img src={thumb} alt={entry.colorName} />
                              ) : (
                                <span
                                  className="studio-color-video-thumb-fill"
                                  style={{ backgroundColor: hex }}
                                />
                              )}
                              <span
                                className="studio-color-video-swatch"
                                style={{ backgroundColor: hex }}
                                aria-hidden="true"
                              />
                              {entry.hasReadyVideo && (
                                <span className="studio-color-video-play" aria-hidden="true">
                                  <Play size={12} fill="currentColor" />
                                </span>
                              )}
                              {entry.status === 'generating' && (
                                <span className="studio-color-video-play is-spin" aria-hidden="true">
                                  <Loader2 size={13} className="studio-video-spinner" />
                                </span>
                              )}
                            </div>

                            <div className="studio-color-video-meta">
                              <strong title={entry.colorName}>{entry.colorName}</strong>
                              <span className={`studio-color-video-status is-${statusClass}`}>
                                {statusClass === 'ready' && <CheckCircle2 size={12} />}
                                {statusClass === 'generating' && <Loader2 size={12} className="studio-video-spinner" />}
                                {statusClass === 'failed' && <AlertCircle size={12} />}
                                {statusLabel}
                              </span>
                            </div>

                            <div className="studio-color-video-card-action">
                              {entry.canGenerate ? (
                                <button
                                  type="button"
                                  className={`studio-color-card-btn ${entry.status === 'failed' ? 'is-retry' : ''}`}
                                  onClick={event => {
                                    event.stopPropagation();
                                    beginCustomerVideoGeneration(entry.colorName);
                                  }}
                                  disabled={startingVideoGeneration || Boolean(customerSession && !customerVideosLoaded)}
                                >
                                  {entry.status === 'failed'
                                    ? <><RefreshCw size={12} /> Retry</>
                                    : <><Sparkles size={12} /> Generate</>}
                                </button>
                              ) : entry.hasReadyVideo ? (
                                <span className="studio-color-card-hint">
                                  {isSelected ? 'Playing' : 'View'}
                                </span>
                              ) : entry.status === 'generating' ? (
                                <span className="studio-color-card-hint is-generating">Working...</span>
                              ) : (
                                <span className="studio-color-card-hint">—</span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {isEmbed && (
                      <span className="studio-customer-video-note">
                        One personalized video can be generated per color. Failed generations can be retried anytime.
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          </main>

          {viewMode !== 'video' && <RightSidebar
            product={displayProduct}
            zones={zones}
            currentSide={currentSide}
            onSideChange={changeSideTab}
            selectedObject={selectedObject}
            opacity={opacity}
            onOpacityChange={handleOpacityChange}
            removeBgEnabled={removeBgEnabled}
            isRemovingBg={isRemovingBg}
            onToggleRemoveBg={handleToggleRemoveBgQuick}
            onFlipHorizontal={() => getActiveFabricHandle()?.flipSelectedHorizontal()}
            onFlipVertical={() => getActiveFabricHandle()?.flipSelectedVertical()}
            onCenterSelected={() => getActiveFabricHandle()?.centerSelected()}
            onFitSelected={() => getActiveFabricHandle()?.fitSelectedToZone()}
            onDeleteObject={() => getActiveFabricHandle()?.deleteSelected()}
            onDownload3D={handleDownload3D}
            onDownload2D={handleDownload2D}
            onClearSide={handleClearSide}
            onResetAll={handleResetAll}
            layers={layers}
            onSelectLayer={(id) => getActiveFabricHandle()?.selectLayer(id)}
            onDeleteLayer={(id) => getActiveFabricHandle()?.deleteLayer(id)}
            onMoveLayer={(id, dir) => getActiveFabricHandle()?.moveLayer(id, dir)}
            getPhysicalStats={(w, h) => getActiveFabricHandle()?.getPhysicalStats(w, h) || null}
            setPhysicalSize={(w, h, lock, azw, azh) => getActiveFabricHandle()?.setPhysicalSize(w, h, lock, azw, azh)}
            setPhysicalPlacement={(l, t, azw, azh) => getActiveFabricHandle()?.setPhysicalPlacement(l, t, azw, azh)}
            viewMode={viewMode}
            imprintMethod={imprintMethod}
            selectedZoneId={selectedZoneId}
            onZoneSelect={setSelectedZoneId} />}
        </div></>
      )}

      {showVideoGenerationConfirm && (
        <div
          className="studio-video-confirm-overlay"
          onClick={() => { if (!startingVideoGeneration) closeVideoGenerationConfirm(); }}
        >
          <div
            className="studio-video-confirm-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="studio-video-confirm-title"
            onClick={event => event.stopPropagation()}
          >
            <div className="studio-video-confirm-head">
              {confirmColorThumbnail ? (
                <img
                  className="studio-video-confirm-thumb"
                  src={confirmColorThumbnail}
                  alt={`${product.name} in ${confirmColorName}`}
                />
              ) : (
                <span className="studio-video-confirm-icon">
                  <Film size={22} />
                </span>
              )}
              <div>
                <span className="studio-video-confirm-chip">
                  <span
                    className="studio-video-color-dot sm"
                    style={{ backgroundColor: confirmColorHex }}
                    aria-hidden="true"
                  />
                  {confirmColorName}
                </span>
                <h2 id="studio-video-confirm-title">Generate video for {confirmColorName}?</h2>
              </div>
            </div>
            <p>
              This creates a separate personalized video for your account using your current logo
              placement and every available product view for <strong>{confirmColorName}</strong>.
              You can generate one video per color; failed generations can be retried. Estimated AI
              video output cost is about US$0.12, plus image input, taxes, and provider fees.
            </p>
            <div className="studio-video-confirm-actions">
              <button
                type="button"
                className="studio-video-cancel-btn"
                onClick={closeVideoGenerationConfirm}
                disabled={startingVideoGeneration}
              >
                Cancel
              </button>
              <button
                type="button"
                className="studio-video-generate-btn"
                onClick={() => { void requestCustomerVideo(); }}
                disabled={startingVideoGeneration}
              >
                {startingVideoGeneration
                  ? <><Loader2 size={15} className="studio-video-spinner" /> Starting...</>
                  : <><Sparkles size={15} /> Generate {confirmColorName} video</>}
              </button>
            </div>
          </div>
        </div>
      )}
      {pdfPreviewUrl && (
        <div className="snav-pdf-overlay" onClick={() => setPdfPreviewUrl(null)}>
          <div className="snav-pdf-dialog" role="dialog" aria-modal="true" aria-label="PDF preview" onClick={event => event.stopPropagation()}>
            <div className="snav-pdf-head">
              <strong>{product.name} design PDF</strong>
              <a href={pdfPreviewUrl} download={`${safeName()}_design.pdf`}>Download again</a>
              <button type="button" onClick={() => setPdfPreviewUrl(null)}>Close</button>
            </div>
            <iframe src={pdfPreviewUrl} title="PDF preview" />
          </div>
        </div>
      )}
      {showCustomerAuth && product.embed_token && (
        <CustomerAuthModal
          productId={product.id}
          embedToken={product.embed_token}
          onAuthenticated={session => {
            setCustomerSession(session);
            setShowCustomerAuth(false);
            showToast(`Signed in as ${session.email}.`);
          }}
          onClose={() => {
            setShowCustomerAuth(false);
            setPendingCustomerAction(null);
          }}
        />
      )}
      {isEmbed && customerSession && (
        <DesignHistoryDrawer
          open={showHistoryDrawer}
          onClose={() => setShowHistoryDrawer(false)}
          productName={product.name}
          saveStatus={designSaveStatus}
          lastSavedAt={lastSavedAt}
          autosave={savedAutosave}
          snapshots={savedSnapshots}
          videos={customerVideoJobs}
          loading={designsLoading}
          restoringId={restoringDesignId}
          savingSnapshot={savingSnapshot}
          getColorHex={getColorHex}
          getColorThumbnail={getColorThumbnail}
          onSaveSnapshot={handleSaveSnapshot}
          onRestoreDesign={design => { void handleRestoreDesign(design); }}
          onDeleteDesign={designId => { void handleDeleteDesign(designId); }}
          onWatchVideo={job => {
            handleProductColorChange(job.color_name || 'Default');
            setSelectedCustomerVideoId(job.id);
            setViewMode('video');
            setShowHistoryDrawer(false);
          }}
          onRetryVideo={colorName => {
            setShowHistoryDrawer(false);
            setViewMode('video');
            beginCustomerVideoGeneration(colorName);
          }}
          onOpenVideoStudio={() => {
            setShowHistoryDrawer(false);
            setViewMode('video');
          }}
        />
      )}
    </div>
  );
}