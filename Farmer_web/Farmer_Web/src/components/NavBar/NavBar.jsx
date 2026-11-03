import { Menu, Phone, X } from "lucide-react";
import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import logo from "../../assets/logo.png";
import { SUPPORTED_LANGUAGES, useLanguage } from "../../context/LanguageContext.jsx";

const NAV_LINKS = [
  { key: "home", to: "/" },
  { key: "about", to: "/aboutus" },
  { key: "marketPrice", to: "/marketprice" },
  { key: "report", to: "/report" },
  { key: "analytics", to: "/analytics" },
  { key: "faq", to: "/faq" },
  { key: "contact", to: "/contact" },
];

function NavBar() {
  const [isOpen, setIsOpen] = useState(false);
  const { language, setLanguage, t } = useLanguage();

  return (
    <nav className="bg-gray-900 text-white shadow-md sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-6 py-4 flex justify-between items-center">

        {/* Logo */}
        <Link to="/" className="flex items-center">
          <img src={logo} alt="Logo" className="w-24 h-12 object-contain" />
        </Link>

        {/* Desktop Menu */}
        <div className="hidden md:flex items-center space-x-8 font-medium text-white">
          {NAV_LINKS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className="group relative transition duration-300 pb-1"
            >
              {({ isActive }) => (
                <>
                  <span className={isActive ? "text-green-400" : "text-white group-hover:text-green-400"}>
                    {t(`nav.${item.key}`)}
                  </span>
                  <span
                    className={
                      "absolute left-0 -bottom-1 h-0.5 bg-yellow-400 transition-all " +
                      (isActive ? "w-full" : "w-0 group-hover:w-full")
                    }
                  />
                </>
              )}
            </NavLink>
          ))}
        </div>

        <div className="hidden lg:flex items-center gap-3">
          <label className="sr-only" htmlFor="language-select-desktop">
            {t("nav.language")}
          </label>
          <select
            id="language-select-desktop"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="rounded-full border border-gray-700 bg-gray-800 px-4 py-2 text-sm text-white outline-none transition focus:border-green-400"
          >
            {SUPPORTED_LANGUAGES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>

          {/* Call Section */}
          <div className="flex items-center space-x-3 bg-gray-800 px-3 py-1 rounded-full shadow-inner">
            <div className="bg-green-600 p-2 rounded-full">
              <Phone className="w-4 h-4 text-white" />
            </div>
            <div className="text-white font-medium text-sm">
              {t("nav.call")}: 653 77 19 00 / 658 02 55 84
            </div>
          </div>
        </div>

        {/* Mobile Button */}
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="md:hidden text-gray-300 hover:text-green-400 transition"
        >
          {isOpen ? <X size={28} /> : <Menu size={28} />}
        </button>
      </div>

      {/* Mobile Menu */}
      {isOpen && (
        <div className="md:hidden bg-gray-800 text-white shadow-md px-6 py-4 space-y-4 transition duration-300">
          <label className="block text-sm text-gray-300" htmlFor="language-select-mobile">
            {t("nav.language")}
          </label>
          <select
            id="language-select-mobile"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="w-full rounded-2xl border border-gray-700 bg-gray-900 px-4 py-3 text-sm text-white outline-none"
          >
            {SUPPORTED_LANGUAGES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>

          {NAV_LINKS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              onClick={() => setIsOpen(false)}
              className={({ isActive }) =>
                "block transition " +
                (isActive
                  ? "text-green-400 font-semibold border-l-2 border-yellow-400 pl-3"
                  : "text-white hover:text-green-400")
              }
            >
              {t(`nav.${item.key}`)}
            </NavLink>
          ))}
        </div>
      )}
    </nav>
  );
}

export default NavBar;