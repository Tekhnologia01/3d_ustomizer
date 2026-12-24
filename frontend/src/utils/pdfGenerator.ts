import { jsPDF } from 'jspdf';
import type { Product, DesignZone, ImprintMethod } from '../types';

export interface PDFData {
  product: Product;
  customerId?: number | null;
  customerName?: string | null;
  customerEmail?: string | null;
  colorName: string;
  colorHex: string;
  imprintMethod: string;
  imprintColor: string;
  pmsNumber: string;
  imprintLocationCount: number;
  imprintLocations: Record<string, string>;
  // quantity: number;
  zones: DesignZone[];
  twoDSnapshotDataUrl?: string | null;
  threeDSnapshotDataUrl: string | null;
  sideThumbnails: Record<string, string>;
  generatedDate?: string;
}

function hexToRgb(hex: string): [number, number, number] {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result
    ? [parseInt(result[1], 16), parseInt(result[2], 16), parseInt(result[3], 16)]
    : [180, 180, 195];
}

const getImageDimensions = (url: string): Promise<{ w: number; h: number }> => {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve({ w: img.width || 1, h: img.height || 1 });
    img.onerror = () => resolve({ w: 1, h: 1 });
    img.src = url;
  });
};

/**
 * Downsample a dataUrl to maxPx on its longest side and return a JPEG dataUrl
 * at the given quality (0–1). Higher resolution keeps larger proof images crisp.
 */
const compressImage = (
  dataUrl: string,
  maxPx = 1000,
  quality = 0.82
): Promise<string> => {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const ratio = img.width / img.height;
      let w = img.width;
      let h = img.height;
      if (w > maxPx || h > maxPx) {
        if (ratio >= 1) { w = maxPx; h = Math.round(maxPx / ratio); }
        else            { h = maxPx; w = Math.round(maxPx * ratio); }
      }
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      resolve(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
};

function findZoneForView(zones: DesignZone[], viewName: string): DesignZone | undefined {
  const twoDZones = zones.filter(z => z.source !== '3d');
  const pool = twoDZones.length > 0 ? twoDZones : zones;
  const normalized = viewName.trim().toLowerCase();
  return (
    pool.find(z => (z.name || '').trim().toLowerCase() === normalized)
    || pool.find(z => (z.side || '').trim().toLowerCase() === normalized)
  );
}

function drawSectionTitle(doc: jsPDF, title: string, y: number, margin: number) {
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(248, 249, 250);
  doc.rect(margin - 4, y - 6, pageWidth - (margin - 4) * 2, 10, 'F');

  doc.setDrawColor(220, 220, 230);
  doc.setLineWidth(0.3);
  doc.line(margin - 4, y + 4, pageWidth - margin + 4, y + 4);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(60, 60, 90);
  doc.text(title.toUpperCase(), margin - 2, y + 1);
  return y + 10;
}

function drawKeyValue(doc: jsPDF, key: string, value: string, x: number, y: number, valueX: number, maxValueWidth?: number) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(90, 90, 110);
  doc.text(key, x, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(33, 33, 55);
  const text = value || '—';
  if (maxValueWidth) {
    const lines = doc.splitTextToSize(text, maxValueWidth);
    doc.text(lines, valueX, y);
    return y + Math.max(7, lines.length * 4.5 + 2.5);
  }
  doc.text(text, valueX, y);
  return y + 7;
}

// ─── Main generator ────────────────────────────────────────────────────────────
export async function generateProductSpecSheet(data: PDFData, returnAsDataUrl = false) {
  const {
    product,
    customerName,
    customerEmail,
    colorName,
    colorHex,
    imprintMethod,
    imprintColor,
    pmsNumber,
    imprintLocationCount,
    zones,
    sideThumbnails,
  } = data;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  const footerHeight = 16;

  // ── 1. HEADER BAR ─────────────────────────────────────────────────────────
  doc.setFillColor(22, 27, 44);
  doc.rect(0, 0, pageWidth, 26, 'F');

  // Accent stripe
  doc.setFillColor(99, 102, 241);
  doc.rect(0, 23, pageWidth, 3, 'F');

  // Title only: "Virtual Proof"
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('Virtual Proof', margin, 15.5);

  // Date (top-right)
  const dateStr = data.generatedDate || new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(180, 185, 210);
  doc.text(`Generated: ${dateStr}`, pageWidth - margin, 15, { align: 'right' });

  let currentY = 36;

  // ── 2. PRODUCT OVERVIEW ───────────────────────────────────────────────────
  currentY = drawSectionTitle(doc, 'Product Overview', currentY, margin);
  currentY += 3;

  const leftCol = margin;
  const midCol = margin + 36;
  const rightCol = margin + contentWidth / 2 + 4;
  const rightMid = rightCol + 36;
  const leftValWidth = rightCol - midCol - 6;
  const rightValWidth = pageWidth - margin - rightMid;

  let leftY = currentY;
  let rightY = currentY;

  const twoDZones = zones.filter(z => z.source !== '3d');
  const specZones = twoDZones.length > 0 ? twoDZones : zones;
  const primaryZone = specZones[0];
  const maxZoneWidth = specZones.length > 0
    ? Math.max(...specZones.map(z => Number(z.actual_width) || 0))
    : 0;
  const maxZoneHeight = specZones.length > 0
    ? Math.max(...specZones.map(z => Number(z.actual_height) || 0))
    : 0;

  // Left column: product details & dimensions
  leftY = drawKeyValue(doc, 'Product Name:', product.name || '—', leftCol, leftY, midCol, leftValWidth);
  leftY = drawKeyValue(doc, 'Product ID:', `#${product.id}`, leftCol, leftY, midCol, leftValWidth);
  if (product.external_product_id && product.external_product_id.trim()) {
    leftY = drawKeyValue(doc, 'Product Code:', product.external_product_id.trim(), leftCol, leftY, midCol, leftValWidth);
  }
  if (colorName && colorName.trim()) {
    const colorRowY = leftY;
    leftY = drawKeyValue(doc, 'Product Color:', colorName.trim(), leftCol, leftY, midCol + 6, leftValWidth - 6);
    const [r, g, b] = hexToRgb(colorHex || '#cccccc');
    doc.setFillColor(r, g, b);
    doc.setDrawColor(170, 175, 190);
    doc.setLineWidth(0.3);
    doc.roundedRect(midCol, colorRowY - 3.3, 4.2, 4.2, 0.8, 0.8, 'FD');
  }
  if (product.material && product.material.trim()) {
    leftY = drawKeyValue(doc, 'Material:', product.material.trim(), leftCol, leftY, midCol, leftValWidth);
  }
  if (primaryZone && (maxZoneWidth > 0 || maxZoneHeight > 0)) {
    const wVal = maxZoneWidth > 0 ? `${maxZoneWidth.toFixed(2)}"` : '—';
    const hVal = maxZoneHeight > 0 ? `${maxZoneHeight.toFixed(2)}"` : '—';
    leftY = drawKeyValue(doc, 'Imprint Width:', wVal, leftCol, leftY, midCol, leftValWidth);
    leftY = drawKeyValue(doc, 'Imprint Height:', hVal, leftCol, leftY, midCol, leftValWidth);
  }

  // Right column: imprint specifications (Imprint Color & PMS only if selected)
  const cleanImprintColor = (imprintColor || '').trim();
  const cleanPms = (pmsNumber || '').trim();

  rightY = drawKeyValue(doc, 'Imprint Method:', imprintMethod || '—', rightCol, rightY, rightMid, rightValWidth);
  if (cleanImprintColor) {
    rightY = drawKeyValue(doc, 'Imprint Color:', cleanImprintColor, rightCol, rightY, rightMid, rightValWidth);
  }
  if (cleanPms) {
    rightY = drawKeyValue(doc, 'PMS / Pantone:', cleanPms, rightCol, rightY, rightMid, rightValWidth);
  }
  rightY = drawKeyValue(doc, 'Imprint Locations:', `${imprintLocationCount}`, rightCol, rightY, rightMid, rightValWidth);

  if (product.imprint_methods && product.imprint_methods.length > 0) {
    rightY += 1;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(90, 90, 110);
    doc.text('Available Methods:', rightCol, rightY);
    rightY += 5;

    let chipX = rightCol;
    const chipMaxX = pageWidth - margin;
    product.imprint_methods.forEach((m: ImprintMethod) => {
      const isCurrent = m.name === imprintMethod;
      doc.setFont('helvetica', isCurrent ? 'bold' : 'normal');
      doc.setFontSize(7.5);
      const chipW = Math.min(chipMaxX - rightCol, doc.getTextWidth(m.name) + 6);
      if (chipX + chipW > chipMaxX && chipX > rightCol) {
        chipX = rightCol;
        rightY += 6.8;
      }
      doc.setFillColor(isCurrent ? 99 : 242, isCurrent ? 102 : 243, isCurrent ? 241 : 248);
      doc.setDrawColor(isCurrent ? 99 : 210, isCurrent ? 102 : 214, isCurrent ? 241 : 226);
      doc.roundedRect(chipX, rightY - 3.8, chipW, 5.2, 1.3, 1.3, 'FD');
      doc.setTextColor(isCurrent ? 255 : 60, isCurrent ? 255 : 65, isCurrent ? 255 : 85);
      doc.text(m.name, chipX + 3, rightY - 0.3);
      chipX += chipW + 2.5;
    });
    rightY += 6;
  }

  currentY = Math.max(leftY, rightY) + 5;

  // Divider
  doc.setDrawColor(220, 220, 235);
  doc.setLineWidth(0.3);
  doc.line(margin, currentY, pageWidth - margin, currentY);
  currentY += 8;

  // ── 3. ARTWORK VIEWS (large crisp images, plain label with no bg color) ───
  const allViewNames = Object.keys(sideThumbnails).filter(k => sideThumbnails[k]?.startsWith('data:image/'));

  const validViews: { name: string; url: string; dims: { w: number; h: number } }[] = [];
  await Promise.all(
    allViewNames.map(async name => {
      const raw = sideThumbnails[name];
      const compressed = await compressImage(raw, 1000, 0.82);
      const dims = await getImageDimensions(compressed);
      validViews.push({ name, url: compressed, dims });
    })
  );
  validViews.sort((a, b) => allViewNames.indexOf(a.name) - allViewNames.indexOf(b.name));

  if (validViews.length > 0) {
    if (currentY > pageHeight - footerHeight - 80) {
      doc.addPage();
      currentY = 20;
    }

    currentY = drawSectionTitle(doc, 'Artwork Views', currentY, margin);
    currentY += 5;

    const availableHeight = pageHeight - footerHeight - currentY - 14;
    const isSingleView = validViews.length === 1;
    const maxPerRow = isSingleView ? 1 : 2;
    const gap = 10;
    const cardW = isSingleView
      ? Math.min(contentWidth - 16, availableHeight > 0 ? Math.min(138, availableHeight) : 138)
      : (contentWidth - gap) / 2;
    const cardH = isSingleView
      ? Math.min(138, Math.max(95, availableHeight - 10))
      : Math.min(cardW, 96);

    let tx = isSingleView ? margin + (contentWidth - cardW) / 2 : margin;

    validViews.forEach(({ name: viewName, url: thumbUrl, dims }, idx) => {
      if (idx > 0 && idx % maxPerRow === 0) {
        tx = margin;
        currentY += cardH + 20;
        if (currentY + cardH + 14 > pageHeight - footerHeight) {
          doc.addPage();
          currentY = 20;
        }
      }

      // Clean image card frame
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(215, 219, 232);
      doc.setLineWidth(0.35);
      doc.roundedRect(tx, currentY, cardW, cardH, 2.5, 2.5, 'FD');

      // Fit image inside card while preserving aspect ratio
      const pad = 4;
      const innerW = cardW - pad * 2;
      const innerH = cardH - pad * 2;
      const imgRatio = dims.w / dims.h;
      let drawW = innerW;
      let drawH = innerW / imgRatio;
      if (drawH > innerH) {
        drawH = innerH;
        drawW = innerH * imgRatio;
      }
      const imgX = tx + (cardW - drawW) / 2;
      const imgY = currentY + (cardH - drawH) / 2;

      try {
        doc.addImage(thumbUrl, 'JPEG', imgX, imgY, drawW, drawH);
      } catch {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(8);
        doc.setTextColor(160, 160, 175);
        doc.text('Image N/A', tx + cardW / 2, currentY + cardH / 2, { align: 'center' });
      }

      // View name label below image — NO background color
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(33, 38, 56);
      doc.text(viewName, tx + cardW / 2, currentY + cardH + 6.5, { align: 'center' });

      // Matching zone dimensions (width × height) right beneath the name
      const matchedZone = findZoneForView(specZones, viewName);
      const zoneW = Number(matchedZone?.actual_width) || 0;
      const zoneH = Number(matchedZone?.actual_height) || 0;
      if (zoneW > 0 || zoneH > 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(100, 110, 130);
        doc.text(
          `Width: ${zoneW > 0 ? `${zoneW.toFixed(2)}"` : '—'}  ×  Height: ${zoneH > 0 ? `${zoneH.toFixed(2)}"` : '—'}`,
          tx + cardW / 2,
          currentY + cardH + 11.5,
          { align: 'center' }
        );
      }

      tx += cardW + gap;
    });

    currentY += cardH + 20;
  }

  // ── 4. FOOTER (every page) ────────────────────────────────────────────────
  const totalPages = (doc as any).internal.getNumberOfPages();
  for (let pg = 1; pg <= totalPages; pg++) {
    doc.setPage(pg);
    const pgh = doc.internal.pageSize.getHeight();
    doc.setFillColor(22, 27, 44);
    doc.rect(0, pgh - footerHeight, pageWidth, footerHeight, 'F');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(195, 200, 220);
    doc.text(
      'This is a digital proof for approval purposes only. Final printed products may have slight color or placement variations.',
      margin,
      pgh - 9.8,
      { maxWidth: contentWidth - 26 }
    );
    doc.text(
      'Please verify all spelling, imprint methods, quantities, and physical dimensions before final sign-off.',
      margin,
      pgh - 5.0,
      { maxWidth: contentWidth - 26 }
    );

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(165, 170, 198);
    doc.text(`Page ${pg} of ${totalPages}`, pageWidth - margin, pgh - 7.4, { align: 'right' });
  }

  // ── Download or Return DataUrl ──────────────────────────────────────────────
  const safeName = (product.name || 'product').replace(/[^a-z0-9]/gi, '_').toLowerCase();
  const safeCustomer = (customerName || customerEmail || 'guest').replace(/[^a-z0-9]/gi, '_').toLowerCase();

  if (returnAsDataUrl) {
    return doc.output('datauristring');
  } else {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    doc.save(`${safeCustomer}_${safeName}_virtual_proof_${timestamp}.pdf`);
  }
}
