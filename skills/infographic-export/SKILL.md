---
name: infographic-export
description: Export generated infographics client-side as 2x high-resolution lossless PNG, native editable vector SVG, or full-bleed print-ready PDF with live pixel dimension previews, slugified filenames, and accessible dropdown UI. Use when adding export formats, modifying canvas upscaling, adjusting PDF page sizing, or updating DownloadMenu in InfoGenius Vision.
license: Apache-2.0
compatibility: Requires browser HTMLCanvasElement, Blob/URL APIs, React 19+, lucide-react, and jspdf.
metadata:
  author: infogenius-team
  version: "1.0.0"
  package: infogenius-vision
  category: asset-export
---

# Infographic Export Skill

Follow the shared standards in `../../shared/infogenius-standards.md`.

## When to Use This Skill

Activate this skill when:
- Modifying export pipelines in `utils/exportInfographic.ts`.
- Updating the dropdown UI, loading/success feedback, or keyboard/click-outside dismissal in `components/DownloadMenu.tsx`.
- Adding new export formats or changing resolution/PDF page geometry rules.

## Procedure

1. **Compute Safe High-Resolution Dimensions (`getHighResDimensions`):**
   - Load `image.data` into an `HTMLImageElement` (`crossOrigin = "anonymous"`) and read `naturalWidth` and `naturalHeight`.
   - Upscale by `2×`, clamped so the longest edge never exceeds `MAX_CANVAS_EDGE = 4096` to avoid browser canvas memory errors.
   - Render with `ctx.imageSmoothingEnabled = true` and `ctx.imageSmoothingQuality = "high"`.

2. **Implement Format-Specific Exporters (`exportInfographic`):**
   - **High-Res PNG (`png`):** Convert the upscaled offscreen canvas via `canvas.toBlob(..., "image/png")` and trigger a temporary object-URL download (`URL.revokeObjectURL` after `1000ms`).
   - **Scalable Vector SVG (`svg`):**
     - If `image.data` matches `data:image/svg+xml;base64,...`, decode the UTF-8 SVG directly (`atob` -> `Uint8Array` -> `TextDecoder`) so users receive the pure, editable vector file.
     - Otherwise, generate a standards-compliant SVG 1.1/2 wrapper (`href` + `xlink:href`) embedding the high-res PNG with escaped `<title>` and `<desc>` metadata.
   - **Print-Ready PDF (`pdf`):**
     - Initialize `jsPDF` with `unit: "mm"`, automatic `landscape`/`portrait` orientation, `compress: true`, and full-bleed dimensions anchored to `297mm` on the long edge matching the exact image aspect ratio.
     - Set PDF metadata (`title`, `subject`, `creator: "InfoGenius"`), call `pdf.addImage(pngDataUrl, "PNG", 0, 0, pageWidth, pageHeight, undefined, "FAST")`, and save via `pdf.save(filename)`.

3. **Sanitize Export Filenames (`buildFilename`):**
   - Slugify `image.prompt` to lowercase alphanumeric hyphens (`max 48 chars`), prefixing `infographic-`, and fall back to `infographic-${image.id}.${ext}`.

4. **Preserve Accessible Menu UX (`components/DownloadMenu.tsx`):**
   - Support both `"overlay"` (infographic card top-right) and `"toolbar"` (fullscreen viewer) variants.
   - Notify parent via `onOpenChange` so hover overlays remain visible while the menu is open.
   - Close on outside `mousedown` and `Escape`, display live export pixel dimensions, show per-format loading spinner + `"Saved"` confirmation badge, and render inline error feedback if export fails.
