import marketPriceTranslations from "../../marketPriceTranslations.json";

const GOOGLE_API_KEY = import.meta.env.VITE_GOOGLE_API_KEY;
const TRANSLATION_API_URL =
  import.meta.env.VITE_TRANSLATION_API_URL || "https://translation.googleapis.com/language/translate/v2";

const translationCache = new Map();

function cacheKey(targetLanguage, text) {
  return `${targetLanguage}::${text}`;
}

function shouldTranslateText(value) {
  if (typeof value !== "string") return false;
  const text = value.trim();
  if (!text) return false;
  if (text.length < 2) return false;
  if (/^[\d\s.,:/\-+()]+$/.test(text)) return false;
  if (/^https?:\/\//i.test(text)) return false;
  if (/^mailto:/i.test(text)) return false;
  if (/^[\w.+-]+@[\w-]+\.[\w.-]+$/.test(text)) return false;
  return true;
}

function getLocalTranslation(text, targetLanguage) {
  if (!marketPriceTranslations || !targetLanguage) return null;
  const langData = marketPriceTranslations[targetLanguage];
  if (!langData) return null;

  const trimmed = String(text ?? "").trim();
  const lower = trimmed.toLowerCase();

  // Try direct match in categories
  if (langData.categories) {
    if (langData.categories[trimmed]) return langData.categories[trimmed];
    // Try case-insensitive match
    for (const [key, val] of Object.entries(langData.categories)) {
      if (key.toLowerCase() === lower) return val;
    }
  }

  // Try direct match in economicCenters
  if (langData.economicCenters) {
    if (langData.economicCenters[trimmed]) return langData.economicCenters[trimmed];
    // Try case-insensitive match
    for (const [key, val] of Object.entries(langData.economicCenters)) {
      if (key.toLowerCase() === lower) return val;
    }
  }

  // Try direct match in products
  if (langData.products) {
    if (langData.products[trimmed]) return langData.products[trimmed];
    // Try case-insensitive match
    for (const [key, val] of Object.entries(langData.products)) {
      if (key.toLowerCase() === lower) return val;
    }
  }

  return null;
}

async function translateBatch(texts, targetLanguage) {
  const uniqueTexts = Array.from(new Set(texts.filter(shouldTranslateText)));
  if (uniqueTexts.length === 0) return new Map();
  if (!GOOGLE_API_KEY) {
    return new Map();
  }

  const body = new URLSearchParams();
  body.set("key", GOOGLE_API_KEY);
  body.set("target", targetLanguage);
  body.set("format", "text");
  uniqueTexts.forEach((text) => body.append("q", text));

  const response = await fetch(TRANSLATION_API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
    body,
  });

  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.data?.translations) {
    throw new Error(data?.error?.message || "Translation request failed");
  }

  const translated = data.data.translations.map((item) => item?.translatedText ?? "");
  return new Map(uniqueTexts.map((text, index) => [text, translated[index] ?? text]));
}

let activeBatches = new Map(); // targetLanguage -> { texts: Set, resolvers: Array, promise: Promise }

function queueTranslation(text, targetLanguage) {
  const sourceText = String(text ?? "").trim();
  if (targetLanguage === "en" || !shouldTranslateText(sourceText)) {
    return Promise.resolve(sourceText);
  }

  const local = getLocalTranslation(sourceText, targetLanguage);
  if (local) {
    return Promise.resolve(local);
  }

  const key = cacheKey(targetLanguage, sourceText);
  if (translationCache.has(key)) {
    return Promise.resolve(translationCache.get(key));
  }

  let batch = activeBatches.get(targetLanguage);
  if (!batch) {
    batch = {
      texts: new Set(),
      promise: null,
      resolvers: []
    };
    activeBatches.set(targetLanguage, batch);
  }

  batch.texts.add(sourceText);

  const promise = new Promise((resolve, reject) => {
    batch.resolvers.push({ text: sourceText, resolve, reject });
  });

  if (!batch.promise) {
    batch.promise = new Promise((resolve) => setTimeout(resolve, 50)).then(async () => {
      activeBatches.delete(targetLanguage);
      const textsArray = Array.from(batch.texts);
      try {
        const translatedMap = await translateBatch(textsArray, targetLanguage);
        for (const [source, translated] of translatedMap.entries()) {
          translationCache.set(cacheKey(targetLanguage, source), translated);
        }
        for (const { text, resolve } of batch.resolvers) {
          const cachedValue = translationCache.get(cacheKey(targetLanguage, text));
          resolve(cachedValue ?? text);
        }
      } catch (error) {
        console.error("Batch translation failed:", error);
        for (const { text, resolve } of batch.resolvers) {
          resolve(text);
        }
      }
    });
  }

  return promise;
}

export async function translateText(text, targetLanguage) {
  return queueTranslation(text, targetLanguage);
}

export async function translateTexts(texts, targetLanguage) {
  if (targetLanguage === "en") return texts.map((text) => String(text ?? ""));
  const promises = texts.map((text) => translateText(text, targetLanguage));
  return Promise.all(promises);
}

export async function translateValueDeep(value, targetLanguage) {
  if (targetLanguage === "en") return value;

  if (Array.isArray(value)) {
    return Promise.all(value.map((item) => translateValueDeep(item, targetLanguage)));
  }

  if (!value || typeof value !== "object") {
    if (typeof value === "string") return translateText(value, targetLanguage);
    return value;
  }

  const entries = Object.entries(value);
  const output = {};
  for (const [key, item] of entries) {
    if (item && typeof item === "object") {
      output[key] = await translateValueDeep(item, targetLanguage);
      continue;
    }

    if (typeof item === "string" && shouldTranslateText(item)) {
      output[key] = await translateText(item, targetLanguage);
      continue;
    }

    output[key] = item;
  }
  return output;
}

