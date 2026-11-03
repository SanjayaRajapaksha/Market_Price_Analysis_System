import axios from "axios";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import LoadingSpinner from "../../components/Loading/LoadingSpinner";
import { useLanguage } from "../../context/LanguageContext.jsx";
import { applyPdfUnicodeFont, ensurePdfWebFont, getPdfFontFamily } from "../../utils/jspdfUnicodeFont.js";
import { translateText, translateTexts, translateValueDeep } from "../../utils/googleTranslate.js";

const API_BASE_URL = import.meta.env?.VITE_API_BASE_URL || "http://localhost:8000";

function formatIsoDateUtc(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatLocalIsoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDaysIsoUtc(dateStr, deltaDays) {
 
  const base = new Date(`${dateStr}T00:00:00.000Z`);
  if (Number.isNaN(base.getTime())) return "";
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return formatIsoDateUtc(base);
}

function Report() {
  const { t, language } = useLanguage();
  const [loading, setLoading] = useState(false);
  const [pdfGenerating, setPdfGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [marketPrices, setMarketPrices] = useState([]);
  const [products, setProducts] = useState([]);
  const [economicCenters, setEconomicCenters] = useState([]);
  const [categories, setCategories] = useState([]);

  const [selectedDate, setSelectedDate] = useState(() => formatLocalIsoDate(new Date()));

  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const [filters, setFilters] = useState({
    productName: "",
    categoryId: "",
  });

  const [differenceMode, setDifferenceMode] = useState("D_MINUS_T");
  const [predDifferenceMode, setPredDifferenceMode] = useState("D_MINUS_T");
  const [productSortOrder, setProductSortOrder] = useState("none"); // "none", "asc", "desc"

  const productById = useMemo(() => {
    const map = new Map();
    for (const p of products) map.set(String(p.id), p);
    return map;
  }, [products]);

  const categoryById = useMemo(() => {
    const map = new Map();
    for (const c of categories) map.set(String(c.id), c);
    return map;
  }, [categories]);

  const sortedCategories = useMemo(() => {
    
    const isVegetable = (category) => String(category?.name ?? "").toLowerCase().includes("veget");

    return [...categories].sort((a, b) => {
      const aRank = isVegetable(a) ? 0 : 1;
      const bRank = isVegetable(b) ? 0 : 1;
      if (aRank !== bRank) return aRank - bRank;
      return String(a?.name ?? "").localeCompare(String(b?.name ?? ""));
    });
  }, [categories]);

  const fetchAll = useCallback(async () => {
    
    setLoading(true);
    setErrorMessage("");
    try {
      const [mpRes, prodRes, ecoRes, catRes] = await Promise.all([
        axios.get(`${API_BASE_URL}/api/market_price/getAll`),
        axios.get(`${API_BASE_URL}/api/product/getAll`),
        axios.get(`${API_BASE_URL}/api/economic_center/getAll`),
        axios.get(`${API_BASE_URL}/api/category/getAll`),
      ]);

      const rawEconomicCenters = ecoRes?.data?.result ?? ecoRes?.data ?? [];
      const translatedProducts = await Promise.all(
        (prodRes?.data?.result ?? prodRes?.data ?? []).map((item) => translateValueDeep(item, language))
      );
      const translatedCategories = await Promise.all(
        (catRes?.data?.result ?? catRes?.data ?? []).map((item) => translateValueDeep(item, language))
      );

      setMarketPrices(mpRes?.data?.result ?? []);
      setProducts(translatedProducts);
      setEconomicCenters(rawEconomicCenters);
      setCategories(translatedCategories);
    } catch (error) {
      console.error(error);
      const rawMessage = error?.response?.data?.message || error?.message || t("report.failedLoad");
      setErrorMessage(await translateText(rawMessage, language));
    } finally {
      setLoading(false);
    }
  }, [language, t]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const economicCenterIdByName = useMemo(() => {
    
    const map = new Map();
    for (const e of economicCenters) {
      const name = String(e.name ?? e.location ?? "").trim();
      if (!name) continue;
      map.set(name.toLowerCase(), e.id);
    }
    return map;
  }, [economicCenters]);

  const findCenterId = useCallback(
    (needle) => {
      
      const n = String(needle).toLowerCase();
      for (const [name, id] of economicCenterIdByName.entries()) {
        if (name.includes(n)) return id;
      }
      return null;
    },
    [economicCenterIdByName]
  );

  const dambullaCenterId = useMemo(() => findCenterId("dambulla"), [findCenterId]);
  const tambuttegamaCenterId = useMemo(() => findCenterId("tambuttegama"), [findCenterId]);

  const availableDates = useMemo(() => {
    
    const set = new Set();
    for (const r of marketPrices) {
      if (r?.date) set.add(String(r.date));
    }
    return Array.from(set).sort((a, b) => String(a).localeCompare(String(b)));
  }, [marketPrices]);

  const availableDatesSet = useMemo(() => new Set(availableDates), [availableDates]);

  useEffect(() => {
    
    if (selectedDate) return;
    setSelectedDate(formatLocalIsoDate(new Date()));
  }, [availableDates, availableDatesSet, selectedDate]);

  const priceIndex = useMemo(() => {
   
    const map = new Map();
    for (const r of marketPrices) {
      const productId = r?.product_id;
      const centerId = r?.economic_center_location_id;
      const date = r?.date;
      if (productId === null || productId === undefined) continue;
      if (centerId === null || centerId === undefined) continue;
      if (!date) continue;

      const priceNum = Number.parseFloat(String(r.price));
      if (!Number.isFinite(priceNum)) continue;

      const key = `${productId}|${centerId}|${date}`;
      map.set(key, priceNum);
    }
    return map;
  }, [marketPrices]);

  const tomorrowDate = useMemo(() => (selectedDate ? addDaysIsoUtc(selectedDate, 1) : ""), [selectedDate]);

  const tableRows = useMemo(() => {
   
    if (!selectedDate) return [];
    if (!dambullaCenterId || !tambuttegamaCenterId) return [];

    const getPrice = (productId, centerId, dateStr) => {
    
      if (!productId || !centerId || !dateStr) return null;
      const key = `${productId}|${centerId}|${dateStr}`;
      return priceIndex.has(key) ? priceIndex.get(key) : null;
    };

    const compute7DayPredictionWithMeta = (productId, centerId, dateStr) => {
      // Compute 7-day average and return metadata for confidence.
      // Returns { value, count, stddev } where `count` is number of days used (0..7).
      if (!productId || !centerId || !dateStr) return { value: null, count: 0 };

      let sum = 0;
      let count = 0;
      const values = [];
      for (let i = 0; i < 7; i++) {
        const d = addDaysIsoUtc(dateStr, -i);
        if (!d) return { value: null, count: 0 };
        const p = getPrice(productId, centerId, d);
        if (p === null) continue;
        sum += p;
        values.push(p);
        count += 1;
      }

      if (count === 0) return { value: null, count: 0 };
      const avg = sum / count;

      let stddev = 0;
      if (values.length > 1) {
        const mean = avg;
        const s = values.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / values.length;
        stddev = Math.sqrt(s);
      }

      return { value: avg, count, stddev };
    };

    const productIds = new Set();

    for (const r of marketPrices) {
     
      if (!r?.date || String(r.date) !== String(selectedDate)) continue;
      const centerId = r?.economic_center_location_id;
      if (centerId !== dambullaCenterId && centerId !== tambuttegamaCenterId) continue;
      if (r.product_id !== null && r.product_id !== undefined) productIds.add(String(r.product_id));
    }

    const rowsOut = [];
    for (const productIdStr of productIds) {
      const productId = Number.parseInt(productIdStr, 10);
      const product = productById.get(productIdStr);
      const name = product?.name ?? product?.title ?? `#${productIdStr}`;
      const category_id = product?.category_id ?? null;
      const categoryName =
        category_id === null || category_id === undefined
          ? "-"
          : categoryById.get(String(category_id))?.name ?? "-";

      const dToday = getPrice(productId, dambullaCenterId, selectedDate);
      const tToday = getPrice(productId, tambuttegamaCenterId, selectedDate);

      const dPredMeta = compute7DayPredictionWithMeta(productId, dambullaCenterId, selectedDate);
      const tPredMeta = compute7DayPredictionWithMeta(productId, tambuttegamaCenterId, selectedDate);
      const dPred = dPredMeta.value;
      const tPred = tPredMeta.value;
      const predCount = Math.min(dPredMeta.count || 0, tPredMeta.count || 0);

      rowsOut.push({
        productId: productIdStr,
        name,
        category_id,
        categoryName,
        dToday,
        tToday,
        dPred,
        tPred,
        dPredCount: dPredMeta.count,
        tPredCount: tPredMeta.count,
        predCount,
      });
    }

    
    rowsOut.sort((a, b) => {
      const aCat = String(a.categoryName ?? "-");
      const bCat = String(b.categoryName ?? "-");

      const aIsVeg = aCat.toLowerCase().includes("veget");
      const bIsVeg = bCat.toLowerCase().includes("veget");
      if (aIsVeg !== bIsVeg) return aIsVeg ? -1 : 1;

      const catCmp = aCat.localeCompare(bCat);
      if (catCmp !== 0) return catCmp;

      const aMax = Math.max(
        Number.isFinite(Number(a.dToday)) ? Number(a.dToday) : -Infinity,
        Number.isFinite(Number(a.tToday)) ? Number(a.tToday) : -Infinity
      );
      const bMax = Math.max(
        Number.isFinite(Number(b.dToday)) ? Number(b.dToday) : -Infinity,
        Number.isFinite(Number(b.tToday)) ? Number(b.tToday) : -Infinity
      );
      if (bMax !== aMax) return bMax - aMax;
      return String(a.name ?? "").localeCompare(String(b.name ?? ""));
    });
    return rowsOut;
  }, [
    selectedDate,
    dambullaCenterId,
    tambuttegamaCenterId,
    marketPrices,
    productById,
    categoryById,
    priceIndex,
  ]);

  const filteredTableRows = useMemo(() => {
    // Apply client-side filters to the computed rows.
    const nameNeedle = String(filters.productName || "").trim().toLowerCase();
    const categoryNeedle = String(filters.categoryId || "");

    let filtered = tableRows.filter((r) => {
      if (nameNeedle) {
        const n = String(r.name ?? "").toLowerCase();
        if (!n.includes(nameNeedle)) return false;
      }

      if (categoryNeedle) {
        if (String(r.category_id ?? "") !== categoryNeedle) return false;
      }

      return true;
    });

    // Apply product name sorting based on sort order.
    if (productSortOrder === "asc") {
      filtered = [...filtered].sort((a, b) => String(a.name ?? "").localeCompare(String(b.name ?? "")));
    } else if (productSortOrder === "desc") {
      filtered = [...filtered].sort((a, b) => String(b.name ?? "").localeCompare(String(a.name ?? "")));
    }

    return filtered;
  }, [tableRows, filters, productSortOrder]);

  const totalPages = useMemo(() => {
    
    const size = Math.max(1, Number(pageSize) || 10);
    return Math.max(1, Math.ceil(filteredTableRows.length / size));
  }, [filteredTableRows.length, pageSize]);

  useEffect(() => {
    
    setCurrentPage((p) => Math.min(Math.max(1, p), totalPages));
  }, [totalPages]);

  const pagedTableRows = useMemo(() => {
    
    const size = Math.max(1, Number(pageSize) || 10);
    const start = (currentPage - 1) * size;
    return filteredTableRows.slice(start, start + size);
  }, [filteredTableRows, currentPage, pageSize]);

  const formatMoney = (value) => {
    if (value === null || value === undefined) return "-";
    const num = Number(value);
    if (!Number.isFinite(num)) return "-";

    const fixed = Math.abs(num) < 1e-9 ? "0.00" : num.toFixed(2);
    const [intRaw, frac = "00"] = fixed.split(".");

    let sign = "";
    let intPart = intRaw;
    if (intRaw.startsWith("-")) {
      sign = "-";
      intPart = intRaw.slice(1);
    }

    return `${sign}${intPart.padStart(2, "0")}.${frac}`;
  };

  const formatPrice = (value) => {
    return formatMoney(value);
  };

  const toFiniteNumberOrNull = (value) => {
    if (value === null || value === undefined) return null;
    if (typeof value === "string" && value.trim() === "-") return null;
    const num = typeof value === "number" ? value : Number.parseFloat(String(value));
    return Number.isFinite(num) ? num : null;
  };

  const getHigherTodaySide = (dToday, tToday) => {
    const dNum = toFiniteNumberOrNull(dToday);
    const tNum = toFiniteNumberOrNull(tToday);
    if (dNum === null || tNum === null) return null;
    if (dNum === tNum) return null;
    return dNum > tNum ? "D" : "T";
  };

  const getHigherPredictedSide = (dPred, tPred) => {
    const dNum = toFiniteNumberOrNull(dPred);
    const tNum = toFiniteNumberOrNull(tPred);
    if (dNum === null || tNum === null) return null;
    if (dNum === tNum) return null;
    return dNum > tNum ? "D" : "T";
  };

  const predConfidenceBadge = (count) => {
    const c = Number(count || 0);
    if (c === 0) return { label: t("report.confidenceNA"), className: "bg-gray-100 text-gray-700" };
    if (c <= 2) return { label: t("report.confidenceLow"), className: "bg-red-100 text-red-800" };
    if (c <= 4) return { label: t("report.confidenceMedium"), className: "bg-yellow-100 text-yellow-800" };
    return { label: t("report.confidenceHigh"), className: "bg-green-100 text-green-800" };
  };

  const getDiff = (leftValue, rightValue) => {
    const leftNum = toFiniteNumberOrNull(leftValue);
    const rightNum = toFiniteNumberOrNull(rightValue);
    if (leftNum === null || rightNum === null) return null;
    return leftNum - rightNum;
  };

  const getDifferenceByMode = (dValue, tValue) => {
    // Diff mode controls which side is treated as left-right:
    // - D_MINUS_T => Dambulla - Tambuttegama
    // - T_MINUS_D => Tambuttegama - Dambulla
    if (differenceMode === "T_MINUS_D") return getDiff(tValue, dValue);
    return getDiff(dValue, tValue);
  };

  const getPredDifferenceByMode = (dValue, tValue) => {
    // Same diff logic, but for predicted values.
    if (predDifferenceMode === "T_MINUS_D") return getDiff(tValue, dValue);
    return getDiff(dValue, tValue);
  };

  const getDifferenceHeader = () => t("report.diff");

  const getPredictedDateLabel = () => tomorrowDate || t("report.tomorrow");

  const savePdfDocument = (doc, dateStr) => {
    const safeDate = String(dateStr || "").trim() || "date";
    doc.save(t("report.pdfFilename", `market-price-report_${safeDate}.pdf`, safeDate));
  };

  const buildPdfRows = async () => {
    const names = filteredTableRows.map((r) => String(r.name ?? "-"));
    const categoryNames = filteredTableRows.map((r) => String(r.categoryName ?? "-"));
    const [translatedNames, translatedCategoryNames] = await Promise.all([
      translateTexts(names, language),
      translateTexts(categoryNames, language),
    ]);

    return filteredTableRows.map((row, index) => ({
      ...row,
      pdfName: translatedNames[index] ?? row.name,
      pdfCategoryName: translatedCategoryNames[index] ?? row.categoryName,
    }));
  };

  const generatePdfWithAutoTable = async (doc, pdfRows, fontName) => {
    const predDate = getPredictedDateLabel();
    const diffModeLabel = differenceMode === "T_MINUS_D" ? "T-D" : "D-T";
    const predDiffModeLabel = predDifferenceMode === "T_MINUS_D" ? "T-D" : "D-T";

    doc.setFontSize(14);
    doc.text(t("report.title"), 40, 40);

    doc.setFontSize(10);
    doc.text(`${t("report.pdfDate")} ${selectedDate}`, 40, 60);
    doc.text(`${t("report.pdfPredictionDate")} ${tomorrowDate || "-"}`, 200, 60);

    const head = [[
      t("report.product"),
      t("report.category"),
      `${t("report.dambulla")} (${selectedDate})`,
      `${t("report.tambuttegama")} (${selectedDate})`,
      `${getDifferenceHeader()} (${diffModeLabel})`,
      t("report.predictedD", `Predicted ${predDate} (D)`, predDate),
      t("report.predictedT", `Predicted ${predDate} (T)`, predDate),
      `${t("report.predDiff")} (${predDiffModeLabel})`,
    ]];

    const PDF_GREEN = [22, 163, 74];
    const PDF_RED = [220, 38, 38];
    const PDF_YELLOW = [234, 179, 8];
    const PDF_LIGHT_GREEN = [236, 253, 245];
    const PDF_LIGHT_RED = [255, 235, 238];
    const PDF_LIGHT_YELLOW = [255, 249, 196];

    const pdfCell = (content, textColor) => {
      const contentStr = content === null || content === undefined ? "-" : String(content);
      if (!textColor) return { content: contentStr, styles: { font: fontName } };
      return { content: contentStr, styles: { textColor, font: fontName } };
    };

    const pdfSignedDiffCell = (diff) => {
      const num = toFiniteNumberOrNull(diff);
      if (num === null) return pdfCell("-");
      const absText = formatPrice(Math.abs(num));
      if (num === 0) return pdfCell(absText);
      const signText = (num > 0 ? "+" : "-") + absText;
      return pdfCell(signText, num > 0 ? PDF_GREEN : PDF_RED);
    };

    const pdfPredSignedDiffCell = (diff, predCount) => {
      const num = toFiniteNumberOrNull(diff);
      if (num === null) return pdfCell("-");
      const absText = formatPrice(Math.abs(num));
      const signText = (num > 0 ? "+" : num < 0 ? "-" : "") + absText;

      let fill = null;
      if (!predCount || predCount <= 2) fill = PDF_LIGHT_RED;
      else if (predCount <= 4) fill = PDF_LIGHT_YELLOW;
      else fill = PDF_LIGHT_GREEN;

      const textColor = num > 0 ? PDF_GREEN : num < 0 ? PDF_RED : [55, 65, 81];
      if (!fill) return pdfCell(signText, textColor);
      return { content: signText, styles: { textColor, fillColor: fill, font: fontName } };
    };

    const body = pdfRows.map((r) => {
      const higherTodaySide = getHigherTodaySide(r.dToday, r.tToday);
      const higherPredictedSide = getHigherPredictedSide(r.dPred, r.tPred);

      const dTodayText = formatPrice(r.dToday);
      const tTodayText = formatPrice(r.tToday);
      const dPredText = formatPrice(r.dPred);
      const tPredText = formatPrice(r.tPred);

      let dTodayColor = null;
      let tTodayColor = null;
      if (higherTodaySide === "D") {
        dTodayColor = PDF_GREEN;
        tTodayColor = PDF_RED;
      } else if (higherTodaySide === "T") {
        dTodayColor = PDF_RED;
        tTodayColor = PDF_GREEN;
      }

      let dPredColor = null;
      let tPredColor = null;
      if (higherPredictedSide === "D") {
        dPredColor = PDF_GREEN;
        tPredColor = PDF_RED;
      } else if (higherPredictedSide === "T") {
        dPredColor = PDF_RED;
        tPredColor = PDF_GREEN;
      }

      return [
        pdfCell(String(r.pdfName ?? "-")),
        pdfCell(String(r.pdfCategoryName ?? "-")),
        pdfCell(dTodayText, dTodayColor),
        pdfCell(tTodayText, tTodayColor),
        pdfSignedDiffCell(getDifferenceByMode(r.dToday, r.tToday)),
        pdfCell(dPredText, dPredColor),
        pdfCell(tPredText, tPredColor),
        pdfPredSignedDiffCell(getPredDifferenceByMode(r.dPred, r.tPred), r.predCount),
      ];
    });

    autoTable(doc, {
      head,
      body,
      startY: 80,
      styles: { font: fontName, fontSize: 9, cellPadding: 4, overflow: "linebreak" },
      headStyles: { fillColor: [245, 245, 245], textColor: [55, 65, 81], font: fontName },
      alternateRowStyles: { fillColor: [250, 250, 250] },
      margin: { left: 40, right: 40 },
    });
  };

  const generatePdfWithHtmlCanvas = async (pdfRows) => {
    await ensurePdfWebFont(language);

    const predDate = getPredictedDateLabel();
    const diffModeLabel = differenceMode === "T_MINUS_D" ? "T-D" : "D-T";
    const predDiffModeLabel = predDifferenceMode === "T_MINUS_D" ? "T-D" : "D-T";
    const fontFamily = getPdfFontFamily(language);

    const container = document.createElement("div");
    container.style.cssText = `position:fixed;left:-9999px;top:0;width:1200px;padding:24px;background:#fff;color:#374151;font-family:${fontFamily};font-size:12px;`;

    const confidenceLabel = (count) => predConfidenceBadge(count).label;

    const rowsHtml = pdfRows.map((r) => {
      const diff = getDifferenceByMode(r.dToday, r.tToday);
      const predDiff = getPredDifferenceByMode(r.dPred, r.tPred);
      const diffNum = toFiniteNumberOrNull(diff);
      const predDiffNum = toFiniteNumberOrNull(predDiff);

      const diffText =
        diffNum === null
          ? "-"
          : `${diffNum > 0 ? "+" : diffNum < 0 ? "-" : ""}${formatPrice(Math.abs(diffNum))}`;
      const diffColor = diffNum === null ? "#374151" : diffNum > 0 ? "#15803d" : diffNum < 0 ? "#b91c1c" : "#374151";

      const predDiffText =
        predDiffNum === null
          ? "-"
          : `${predDiffNum > 0 ? "+" : predDiffNum < 0 ? "-" : ""}${formatPrice(Math.abs(predDiffNum))}`;
      const predDiffColor =
        predDiffNum === null ? "#374151" : predDiffNum > 0 ? "#15803d" : predDiffNum < 0 ? "#b91c1c" : "#374151";

      return `<tr>
        <td style="padding:8px;border:1px solid #e5e7eb;font-weight:600;">${escapeHtml(r.pdfName ?? "-")}</td>
        <td style="padding:8px;border:1px solid #e5e7eb;">${escapeHtml(r.pdfCategoryName ?? "-")}</td>
        <td style="padding:8px;border:1px solid #e5e7eb;">${formatPrice(r.dToday)}</td>
        <td style="padding:8px;border:1px solid #e5e7eb;">${formatPrice(r.tToday)}</td>
        <td style="padding:8px;border:1px solid #e5e7eb;color:${diffColor};">${diffText}</td>
        <td style="padding:8px;border:1px solid #e5e7eb;">${formatPrice(r.dPred)}</td>
        <td style="padding:8px;border:1px solid #e5e7eb;">${formatPrice(r.tPred)}</td>
        <td style="padding:8px;border:1px solid #e5e7eb;color:${predDiffColor};">${predDiffText} (${confidenceLabel(r.predCount)})</td>
      </tr>`;
    }).join("");

    container.innerHTML = `
      <h1 style="font-size:20px;font-weight:700;margin:0 0 8px;">${t("report.title")}</h1>
      <p style="margin:0 0 4px;">${t("report.pdfDate")} ${selectedDate}</p>
      <p style="margin:0 0 16px;">${t("report.pdfPredictionDate")} ${tomorrowDate || "-"}</p>
      <table style="width:100%;border-collapse:collapse;">
        <thead>
          <tr style="background:#14532d;color:#fff;">
            <th style="padding:8px;border:1px solid #14532d;text-align:left;">${t("report.product")}</th>
            <th style="padding:8px;border:1px solid #14532d;text-align:left;">${t("report.category")}</th>
            <th style="padding:8px;border:1px solid #14532d;text-align:left;">${t("report.dambulla")} (${selectedDate})</th>
            <th style="padding:8px;border:1px solid #14532d;text-align:left;">${t("report.tambuttegama")} (${selectedDate})</th>
            <th style="padding:8px;border:1px solid #14532d;text-align:left;">${getDifferenceHeader()} (${diffModeLabel})</th>
            <th style="padding:8px;border:1px solid #14532d;text-align:left;">${t("report.predictedD", `Predicted ${predDate} (D)`, predDate)}</th>
            <th style="padding:8px;border:1px solid #14532d;text-align:left;">${t("report.predictedT", `Predicted ${predDate} (T)`, predDate)}</th>
            <th style="padding:8px;border:1px solid #14532d;text-align:left;">${t("report.predDiff")} (${predDiffModeLabel})</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;

    document.body.appendChild(container);
    await new Promise((resolve) => setTimeout(resolve, 200));

    try {
      const canvas = await html2canvas(container, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#ffffff",
      });

      const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 20;
      const contentWidth = pageWidth - margin * 2;
      const imgHeight = (canvas.height * contentWidth) / canvas.width;
      const pageContentHeight = pageHeight - margin * 2;
      const sliceHeightPx = (pageContentHeight * canvas.width) / contentWidth;

      let sourceY = 0;
      let pageIndex = 0;

      while (sourceY < canvas.height) {
        if (pageIndex > 0) doc.addPage();

        const sliceCanvas = document.createElement("canvas");
        sliceCanvas.width = canvas.width;
        sliceCanvas.height = Math.min(Math.ceil(sliceHeightPx), canvas.height - sourceY);
        const ctx = sliceCanvas.getContext("2d");
        ctx.drawImage(
          canvas,
          0,
          sourceY,
          canvas.width,
          sliceCanvas.height,
          0,
          0,
          canvas.width,
          sliceCanvas.height
        );

        const sliceHeight = (sliceCanvas.height * contentWidth) / canvas.width;
        doc.addImage(sliceCanvas.toDataURL("image/png"), "PNG", margin, margin, contentWidth, sliceHeight);

        sourceY += sliceCanvas.height;
        pageIndex += 1;
      }

      savePdfDocument(doc, selectedDate);
    } finally {
      document.body.removeChild(container);
    }
  };

  const onDownloadPdf = async () => {
    if (loading || pdfGenerating) return;
    if (missingCenters) {
      setErrorMessage(t("report.noCenters"));
      return;
    }
    if (!selectedDate) {
      setErrorMessage(t("report.noSelectedDate"));
      return;
    }
    if (filteredTableRows.length === 0) {
      setErrorMessage(t("report.noData"));
      return;
    }

    setPdfGenerating(true);
    setErrorMessage("");

    try {
      const pdfRows = await buildPdfRows();

      if (language === "en") {
        const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
        await generatePdfWithAutoTable(doc, pdfRows, "helvetica");
        savePdfDocument(doc, selectedDate);
        return;
      }

      try {
        const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
        const fontName = await applyPdfUnicodeFont(doc, language);
        await generatePdfWithAutoTable(doc, pdfRows, fontName);
        savePdfDocument(doc, selectedDate);
      } catch (fontError) {
        console.warn("Unicode font PDF failed, falling back to canvas render:", fontError);
        await generatePdfWithHtmlCanvas(pdfRows);
      }
    } catch (err) {
      console.error(err);
      setErrorMessage(err?.message || t("report.failedPdf"));
    } finally {
      setPdfGenerating(false);
    }
  };

  const missingCenters = !dambullaCenterId || !tambuttegamaCenterId;

  const renderSignedDiff = (diff) => {
    const num = toFiniteNumberOrNull(diff);
    if (num === null) return <span>-</span>;
    const absText = formatPrice(Math.abs(num));

    let sign = "";
    let className = "";
    if (num > 0) {
      sign = "+";
      className = "text-green-700";
    } else if (num < 0) {
      sign = "-";
      className = "text-red-700";
    }

    return <span className={className}>{sign + absText}</span>;
  };

  return (
    <div className="w-full mt-6 px-6 sm:px-8 lg:px-12">
      <div className="flex items-center justify-end mb-4">
        <button
          type="button"
          className="px-3 py-2 rounded-md bg-green-600 text-white text-sm cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          disabled={loading || pdfGenerating || missingCenters || filteredTableRows.length === 0}
          onClick={() => void onDownloadPdf()}
        >
          {pdfGenerating ? t("report.pdfGenerating") : t("report.downloadPdf")}
        </button>
      </div>

      {errorMessage ? (
        <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {errorMessage}
        </div>
      ) : null}

      <div className="bg-white border border-gray-200 rounded-lg p-5 mb-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            {/* <h3 className="text-base font-semibold text-gray-800">Daily: Dambulla vs Tambuttegama</h3> */}
            <p className="text-sm text-red-500 mt-1">
              {t("report.intro", `Compares Dambulla vs Tambuttegama for the selected date and predicts ${tomorrowDate || "tomorrow"} using a 7-day average (including the selected date).`, tomorrowDate || t("report.tomorrow"))}
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label htmlFor="report-date" className="block text-sm font-medium text-gray-700 mb-2">
              {t("report.dateLabel")}
            </label>
            <input
              id="report-date"
              type="date"
              className="rounded-md w-full px-3 py-2 border border-gray-300 outline-none cursor-pointer"
              value={selectedDate}
              onChange={(e) => {
                setSelectedDate(e.target.value);
                setCurrentPage(1);
              }}
              max={formatLocalIsoDate(new Date())}
            />
          </div>

          <div>
            <label htmlFor="report-prediction-date" className="block text-sm font-medium text-gray-700 mb-2">
              {t("report.predictionDate")}
            </label>
            <input
              id="report-prediction-date"
              type="text"
              className="rounded-md w-full px-3 py-2 border border-gray-300 outline-none bg-gray-50 cursor-not-allowed"
              value={tomorrowDate || "-"}
              readOnly
            />
          </div>

          <div>
            <label htmlFor="report-product-name" className="block text-sm font-medium text-gray-700 mb-2">
              {t("report.productName")}
            </label>
            <input
              id="report-product-name"
              type="text"
              className="rounded-md w-full px-3 py-2 border border-gray-300 outline-none cursor-text"
              value={filters.productName}
              onChange={(e) => {
                setFilters((f) => ({ ...f, productName: e.target.value }));
                setCurrentPage(1);
              }}
              placeholder={t("report.searchPlaceholder")}
            />
          </div>

          <div>
            <label htmlFor="report-category" className="block text-sm font-medium text-gray-700 mb-2">
              {t("report.category")}
            </label>
            <select
              id="report-category"
              className="rounded-md w-full px-3 py-2 border border-gray-300 outline-none bg-white cursor-pointer"
              value={filters.categoryId}
              onChange={(e) => {
                setFilters((f) => ({ ...f, categoryId: e.target.value }));
                setCurrentPage(1);
              }}
            >
              <option value="">{t("report.all")}</option>
              {sortedCategories.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name ?? `#${c.id}`}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between">
          <p className="text-sm text-gray-600">{t("report.showingResults", "Showing " + filteredTableRows.length + " result(s)", filteredTableRows.length)}</p>
          <button
            type="button"
            className="px-3 py-2 rounded-md border border-gray-300 bg-white text-sm cursor-pointer"
            onClick={() => {
              setFilters({ productName: "", categoryId: "" });
              setCurrentPage(1);
            }}
          >
            {t("report.reset")}
          </button>
        </div>

        {missingCenters ? (
          <div className="mt-4 rounded-md border border-yellow-200 bg-yellow-50 px-3 py-2 text-sm text-yellow-800">
            {t("report.noCenters")}
          </div>
        ) : null}
      </div>

      <div className="bg-white border border-gray-200 rounded-lg overflow-x-auto">
        {loading ? (
          <LoadingSpinner label={t("report.loading")} />
        ) : (
          <>
            <table className="min-w-full text-sm text-gray-700">
              <thead className="bg-gradient-to-r bg-green-900 text-white">
                <tr>
                  <th className="text-left px-4 py-3 border-b border-white/15 font-semibold whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <span>{t("report.product")}</span>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          className={`px-2 py-1 rounded text-sm ${
                            productSortOrder === "asc" ? "bg-green-600 text-white" : "bg-white/20 text-white"
                          }`}
                          onClick={() => setProductSortOrder("asc")}
                          title={t("report.sortAsc")}
                        >
                          <ArrowUp size={14} className="inline" />
                        </button>
                        <button
                          type="button"
                          className={`px-2 py-1 rounded text-sm ${
                            productSortOrder === "desc" ? "bg-green-600 text-white" : "bg-white/20 text-white"
                          }`}
                          onClick={() => setProductSortOrder("desc")}
                          title={t("report.sortDesc")}
                        >
                          <ArrowDown size={14} className="inline" />
                        </button>
                        <button
                          type="button"
                          className={`px-2 py-1 rounded text-sm ${
                            productSortOrder === "none" ? "bg-green-600 text-white" : "bg-white/20 text-white"
                          }`}
                          onClick={() => setProductSortOrder("none")}
                          title={t("report.defaultSort")}
                        >
                          –
                        </button>
                      </div>
                    </div>
                  </th>
                  <th className="text-left px-4 py-3 border-b border-white/15 font-semibold whitespace-nowrap">{t("report.dambulla")} ({selectedDate || "-"})</th>
                  <th className="text-left px-4 py-3 border-b border-white/15 font-semibold whitespace-nowrap">{t("report.tambuttegama")} ({selectedDate || "-"})</th>
                  <th className="text-left px-4 py-3 border-b border-white/15 font-semibold whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <span>{getDifferenceHeader()}</span>
                      <select
                        className="rounded-md border border-white/30 bg-white/90 px-2 py-1 text-sm text-gray-900 cursor-pointer"
                        value={differenceMode}
                        onChange={(e) => setDifferenceMode(e.target.value)}
                        aria-label={t("report.selectDiffDirection")}
                      >
                        <option value="D_MINUS_T">D-T</option>
                        <option value="T_MINUS_D">T-D</option>
                      </select>
                    </div>
                  </th>
                  <th className="text-left px-4 py-3 border-b border-white/15 font-semibold whitespace-nowrap">{t("report.predictedD", `Predicted ${tomorrowDate || "tomorrow"} (D)`, tomorrowDate || t("report.tomorrow"))}</th>
                  <th className="text-left px-4 py-3 border-b border-white/15 font-semibold whitespace-nowrap">{t("report.predictedT", `Predicted ${tomorrowDate || "tomorrow"} (T)`, tomorrowDate || t("report.tomorrow"))}</th>
                  <th className="text-left px-4 py-3 border-b border-white/15 font-semibold whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <span>{t("report.predDiff")}</span>
                      <select
                        className="rounded-md border border-white/30 bg-white/90 px-2 py-1 text-sm text-gray-900 cursor-pointer"
                        value={predDifferenceMode}
                        onChange={(e) => setPredDifferenceMode(e.target.value)}
                        aria-label={t("report.selectPredDiffDirection")}
                      >
                        <option value="D_MINUS_T">D-T</option>
                        <option value="T_MINUS_D">T-D</option>
                      </select>
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody className="text-gray-700">
                {filteredTableRows.length === 0 ? (
                  <tr>
                    <td className="px-4 py-6 text-gray-600 bg-gray-50" colSpan={7}>
                      {t("report.noPrices")}
                    </td>
                  </tr>
                ) : (
                  pagedTableRows.map((r, idx) => {
                    const higherTodaySide = getHigherTodaySide(r.dToday, r.tToday);
                    const higherPredictedSide = getHigherPredictedSide(r.dPred, r.tPred);
                    const diffDT = getDifferenceByMode(r.dToday, r.tToday);
                    const predDiffDT = getPredDifferenceByMode(r.dPred, r.tPred);

                    let dTodayIndicator = null;
                    if (higherTodaySide === "D") {
                      dTodayIndicator = <ArrowUp className="text-green-600" size={18} aria-label={t("report.higherThanTambuttegama")} />;
                    } else if (higherTodaySide === "T") {
                      dTodayIndicator = <ArrowDown className="text-red-600" size={18} aria-label={t("report.lowerThanTambuttegama")} />;
                    }

                    let tTodayIndicator = null;
                    if (higherTodaySide === "T") {
                      tTodayIndicator = <ArrowUp className="text-green-600" size={18} aria-label={t("report.higherThanDambulla")} />;
                    } else if (higherTodaySide === "D") {
                      tTodayIndicator = <ArrowDown className="text-red-600" size={18} aria-label={t("report.lowerThanDambulla")} />;
                    }

                    let dPredIndicator = null;
                    if (higherPredictedSide === "D") {
                      dPredIndicator = <ArrowUp className="text-green-600" size={18} aria-label={t("report.higherPredictedThanTambuttegama")} />;
                    } else if (higherPredictedSide === "T") {
                      dPredIndicator = <ArrowDown className="text-red-600" size={18} aria-label={t("report.lowerPredictedThanTambuttegama")} />;
                    }

                    let tPredIndicator = null;
                    if (higherPredictedSide === "T") {
                      tPredIndicator = <ArrowUp className="text-green-600" size={18} aria-label={t("report.higherPredictedThanDambulla")} />;
                    } else if (higherPredictedSide === "D") {
                      tPredIndicator = <ArrowDown className="text-red-600" size={18} aria-label={t("report.lowerPredictedThanDambulla")} />;
                    }

                    return (
                      <tr
                        key={r.productId}
                        className={`${idx % 2 === 0 ? "bg-white" : "bg-gray-50"} hover:bg-green-50`}
                      >
                        <td className="px-4 py-3 border-b border-gray-100 font-medium text-gray-900">{r.name}</td>
                        <td className="px-4 py-3 border-b border-gray-100 whitespace-nowrap">
                          <span className="inline-flex items-center gap-2">
                            <span>{formatPrice(r.dToday)}</span>
                            {dTodayIndicator}
                          </span>
                        </td>
                        <td className="px-4 py-3 border-b border-gray-100 whitespace-nowrap">
                          <span className="inline-flex items-center gap-2">
                            <span>{formatPrice(r.tToday)}</span>
                            {tTodayIndicator}
                          </span>
                        </td>
                        <td className="px-4 py-3 border-b border-gray-100 whitespace-nowrap">
                          {renderSignedDiff(diffDT)}
                        </td>
                        <td className="px-4 py-3 border-b border-gray-100 whitespace-nowrap">
                          <span className="inline-flex items-center gap-2">
                            <span>{formatPrice(r.dPred)}</span>
                            {dPredIndicator}
                          </span>
                        </td>
                        <td className="px-4 py-3 border-b border-gray-100 whitespace-nowrap">
                          <span className="inline-flex items-center gap-2">
                            <span>{formatPrice(r.tPred)}</span>
                            {tPredIndicator}
                          </span>
                        </td>
                        <td className="px-4 py-3 border-b border-gray-100 whitespace-nowrap">
                          {predDiffDT === null ? (
                            <span>-</span>
                          ) : (
                            (() => {
                              const badge = predConfidenceBadge(r.predCount);
                              const signed = (predDiffDT > 0 ? "+" : predDiffDT < 0 ? "-" : "") + formatPrice(Math.abs(predDiffDT));
                              const textCls = predDiffDT > 0 ? "text-green-700" : predDiffDT < 0 ? "text-red-700" : "text-gray-700";
                              return (
                                <span className="inline-flex items-center gap-3">
                                  <span className={textCls}>{signed}</span>
                                  <span className={`${badge.className} text-xs font-medium px-2 py-0.5 rounded-full`}>{badge.label}</span>
                                </span>
                              );
                            })()
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>

            {filteredTableRows.length > 0 ? (
              <div className="flex items-center justify-between px-4 py-3 border-t bg-green-50 text-gray-700">
                <div className="text-sm">
                  {t("report.pageOf", `Page ${currentPage} / ${totalPages}`, currentPage, totalPages)}
                </div>
                <div className="flex items-center gap-3">
                  <label htmlFor="report-rows" className="text-sm">
                    {t("report.rows")}
                  </label>
                  <select
                    id="report-rows"
                    className="rounded-md border border-gray-300 bg-white px-2 py-1 text-sm cursor-pointer"
                    value={String(pageSize)}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setCurrentPage(1);
                    }}
                  >
                    <option value="5">5</option>
                    <option value="10">10</option>
                    <option value="20">20</option>
                    <option value="50">50</option>
                  </select>

                  <button
                    type="button"
                    className="px-3 py-1 rounded-md border border-gray-300 bg-white cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  >
                    {t("report.prev")}
                  </button>
                  <button
                    type="button"
                    className="px-3 py-1 rounded-md border border-gray-300 bg-white cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  >
                    {t("report.next")}
                  </button>
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

export default Report;