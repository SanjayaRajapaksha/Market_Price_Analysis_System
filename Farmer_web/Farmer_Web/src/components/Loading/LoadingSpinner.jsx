
import { useLanguage } from '../../context/LanguageContext.jsx';

function LoadingSpinner({ label = "Loading..." }) {
  const { t } = useLanguage();
  const resolvedLabel = label === "Loading..." ? t('loading.label') : label;

  return (
    <div className="w-full flex flex-col items-center justify-center py-10 text-gray-700">
      <div
        className="h-10 w-10 rounded-full border-4 border-gray-200 border-t-green-700 animate-spin"
        role="status"
        aria-label={resolvedLabel}
      />
      <p className="mt-3 text-sm">{resolvedLabel}</p>
    </div>
  );
}

export default LoadingSpinner;
