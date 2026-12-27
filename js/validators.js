export const MAX_HTML_BYTES = 500 * 1024;
export const MAX_ICON_BYTES = 100 * 1024;
export const ALLOWED_ICON_TYPES = ["image/png", "image/jpeg", "image/webp"];

export async function prepareIconBlob(file) {
  if (!file) {
    return { ok: false, error: "Game icon is required." };
  }
  if (!ALLOWED_ICON_TYPES.includes(file.type)) {
    return { ok: false, error: "Icon must be PNG, JPEG, or WebP." };
  }

  let bitmapUrl = "";
  try {
    bitmapUrl = URL.createObjectURL(file);
    const img = new Image();
    img.src = bitmapUrl;
    await img.decode();

        const canvas = document.createElement("canvas");
    canvas.width = 480;
    canvas.height = 300;
    const ctx = canvas.getContext("2d");

    const targetRatio = canvas.width / canvas.height;
    const srcRatio = img.width / img.height;
    let sx = 0, sy = 0, sw = img.width, sh = img.height;
    if (srcRatio > targetRatio) {
      sw = img.height * targetRatio;
      sx = (img.width - sw) / 2;
    } else {
      sh = img.width / targetRatio;
      sy = (img.height - sh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
    if (!blob) {
      return { ok: false, error: "Could not process the selected icon image." };
    }
    if (blob.size > MAX_ICON_BYTES) {
      return { ok: false, error: "Processed icon exceeds the 100 KB limit." };
    }
    return { ok: true, blob };
  } catch (_) {
    return { ok: false, error: "Icon file is corrupted or unreadable." };
  } finally {
    if (bitmapUrl) URL.revokeObjectURL(bitmapUrl);
  }
}

export async function renderCroppedIconBlob(sourceImg, { zoom = 1, offsetX = 0, offsetY = 0 }) {
  const outW = 480;
  const outH = 300;
  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");

  const imgW = sourceImg.naturalWidth || sourceImg.width;
  const imgH = sourceImg.naturalHeight || sourceImg.height;
  const baseScale = Math.max(outW / imgW, outH / imgH);
  const drawW = imgW * baseScale * zoom;
  const drawH = imgH * baseScale * zoom;

  const dx = (outW - drawW) / 2 + offsetX * outW;
  const dy = (outH - drawH) / 2 + offsetY * outH;

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, outW, outH);
  ctx.drawImage(sourceImg, dx, dy, drawW, drawH);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.84));
  if (!blob) return { ok: false, error: "Could not render cropped icon." };
  if (blob.size > MAX_ICON_BYTES) return { ok: false, error: "Cropped icon exceeds 100 KB. Zoom out or lower quality." };
  return { ok: true, blob };
}


export function validateGamePayload({ title, tag, html, hasIcon, isEditing }) {
  const errors = [];

  const cleanTitle = (title || "").trim();
  const cleanTag = (tag || "").trim();
  if (cleanTitle.length < 1 || cleanTitle.length > 80) {
    errors.push("Title must be between 1 and 80 characters.");
  }
  if (cleanTag.length < 1 || cleanTag.length > 80) {
    errors.push("Tag / controls must be between 1 and 80 characters.");
  }

  if (!isEditing && !hasIcon) {
    errors.push("A game icon is required before publishing.");
  }

  const rawHtml = typeof html === "string" ? html : "";
  const trimmed = rawHtml.trim();
  const byteSize = new Blob([rawHtml]).size;

  if (!trimmed) {
    errors.push("HTML code cannot be empty.");
  } else if (byteSize > MAX_HTML_BYTES) {
    errors.push("HTML code exceeds the 500 KB limit.");
  } else {
    const lower = trimmed.toLowerCase();
    const scriptOpens = (lower.match(/<script\b[^>]*>/g) || []).length;
    const scriptCloses = (lower.match(/<\/script>/g) || []).length;
    const styleOpens = (lower.match(/<style\b[^>]*>/g) || []).length;
    const styleCloses = (lower.match(/<\/style>/g) || []).length;

    if (scriptOpens !== scriptCloses) {
      errors.push("Broken HTML: unclosed or mismatched <script> tags.");
    }
    if (styleOpens !== styleCloses) {
      errors.push("Broken HTML: unclosed or mismatched <style> tags.");
    }
    if (/<script\b[^>]*\bsrc\s*=\s*["']?\.\.?\//i.test(rawHtml)) {
      errors.push("Broken HTML: relative ./ or ../ script paths will not load in the sandbox.");
    }
    const hasRenderableTag = /<(canvas|svg|main|section|article|div|button|h[1-6]|p|script)\b/i.test(rawHtml);
    if (!hasRenderableTag) {
      errors.push("Broken HTML: missing runnable markup or script.");
    }
  }

  return { ok: errors.length === 0, errors };
}
