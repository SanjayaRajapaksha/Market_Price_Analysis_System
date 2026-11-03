import { useLanguage } from "../../context/LanguageContext.jsx";

function Feedback() {
  const { t } = useLanguage();

  return (
    <div>{t('feedback.title')}</div>
  )
}

export default Feedback