import PropTypes from "prop-types";
import { useEffect, useMemo, useState } from "react";
import marketImage from "../../assets/market.webp";
import LoadingSpinner from "../../components/Loading/LoadingSpinner";
import { useLanguage } from "../../context/LanguageContext.jsx";
import { fuzzyFilterAndSort } from "../../utils/fuzzySearch";
import {
  translateText,
  translateValueDeep,
} from "../../utils/googleTranslate.js";
import { highlightMatchedText } from "../../utils/highlightMatch";

const API_BASE_URL =
  import.meta.env?.VITE_API_BASE_URL || "http://localhost:8000";

/* ---------------------------------------------------------
   Helpers
--------------------------------------------------------- */

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function formatLKR(value) {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return "—";
  }

  return `LKR ${number.toFixed(2)}`;
}

function todayISODate() {
  return new Date().toISOString().split("T")[0];
}

function toTime(value) {
  const time = Date.parse(value);

  return Number.isFinite(time) ? time : -Infinity;
}

function isTrueFlag(value) {
  if (value === true) return true;

  if (value === false || value == null) {
    return false;
  }

  if (value === 1 || value === "1") {
    return true;
  }

  if (typeof value === "string") {
    return value.trim().toLowerCase() === "true";
  }

  return false;
}

function isVerifiedMarketPriceRow(row) {
  /*
   * Backend normally uses `verify`.
   *
   * Fallbacks:
   * - status
   * - isVerify
   */

  const flag = row?.verify ?? row?.status ?? row?.isVerify;

  return isTrueFlag(flag);
}

/* ---------------------------------------------------------
   Product Price Card
--------------------------------------------------------- */

function ProductPriceCard({
  product,
  latestPrice,
  searchQuery,
}) {
  const { t } = useLanguage();

  const imageUrl = product?.imageURL;

  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
      {/* Product Image */}
      <div className="h-40 w-full bg-gray-100">
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={product?.name || t("common.noImage")}
            className="h-full w-full object-cover"
            loading="lazy"
          />
        ) : (
          <div className="h-full w-full flex items-center justify-center text-gray-500 text-sm">
            {t("common.noImage")}
          </div>
        )}
      </div>

      {/* Product Details */}
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          {/* Product Name */}
          <div>
            <h3 className="text-base font-semibold text-gray-900">
              {highlightMatchedText(
                product?.name ?? "Unnamed product",
                searchQuery
              )}
            </h3>

            <p className="text-xs text-gray-500 mt-1">
              {t("market.unit")} {product?.unit ?? "—"}
            </p>
          </div>

          {/* Price */}
          <div className="text-right">
            <p className="text-xs text-gray-500">
              {t("market.latestPrice")}
            </p>

            <p className="text-lg font-bold text-green-700">
              {formatLKR(latestPrice?.price)}
            </p>
          </div>
        </div>

        {/* Market Information */}
        {latestPrice ? (
          <div className="mt-3 text-sm text-gray-700 space-y-1">
            <p>
              <span className="text-gray-500">
                {t("market.market")}
              </span>{" "}
              {latestPrice?.Economic_Center_Location?.name || "—"}
            </p>

            <p>
              <span className="text-gray-500">
                {t("market.date")}
              </span>{" "}
              {latestPrice?.date || "—"}
            </p>
          </div>
        ) : (
          <p className="mt-3 text-sm text-gray-500">
            {t("market.noSelectedDate")}
          </p>
        )}
      </div>
    </div>
  );
}

ProductPriceCard.propTypes = {
  product: PropTypes.object,
  latestPrice: PropTypes.object,
  searchQuery: PropTypes.string,
};

/* ---------------------------------------------------------
   Skeleton Card
--------------------------------------------------------- */

function SkeletonCard() {
  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm animate-pulse">
      <div className="h-40 w-full bg-gray-200" />

      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1">
            <div className="h-4 bg-gray-200 rounded w-3/4" />

            <div className="h-3 bg-gray-200 rounded w-1/2 mt-2" />
          </div>

          <div className="w-24">
            <div className="h-3 bg-gray-200 rounded w-16 ml-auto" />

            <div className="h-5 bg-gray-200 rounded w-24 mt-2 ml-auto" />
          </div>
        </div>

        <div className="mt-4 space-y-2">
          <div className="h-3 bg-gray-200 rounded w-2/3" />

          <div className="h-3 bg-gray-200 rounded w-1/2" />

          <div className="h-3 bg-gray-200 rounded w-1/3" />
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------
   Main Component
--------------------------------------------------------- */

function MarketPrice() {
  const { t, language } = useLanguage();

  /* -------------------------------------------------------
     State
  ------------------------------------------------------- */

  const [products, setProducts] = useState([]);
  const [marketPrices, setMarketPrices] = useState([]);
  const [categories, setCategories] = useState([]);
  const [economicCenters, setEconomicCenters] = useState([]);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const [selectedDate, setSelectedDate] =
    useState(todayISODate());

  const [selectedCategoryId, setSelectedCategoryId] =
    useState("");

  const [selectedEconomicCenterId, setSelectedEconomicCenterId] =
    useState("");

  const [searchQuery, setSearchQuery] = useState("");

  /* -------------------------------------------------------
     Load API Data
  ------------------------------------------------------- */

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      setIsLoading(true);
      setError(null);

      try {
        const [
          productsRes,
          pricesRes,
          categoriesRes,
          economicCentersRes,
        ] = await Promise.all([
          fetch(`${API_BASE_URL}/api/product/getAll`, {
            signal: controller.signal,
          }),

          fetch(`${API_BASE_URL}/api/market_price/getAll`, {
            signal: controller.signal,
          }),

          fetch(`${API_BASE_URL}/api/category/getAll`, {
            signal: controller.signal,
          }),

          fetch(`${API_BASE_URL}/api/economic_center/getAll`, {
            signal: controller.signal,
          }),
        ]);

        const [
          productsJson,
          pricesJson,
          categoriesJson,
          economicCentersJson,
        ] = await Promise.all([
          productsRes.json().catch(() => null),
          pricesRes.json().catch(() => null),
          categoriesRes.json().catch(() => null),
          economicCentersRes.json().catch(() => null),
        ]);

        /* -------------------------------------------------
           Check API responses
        ------------------------------------------------- */

        if (!productsRes.ok) {
          throw new Error(
            productsJson?.message ||
            productsJson?.error ||
            "Failed to load products"
          );
        }

        if (!pricesRes.ok) {
          throw new Error(
            pricesJson?.message ||
            pricesJson?.error ||
            "Failed to load market prices"
          );
        }

        if (!categoriesRes.ok) {
          throw new Error(
            categoriesJson?.message ||
            categoriesJson?.error ||
            "Failed to load categories"
          );
        }

        if (!economicCentersRes.ok) {
          throw new Error(
            economicCentersJson?.message ||
            economicCentersJson?.error ||
            "Failed to load economic centers"
          );
        }

        /* -------------------------------------------------
           Translate API data
        ------------------------------------------------- */

        const translatedProducts = await Promise.all(
          asArray(productsJson?.result).map((item) =>
            translateValueDeep(item, language)
          )
        );

        const translatedPrices = await Promise.all(
          asArray(pricesJson?.result)
            .filter(isVerifiedMarketPriceRow)
            .map((item) =>
              translateValueDeep(item, language)
            )
        );

        const translatedCategories = await Promise.all(
          asArray(categoriesJson?.result).map((item) =>
            translateValueDeep(item, language)
          )
        );

        const translatedCenters = await Promise.all(
          asArray(economicCentersJson?.result).map((item) =>
            translateValueDeep(item, language)
          )
        );

        /* -------------------------------------------------
           Set state
        ------------------------------------------------- */

        setProducts(translatedProducts);
        setMarketPrices(translatedPrices);
        setCategories(translatedCategories);
        setEconomicCenters(translatedCenters);
      } catch (e) {
        if (e?.name === "AbortError") {
          return;
        }

        console.error("MarketPrice load failed:", e);

        const rawMessage =
          e?.message || t("market.failedPrices");

        const translatedMessage = await translateText(
          rawMessage,
          language
        );

        setError(translatedMessage);
      } finally {
        setIsLoading(false);
      }
    }

    load();

    return () => {
      controller.abort();
    };
  }, [language, t]);

  /* -------------------------------------------------------
     Economic Centers

     IMPORTANT:
     We now allow ALL economic centers returned by API.
  ------------------------------------------------------- */

  const allowedEconomicCenters = useMemo(() => {
    return asArray(economicCenters);
  }, [economicCenters]);

  /* -------------------------------------------------------
     Filter Products
  ------------------------------------------------------- */

  const filteredProducts = useMemo(() => {
    const query = String(searchQuery || "").trim();

    let results = asArray(products).filter((product) => {
      if (!selectedCategoryId) {
        return true;
      }

      return (
        String(product?.category_id ?? "") ===
        String(selectedCategoryId)
      );
    });

    if (query) {
      results = fuzzyFilterAndSort(
        results,
        query,
        ["name"]
      );
    }

    return results;
  }, [
    products,
    searchQuery,
    selectedCategoryId,
  ]);

  /* -------------------------------------------------------
     Prices For Selected Date + Economic Center
  ------------------------------------------------------- */

  const pricesForSelectedDate = useMemo(() => {
    if (!selectedDate) {
      return [];
    }

    return asArray(marketPrices).filter((row) => {
      const matchesDate =
        row?.date === selectedDate;

      const matchesCenter = selectedEconomicCenterId
        ? String(
          row?.economic_center_location_id ?? ""
        ) === String(selectedEconomicCenterId)
        : true;

      return matchesDate && matchesCenter;
    });
  }, [
    marketPrices,
    selectedDate,
    selectedEconomicCenterId,
  ]);

  /* -------------------------------------------------------
     Create Product -> Price Map
  ------------------------------------------------------- */

  const priceByProductIdForDate = useMemo(() => {
    const map = new Map();

    for (const row of asArray(marketPrices)) {
      /* Date filter */
      if (
        selectedDate &&
        row?.date !== selectedDate
      ) {
        continue;
      }

      /* Economic center filter */
      if (
        selectedEconomicCenterId &&
        String(
          row?.economic_center_location_id ?? ""
        ) !== String(selectedEconomicCenterId)
      ) {
        continue;
      }

      /* Product ID */
      const productId =
        row?.product_id ??
        row?.Product?.id;

      if (productId == null) {
        continue;
      }

      const productKey = String(productId);

      const existing = map.get(productKey);

      /* First record */
      if (!existing) {
        map.set(productKey, row);
        continue;
      }

      /* Compare updated/created dates */
      const existingTime = Math.max(
        toTime(existing?.updatedAt),
        toTime(existing?.createdAt)
      );

      const nextTime = Math.max(
        toTime(row?.updatedAt),
        toTime(row?.createdAt)
      );

      if (nextTime >= existingTime) {
        map.set(productKey, row);
      }
    }

    return map;
  }, [
    marketPrices,
    selectedDate,
    selectedEconomicCenterId,
  ]);

  /* -------------------------------------------------------
     Only Products Having Price
  ------------------------------------------------------- */

  const pricedFilteredProducts = useMemo(() => {
    if (!selectedDate) {
      return [];
    }

    return asArray(filteredProducts).filter((product) => {
      return priceByProductIdForDate.has(
        String(product?.id ?? "")
      );
    });
  }, [
    filteredProducts,
    priceByProductIdForDate,
    selectedDate,
  ]);

  /* -------------------------------------------------------
     Loading
  ------------------------------------------------------- */

  if (isLoading) {
    return (
      <LoadingSpinner
        label={t("market.loading")}
      />
    );
  }

  /* -------------------------------------------------------
     Error
  ------------------------------------------------------- */

  if (error) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-10">
        <p className="mt-3 text-sm text-red-600">
          {error}
        </p>

        <p className="mt-2 text-sm text-gray-600">
          {t("market.backendHint")}{" "}
          {API_BASE_URL}.
        </p>
      </div>
    );
  }

  /* -------------------------------------------------------
     IDs
  ------------------------------------------------------- */

  const dateInputId =
    "marketprice-date";

  const categorySelectId =
    "marketprice-category";

  const economicCenterSelectId =
    "marketprice-economic-center";

  const searchInputId =
    "marketprice-search";

  /* -------------------------------------------------------
     Render
  ------------------------------------------------------- */

  return (
    <div className="w-full">

      {/* ===================================================
          Hero Section
      =================================================== */}

      <section className="relative w-full">
        <img
          src={marketImage}
          alt="Market"
          className="w-full h-[70vh] object-cover"
          loading="eager"
        />

        <div className="absolute inset-0 bg-black/40" />

        <div className="absolute inset-0 flex flex-col justify-center items-start px-6 md:px-16 text-white">
          <h1 className="text-3xl md:text-5xl font-bold mb-4">
            {t("market.title")}
          </h1>

          <p className="max-w-xl text-sm md:text-lg text-gray-200">
            {t("market.subtitle")}
          </p>
        </div>
      </section>

      {/* ===================================================
          Main Content
      =================================================== */}

      <div className="max-w-6xl mx-auto px-4 py-10">

        {/* =================================================
            Filters
        ================================================= */}

        <div className="bg-white border border-gray-200 rounded-2xl p-4 mb-6">

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">

            {/* ---------------------------------------------
                Date
            --------------------------------------------- */}

            <div>
              <label
                htmlFor={dateInputId}
                className="block text-xs font-medium text-gray-600 mb-1"
              >
                {t("market.dateLabel")}
              </label>

              <input
                id={dateInputId}
                type="date"
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-green-500 outline-none transition cursor-pointer"
                value={selectedDate}
                onChange={(e) =>
                  setSelectedDate(e.target.value)
                }
              />
            </div>

            {/* ---------------------------------------------
                Category
            --------------------------------------------- */}

            <div>
              <label
                htmlFor={categorySelectId}
                className="block text-xs font-medium text-gray-600 mb-1"
              >
                {t("market.category")}
              </label>

              <select
                id={categorySelectId}
                className="w-full px-3 py-2 border rounded-lg bg-white focus:ring-2 focus:ring-green-500 outline-none transition cursor-pointer"
                value={selectedCategoryId}
                onChange={(e) =>
                  setSelectedCategoryId(
                    e.target.value
                  )
                }
              >
                <option value="">
                  {t("market.allCategories")}
                </option>

                {asArray(categories).map((category) => (
                  <option
                    key={category.id}
                    value={category.id}
                  >
                    {category.name}
                  </option>
                ))}
              </select>
            </div>

            {/* ---------------------------------------------
                Economic Center
            --------------------------------------------- */}

            <div>
              <label
                htmlFor={economicCenterSelectId}
                className="block text-xs font-medium text-gray-600 mb-1"
              >
                {t("market.economicCenter")}
              </label>

              <select
                id={economicCenterSelectId}
                className="w-full px-3 py-2 border rounded-lg bg-white focus:ring-2 focus:ring-green-500 outline-none transition cursor-pointer"
                value={selectedEconomicCenterId}
                onChange={(e) => setSelectedEconomicCenterId(e.target.value)}
              >
                <option value="">
                  {language === "si"
                    ? "සියල්ල"
                    : language === "ta"
                      ? "அனைத்தும்"
                      : "All"}
                </option>

                {allowedEconomicCenters.map((center) => (
                  <option key={center.id} value={center.id}>
                    {center.name}
                  </option>
                ))}
              </select>
            </div>

            {/* ---------------------------------------------
                Search
            --------------------------------------------- */}

            <div>
              <label
                htmlFor={searchInputId}
                className="block text-xs font-medium text-gray-600 mb-1"
              >
                {t("market.searchLabel")}
              </label>

              <input
                id={searchInputId}
                type="text"
                placeholder={t(
                  "market.searchPlaceholder"
                )}
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-green-500 outline-none transition cursor-text"
                value={searchQuery}
                onChange={(e) =>
                  setSearchQuery(e.target.value)
                }
              />
            </div>
          </div>
        </div>

        {/* =================================================
            Results
        ================================================= */}

        {/* No prices for selected date/center */}
        {pricesForSelectedDate.length === 0 ? (
          <div className="bg-white border border-gray-200 rounded-2xl p-8 text-center">
            <p className="text-gray-500">
              {t("market.noPrices")}
            </p>
          </div>
        ) : pricedFilteredProducts.length === 0 ? (
          /* No products */
          <div className="bg-white border border-gray-200 rounded-2xl p-8 text-center">
            <p className="text-gray-500">
              {t("market.noProducts")}
            </p>
          </div>
        ) : (
          /* Product Cards */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {pricedFilteredProducts.map(
              (product) => (
                <ProductPriceCard
                  key={product.id}
                  product={product}
                  latestPrice={priceByProductIdForDate.get(
                    String(product.id)
                  )}
                  searchQuery={searchQuery}
                />
              )
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default MarketPrice;