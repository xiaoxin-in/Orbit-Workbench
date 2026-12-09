const MAX_FILE_BYTES = 25 * 1024 * 1024;
const TARGET_WIDTH = 1400;
const SLICE_HEIGHT = 2800;
const SLICE_OVERLAP = 120;
const JPEG_QUALITY = 0.86;

/**
 * Plan how to downscale and (for long phone screenshots) slice an image so that
 * text stays legible for vision models. Pure function — unit tested.
 */
export function planImageSlices(width, height, { targetWidth = TARGET_WIDTH, sliceHeight = SLICE_HEIGHT, overlap = SLICE_OVERLAP } = {}) {
  if (!(width > 0) || !(height > 0)) return { scale: 1, outWidth: 0, outHeight: 0, slices: [] };
  const scale = Math.min(1, targetWidth / width);
  const outWidth = Math.max(1, Math.round(width * scale));
  const outHeight = Math.max(1, Math.round(height * scale));
  const slices = [];
  if (outHeight <= sliceHeight * 1.25) {
    slices.push({ y: 0, h: outHeight });
  } else {
    let y = 0;
    while (y < outHeight) {
      const h = Math.min(sliceHeight, outHeight - y);
      slices.push({ y, h });
      if (y + h >= outHeight) break;
      y += sliceHeight - overlap;
    }
  }
  return { scale, outWidth, outHeight, slices };
}

async function loadImageSource(file) {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file);
    } catch {
      // fall back to <img>
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
}

/**
 * Compress a screenshot in the browser and return one or more JPEG data URLs
 * (long screenshots are sliced vertically with overlap so no line of text is cut off).
 */
export async function screenshotToDataUrls(file) {
  if (!file || !String(file.type || "").startsWith("image/")) {
    throw new Error("仅支持图片格式的截图（PNG / JPG / WebP）。");
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error("截图文件超过 25MB，请裁剪后再试。");
  }
  const source = await loadImageSource(file);
  const width = source.width || source.naturalWidth;
  const height = source.height || source.naturalHeight;
  const plan = planImageSlices(width, height);
  if (!plan.slices.length) throw new Error("无法读取该图片的尺寸。");

  const out = [];
  for (const slice of plan.slices) {
    const canvas = document.createElement("canvas");
    canvas.width = plan.outWidth;
    canvas.height = slice.h;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const srcY = slice.y / plan.scale;
    const srcH = slice.h / plan.scale;
    ctx.drawImage(source, 0, srcY, width, srcH, 0, 0, plan.outWidth, slice.h);
    out.push(canvas.toDataURL("image/jpeg", JPEG_QUALITY));
  }
  if (typeof source.close === "function") source.close();
  return out;
}

export function imageFilesFromClipboard(event) {
  const items = event?.clipboardData?.items || [];
  const files = [];
  for (const item of items) {
    if (item.kind === "file" && String(item.type).startsWith("image/")) {
      const f = item.getAsFile();
      if (f) files.push(f);
    }
  }
  return files;
}

/** Tiny canvas image with the word ORBIT — used by the settings panel to test vision support. */
export function makeVisionTestImage() {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 120;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 320, 120);
  ctx.fillStyle = "#111111";
  ctx.font = "bold 64px Arial, sans-serif";
  ctx.textBaseline = "middle";
  ctx.fillText("ORBIT", 50, 62);
  return canvas.toDataURL("image/png");
}
