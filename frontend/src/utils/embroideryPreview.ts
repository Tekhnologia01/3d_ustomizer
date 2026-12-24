type ThreadPaths = {
  color: string;
  stitches: Path2D;
};

export interface EmbroiderySimulation {
  texture: HTMLCanvasElement;
  heightMap: HTMLCanvasElement;
  normalMap?: HTMLCanvasElement;
}

export type DecorationEffect = 'standard' | 'embroidery' | 'laser' | 'deboss' | 'emboss' | 'etched' | 'foil';

export interface DecorationSimulation extends EmbroiderySimulation {
  effect: DecorationEffect;
  bumpScale: number;
  roughness: number;
  metalness: number;
}

function createNormalMap(heightMap: HTMLCanvasElement, reliefSign = 1): HTMLCanvasElement {
  const normalMap = document.createElement('canvas');
  normalMap.width = heightMap.width;
  normalMap.height = heightMap.height;
  const heightContext = heightMap.getContext('2d');
  const normalContext = normalMap.getContext('2d');
  if (!heightContext || !normalContext) return normalMap;

  const width = heightMap.width;
  const height = heightMap.height;
  const heights = heightContext.getImageData(0, 0, width, height);
  const normals = normalContext.createImageData(width, height);
  const getHeight = (x: number, y: number) => {
    const cx = Math.max(0, Math.min(width - 1, x));
    const cy = Math.max(0, Math.min(height - 1, y));
    return heights.data[(cy * width + cx) * 4];
  };

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const left = getHeight(x - 1, y);
      const right = getHeight(x + 1, y);
      const top = getHeight(x, y - 1);
      const bottom = getHeight(x, y + 1);
      const nx = (left - right) * reliefSign;
      const ny = (top - bottom) * reliefSign;
      const nz = 255;
      const length = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      const index = (y * width + x) * 4;
      normals.data[index] = Math.round(((nx / length) * 0.5 + 0.5) * 255);
      normals.data[index + 1] = Math.round(((ny / length) * 0.5 + 0.5) * 255);
      normals.data[index + 2] = Math.round(((nz / length) * 0.5 + 0.5) * 255);
      normals.data[index + 3] = 255;
    }
  }
  normalContext.putImageData(normals, 0, 0);
  return normalMap;
}

export function getDecorationEffect(method: string): DecorationEffect {
  const normalized = method.toLowerCase();
  if (normalized.includes('embroidery')) return 'embroidery';
  if (normalized.includes('laser') || normalized.includes('etch')) return normalized.includes('etch') ? 'etched' : 'laser';
  if (normalized.includes('deboss')) return 'deboss';
  if (normalized.includes('emboss')) return 'emboss';
  if (normalized.includes('foil')) return 'foil';
  return 'standard';
}

function quantizeThreadColor(red: number, green: number, blue: number): string {
  const quantize = (channel: number) => Math.min(255, Math.round(channel / 8) * 8);
  return `rgb(${quantize(red)}, ${quantize(green)}, ${quantize(blue)})`;
}

function threadHighlight(color: string): string {
  const values = color.match(/\d+/g)?.map(Number) ?? [128, 128, 128];
  const lighten = (channel: number) => Math.round(channel + (255 - channel) * 0.35);
  return `rgb(${lighten(values[0])}, ${lighten(values[1])}, ${lighten(values[2])})`;
}

export function createEmbroiderySimulation(source: HTMLCanvasElement): EmbroiderySimulation {
  const texture = document.createElement('canvas');
  texture.width = source.width;
  texture.height = source.height;
  const heightMap = document.createElement('canvas');
  heightMap.width = source.width;
  heightMap.height = source.height;
  const heightContext = heightMap.getContext('2d');
  if (heightContext) {
    heightContext.fillStyle = 'rgb(128, 128, 128)';
    heightContext.fillRect(0, 0, heightMap.width, heightMap.height);
  }

  if (!source.width || !source.height) return { texture, heightMap };

  const maxRenderSide = 768;
  const scale = Math.min(1, maxRenderSide / Math.max(source.width, source.height));
  const width = Math.max(1, Math.round(source.width * scale));
  const height = Math.max(1, Math.round(source.height * scale));
  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = width;
  sampleCanvas.height = height;
  const sampleContext = sampleCanvas.getContext('2d');
  const textureContext = texture.getContext('2d');
  if (!sampleContext || !textureContext || !heightContext) return { texture: source, heightMap };

  sampleContext.drawImage(source, 0, 0, width, height);
  const pixels = sampleContext.getImageData(0, 0, width, height).data;
  const threadGroups = new Map<string, ThreadPaths>();
  const stitchSpacing = 4;
  const stitchLength = 4.8;
  const halfLength = stitchLength / 2;
  let stitchIndex = 0;

  for (let row = 0, y = 2; y < height; row += 1, y += stitchSpacing) {
    const angle = -Math.PI / 5 + Math.sin(row * 0.73) * 0.045;
    const dx = Math.cos(angle) * halfLength;
    const dy = Math.sin(angle) * halfLength;
    const rowOffset = row % 2 ? stitchSpacing / 2 : 0;

    for (let x = rowOffset + 2; x < width; x += stitchSpacing) {
      const pixelIndex = (y * width + x) * 4;
      if (pixels[pixelIndex + 3] < 48) continue;

      const color = quantizeThreadColor(
        pixels[pixelIndex],
        pixels[pixelIndex + 1],
        pixels[pixelIndex + 2],
      );
      let group = threadGroups.get(color);
      if (!group) {
        group = { color, stitches: new Path2D() };
        threadGroups.set(color, group);
      }

      group.stitches.moveTo(x - dx, y - dy);
      group.stitches.lineTo(x + dx, y + dy);
      stitchIndex += 1;
    }
  }

  if (!stitchIndex) return { texture, heightMap };

  const threadCanvas = document.createElement('canvas');
  threadCanvas.width = width;
  threadCanvas.height = height;
  const threadContext = threadCanvas.getContext('2d');
  const heightThreadCanvas = document.createElement('canvas');
  heightThreadCanvas.width = width;
  heightThreadCanvas.height = height;
  const heightThreadContext = heightThreadCanvas.getContext('2d');
  if (!threadContext || !heightThreadContext) return { texture: source, heightMap };

  threadContext.lineCap = 'round';
  threadContext.lineJoin = 'round';
  heightThreadContext.lineCap = 'round';
  heightThreadContext.lineJoin = 'round';
  threadGroups.forEach(({ color, stitches }) => {
    threadContext.strokeStyle = 'rgba(0, 0, 0, 0.34)';
    threadContext.lineWidth = 3.2;
    threadContext.save();
    threadContext.translate(0.65, 0.8);
    threadContext.stroke(stitches);
    threadContext.restore();

    threadContext.strokeStyle = color;
    threadContext.lineWidth = 2.4;
    threadContext.stroke(stitches);

    threadContext.strokeStyle = threadHighlight(color);
    threadContext.lineWidth = 0.75;
    threadContext.save();
    threadContext.translate(-0.45, -0.5);
    threadContext.stroke(stitches);
    threadContext.restore();

    heightThreadContext.strokeStyle = 'rgb(65, 65, 65)';
    heightThreadContext.lineWidth = 3.2;
    heightThreadContext.save();
    heightThreadContext.translate(0.65, 0.8);
    heightThreadContext.stroke(stitches);
    heightThreadContext.restore();

    heightThreadContext.strokeStyle = 'rgb(190, 190, 190)';
    heightThreadContext.lineWidth = 2.4;
    heightThreadContext.stroke(stitches);

    heightThreadContext.strokeStyle = 'rgb(255, 255, 255)';
    heightThreadContext.lineWidth = 0.75;
    heightThreadContext.save();
    heightThreadContext.translate(-0.45, -0.5);
    heightThreadContext.stroke(stitches);
    heightThreadContext.restore();
  });

  threadContext.globalCompositeOperation = 'destination-in';
  threadContext.drawImage(sampleCanvas, 0, 0);
  heightThreadContext.globalCompositeOperation = 'destination-in';
  heightThreadContext.drawImage(sampleCanvas, 0, 0);

  textureContext.drawImage(threadCanvas, 0, 0, texture.width, texture.height);
  heightContext.drawImage(heightThreadCanvas, 0, 0, heightMap.width, heightMap.height);
  return { texture, heightMap };
}

export function createDecorationSimulation(source: HTMLCanvasElement, method: string): DecorationSimulation {
  const effect = getDecorationEffect(method);
  if (effect === 'embroidery') {
    const simulation = createEmbroiderySimulation(source);
    return { ...simulation, effect, bumpScale: 0.006, roughness: 0.92, metalness: 0 };
  }

  const texture = document.createElement('canvas');
  texture.width = source.width;
  texture.height = source.height;
  const textureContext = texture.getContext('2d');
  const heightMap = document.createElement('canvas');
  heightMap.width = source.width;
  heightMap.height = source.height;
  const heightContext = heightMap.getContext('2d');
  if (!textureContext || !heightContext) {
    return { texture: source, heightMap, effect, bumpScale: 0, roughness: 0.75, metalness: 0 };
  }

  textureContext.drawImage(source, 0, 0);
  heightContext.fillStyle = 'rgb(128, 128, 128)';
  heightContext.fillRect(0, 0, heightMap.width, heightMap.height);

  if (effect === 'standard') {
    return { texture, heightMap, effect, bumpScale: 0, roughness: 0.75, metalness: 0 };
  }

  const pixels = textureContext.getImageData(0, 0, texture.width, texture.height);
  const heightPixels = heightContext.getImageData(0, 0, heightMap.width, heightMap.height);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const alpha = pixels.data[i + 3];
    if (alpha < 8) continue;
    const red = pixels.data[i];
    const green = pixels.data[i + 1];
    const blue = pixels.data[i + 2];
    const luminance = red * 0.299 + green * 0.587 + blue * 0.114;

    if (effect === 'laser' || effect === 'etched') {
      const shade = Math.max(18, Math.round(luminance * 0.28));
      const warmth = effect === 'etched' ? 16 : 4;
      pixels.data[i] = shade + warmth;
      pixels.data[i + 1] = Math.max(12, shade);
      pixels.data[i + 2] = Math.max(12, shade - 2);
      const carved = Math.max(20, 128 - Math.round(luminance * 0.18));
      heightPixels.data[i] = carved;
      heightPixels.data[i + 1] = carved;
      heightPixels.data[i + 2] = carved;
    } else if (effect === 'deboss') {
      const shade = Math.max(38, Math.round(luminance * 0.68));
      pixels.data[i] = shade;
      pixels.data[i + 1] = shade;
      pixels.data[i + 2] = shade;
      const carved = Math.max(18, Math.round(128 - luminance * 0.35));
      heightPixels.data[i] = carved;
      heightPixels.data[i + 1] = carved;
      heightPixels.data[i + 2] = carved;
    } else if (effect === 'emboss') {
      const raised = Math.min(238, Math.round(128 + luminance * 0.55));
      heightPixels.data[i] = raised;
      heightPixels.data[i + 1] = raised;
      heightPixels.data[i + 2] = raised;
    } else if (effect === 'foil') {
      const foil = Math.max(145, Math.round(luminance * 0.75 + 82));
      pixels.data[i] = Math.min(255, foil + 28);
      pixels.data[i + 1] = Math.min(255, foil + 14);
      pixels.data[i + 2] = Math.max(40, foil - 20);
    }
  }

  textureContext.putImageData(pixels, 0, 0);

  if (effect === 'emboss' || effect === 'deboss') {
    const width = texture.width;
    const height = texture.height;
    const sourcePixels = textureContext.getImageData(0, 0, width, height);
    const beveled = new Uint8ClampedArray(sourcePixels.data);
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const index = (y * width + x) * 4;
        if (sourcePixels.data[index + 3] < 8) continue;
        const left = sourcePixels.data[(y * width + x - 1) * 4 + 3];
        const right = sourcePixels.data[(y * width + x + 1) * 4 + 3];
        const top = sourcePixels.data[((y - 1) * width + x) * 4 + 3];
        const bottom = sourcePixels.data[((y + 1) * width + x) * 4 + 3];
        const edge = Math.max(0, (left - right) + (top - bottom));
        if (edge > 12) {
          const amount = effect === 'emboss' ? 34 : -28;
          beveled[index] = Math.max(0, Math.min(255, beveled[index] + amount));
          beveled[index + 1] = Math.max(0, Math.min(255, beveled[index + 1] + amount));
          beveled[index + 2] = Math.max(0, Math.min(255, beveled[index + 2] + amount));
        } else if (edge < -12) {
          const amount = effect === 'emboss' ? -28 : 24;
          beveled[index] = Math.max(0, Math.min(255, beveled[index] + amount));
          beveled[index + 1] = Math.max(0, Math.min(255, beveled[index + 1] + amount));
          beveled[index + 2] = Math.max(0, Math.min(255, beveled[index + 2] + amount));
        }
      }
    }
    sourcePixels.data.set(beveled);
    textureContext.putImageData(sourcePixels, 0, 0);
  }

  heightContext.putImageData(heightPixels, 0, 0);
  const normalMap = createNormalMap(heightMap, effect === 'deboss' ? -1 : 1);

  if (effect === 'deboss') return { texture, heightMap, normalMap, effect, bumpScale: -0.018, roughness: 0.82, metalness: 0 };
  if (effect === 'emboss') return { texture, heightMap, normalMap, effect, bumpScale: 0.018, roughness: 0.82, metalness: 0 };
  if (effect === 'foil') return { texture, heightMap, normalMap, effect, bumpScale: 0.004, roughness: 0.24, metalness: 0.82 };
  if (effect === 'laser' || effect === 'etched') return { texture, heightMap, normalMap, effect, bumpScale: -0.010, roughness: 0.68, metalness: 0 };
  return { texture, heightMap, normalMap, effect, bumpScale: 0, roughness: 0.75, metalness: 0 };
}
