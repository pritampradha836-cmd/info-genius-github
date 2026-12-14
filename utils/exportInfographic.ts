/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { jsPDF } from 'jspdf';
import { GeneratedImage } from '../types';

export type ExportFormat = 'png' | 'svg' | 'pdf';

export interface ImageDimensions {
  width: number;
  height: number;
  highResWidth: number;
  highResHeight: number;
}

const MAX_CANVAS_EDGE = 4096;

const loadImageElement = (src: string): Promise<HTMLImageElement> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load infographic image for export.'));
    img.src = src;
  });
};

const getHighResDimensions = (naturalWidth: number, naturalHeight: number) => {
  const longestEdge = Math.max(naturalWidth, naturalHeight);
  const desiredScale = 2;
  const maxAllowedScale = longestEdge > 0 ? MAX_CANVAS_EDGE / longestEdge : 1;
  const scale = Math.max(1, Math.min(desiredScale, maxAllowedScale));

  return {
    width: Math.round(naturalWidth * scale),
    height: Math.round(naturalHeight * scale),
  };
};

export const getInfographicDimensions = async (src: string): Promise<ImageDimensions> => {
  const img = await loadImageElement(src);
  const highRes = getHighResDimensions(img.naturalWidth, img.naturalHeight);
  return {
    width: img.naturalWidth,
    height: img.naturalHeight,
    highResWidth: highRes.width,
    highResHeight: highRes.height,
  };
};

const buildFilename = (image: GeneratedImage, extension: ExportFormat): string => {
  const slug = image.prompt
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);

  const baseName = slug ? `infographic-${slug}` : `infographic-${image.id}`;
  return `${baseName}.${extension}`;
};

const triggerBlobDownload = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const escapeXml = (value: string): string => {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
};

const renderHighResCanvas = async (src: string): Promise<{ canvas: HTMLCanvasElement; width: number; height: number }> => {
  const img = await loadImageElement(src);
  const { width, height } = getHighResDimensions(img.naturalWidth, img.naturalHeight);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to initialize canvas context for high-resolution export.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);

  return { canvas, width, height };
};

const canvasToPngBlob = (canvas: HTMLCanvasElement): Promise<Blob> => {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Failed to encode high-resolution PNG.'));
        return;
      }
      resolve(blob);
    }, 'image/png');
  });
};

export const exportInfographic = async (image: GeneratedImage, format: ExportFormat): Promise<void> => {
  const filename = buildFilename(image, format);

  if (format === 'png') {
    const { canvas } = await renderHighResCanvas(image.data);
    const blob = await canvasToPngBlob(canvas);
    triggerBlobDownload(blob, filename);
    return;
  }

  if (format === 'svg') {
    const base64SvgMatch = image.data.match(/^data:image\/svg\+xml;base64,(.+)$/i);
    if (base64SvgMatch) {
      const binary = atob(base64SvgMatch[1]);
      const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
      const rawSvg = new TextDecoder('utf-8').decode(bytes);
      const blob = new Blob([rawSvg], { type: 'image/svg+xml;charset=utf-8' });
      triggerBlobDownload(blob, filename);
      return;
    }

    const { canvas, width, height } = await renderHighResCanvas(image.data);
    const pngDataUrl = canvas.toDataURL('image/png');
    const title = escapeXml(image.prompt || 'Generated Infographic');
    const metaParts = [image.level, image.style, image.language].filter(Boolean);
    const desc = escapeXml(
      metaParts.length > 0
        ? `InfoGenius visual (${metaParts.join(' • ')})`
        : 'InfoGenius generated infographic'
    );

    const svgMarkup = [
      `<?xml version="1.0" encoding="UTF-8"?>`,
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`,
      `  <title>${title}</title>`,
      `  <desc>${desc}</desc>`,
      `  <image x="0" y="0" width="${width}" height="${height}" preserveAspectRatio="xMidYMid meet" href="${pngDataUrl}" xlink:href="${pngDataUrl}" />`,
      `</svg>`,
    ].join('\n');

    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    triggerBlobDownload(blob, filename);
    return;
  }

  if (format === 'pdf') {
    const { canvas, width, height } = await renderHighResCanvas(image.data);
    const pngDataUrl = canvas.toDataURL('image/png');

    const isLandscape = width >= height;
    const baseLongEdgeMm = 297; // A4 long edge in mm
    const pageWidth = isLandscape ? baseLongEdgeMm : (width / height) * baseLongEdgeMm;
    const pageHeight = isLandscape ? (height / width) * baseLongEdgeMm : baseLongEdgeMm;

    const pdf = new jsPDF({
      orientation: isLandscape ? 'landscape' : 'portrait',
      unit: 'mm',
      format: [pageWidth, pageHeight],
      compress: true,
    });

    pdf.setProperties({
      title: image.prompt || 'InfoGenius Infographic',
      subject: [image.level, image.style, image.language].filter(Boolean).join(' • ') || 'Infographic',
      creator: 'InfoGenius',
    });

    pdf.addImage(pngDataUrl, 'PNG', 0, 0, pageWidth, pageHeight, undefined, 'FAST');
    pdf.save(filename);
  }
};
