const FONT_URLS = {
  si: "https://github.com/googlefonts/noto-fonts/raw/main/hinted/ttf/NotoSansSinhala/NotoSansSinhala-Regular.ttf",
  ta: "https://github.com/googlefonts/noto-fonts/raw/main/hinted/ttf/NotoSansTamil/NotoSansTamil-Regular.ttf",
};

const fontBase64Cache = new Map();
const registeredDocs = new WeakSet();

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function loadFontBase64(language) {
  if (fontBase64Cache.has(language)) return fontBase64Cache.get(language);

  const url = FONT_URLS[language];
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to load PDF font for ${language}`);

  const base64 = arrayBufferToBase64(await response.arrayBuffer());
  fontBase64Cache.set(language, base64);
  return base64;
}

export async function applyPdfUnicodeFont(doc, language) {
  if (language === "en") {
    doc.setFont("helvetica", "normal");
    return "helvetica";
  }

  if (language !== "si" && language !== "ta") {
    doc.setFont("helvetica", "normal");
    return "helvetica";
  }

  const fontId = language === "si" ? "NotoSansSinhala" : "NotoSansTamil";
  const vfsName = `${fontId}-Regular.ttf`;

  if (!registeredDocs.has(doc)) {
    const base64 = await loadFontBase64(language);
    doc.addFileToVFS(vfsName, base64);
    doc.addFont(vfsName, fontId, "normal");
    registeredDocs.add(doc);
  }

  doc.setFont(fontId, "normal");
  return fontId;
}

export function getPdfFontFamily(language) {
  if (language === "si") return "'Noto Sans Sinhala', sans-serif";
  if (language === "ta") return "'Noto Sans Tamil', sans-serif";
  return "Arial, sans-serif";
}

export async function ensurePdfWebFont(language) {
  const families = {
    si: "https://fonts.googleapis.com/css2?family=Noto+Sans+Sinhala&display=swap",
    ta: "https://fonts.googleapis.com/css2?family=Noto+Sans+Tamil&display=swap",
  };

  const href = families[language];
  if (!href) return;

  const existing = document.querySelector(`link[data-pdf-font="${language}"]`);
  if (!existing) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.setAttribute("data-pdf-font", language);
    document.head.appendChild(link);
  }

  if (document.fonts?.ready) {
    await document.fonts.ready;
  }
}
