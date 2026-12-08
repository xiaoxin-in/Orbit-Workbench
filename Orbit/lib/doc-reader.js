function decodeXmlEntities(str = "") {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

async function inflateRaw(compressedBytes) {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("当前浏览器不支持解压 Word 文档，请直接复制简历文字粘贴。");
  }
  const ds = new DecompressionStream("deflate-raw");
  const writer = ds.writable.getWriter();
  writer.write(compressedBytes);
  writer.close();
  const res = new Response(ds.readable);
  const ab = await res.arrayBuffer();
  return new Uint8Array(ab);
}

async function extractDocxText(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);
  const minPos = Math.max(0, bytes.length - 65558);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= minPos; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd === -1) {
    throw new Error("无法识别该 .docx 文件（若为旧版 .doc 格式，请另存为 .docx 或 PDF，或直接粘贴简历文本）。");
  }

  const totalEntries = view.getUint16(eocd + 10, true);
  let pos = view.getUint32(eocd + 16, true);
  const decoder = new TextDecoder("utf-8");

  for (let idx = 0; idx < totalEntries && pos + 46 <= bytes.length; idx++) {
    if (view.getUint32(pos, true) !== 0x02014b50) break;
    const method = view.getUint16(pos + 10, true);
    const compSize = view.getUint32(pos + 20, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localOffset = view.getUint32(pos + 42, true);
    const entryName = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));

    if (entryName === "word/document.xml") {
      const localNameLen = view.getUint16(localOffset + 26, true);
      const localExtraLen = view.getUint16(localOffset + 28, true);
      const dataStart = localOffset + 30 + localNameLen + localExtraLen;
      const compBytes = bytes.subarray(dataStart, dataStart + compSize);
      const xmlBytes = method === 0 ? compBytes : method === 8 ? await inflateRaw(compBytes) : null;
      if (!xmlBytes) throw new Error("暂不支持该 Word 文档的压缩编码，请导出为 PDF 或粘贴文字。");
      const xml = decoder.decode(xmlBytes);
      return decodeXmlEntities(
        xml
          .replace(/<w:tab\b[^>]*\/>/gi, "  ")
          .replace(/<w:br\b[^>]*\/>/gi, "\n")
          .replace(/<\/w:(?:p|tr)>/gi, "\n")
          .replace(/<\/w:tc>/gi, " | ")
          .replace(/<[^>]+>/g, "")
      )
        .split("\n")
        .map((line) => line.replace(/\s+/g, " ").trim())
        .filter(Boolean)
        .join("\n");
    }

    pos += 46 + nameLen + extraLen + commentLen;
  }

  throw new Error("未在 .docx 文件中找到正文内容。");
}

async function extractPdfText(arrayBuffer) {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(arrayBuffer));
  const { text } = await extractText(pdf, { mergePages: true });
  const cleaned = (Array.isArray(text) ? text.join("\n") : String(text || ""))
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
  if (cleaned.length < 15) {
    throw new Error("该 PDF 似乎是纯扫描图片，未提取到文字层。请直接粘贴简历文字内容。");
  }
  return cleaned;
}

export async function extractResumeFileText(file) {
  if (!file) throw new Error("请选择要上传的简历文件。");
  const name = (file.name || "").toLowerCase();
  if (file.size > 15 * 1024 * 1024) {
    throw new Error("简历文件大小请控制在 15MB 以内。");
  }
  if (name.endsWith(".md") || name.endsWith(".txt") || file.type === "text/plain" || file.type === "text/markdown") {
    return (await file.text()).trim();
  }
  if (name.endsWith(".docx")) {
    const ab = await file.arrayBuffer();
    return extractDocxText(ab);
  }
  if (name.endsWith(".pdf") || file.type === "application/pdf") {
    const ab = await file.arrayBuffer();
    return extractPdfText(ab);
  }
  if (name.endsWith(".doc")) {
    throw new Error("暂不支持旧版二进制 .doc 格式，请在 Word/WPS 中另存为 .docx 或 .pdf，或直接粘贴文字。");
  }
  throw new Error("支持上传 .pdf、.docx、.md 或 .txt 格式的简历文件。");
}
