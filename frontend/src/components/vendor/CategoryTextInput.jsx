import { useState, useEffect, useRef } from "react";
import { categoryAPI } from "../../services/apis/index";

/**
 * CategoryTextInput
 * Free-text category input that:
 *  1. Debounces 350ms and calls /api/categories/suggest?q=...
 *  2. Shows matching leaf categories in a dropdown
 *  3. If a NON-LEAF category name matches, expands to show ALL leaf descendants
 *  4. Shows spell-correction banner ("Did you mean: Electronics?")
 *  5. Shows AI auto-detect hint based on keywords
 */
export function CategoryTextInput({ categories, value, onChange, onCategorySelect }) {
  const [typed, setTyped]               = useState("");
  const [suggestions, setSuggestions]   = useState([]);
  const [correction, setCorrection]     = useState(null);
  const [autoHint, setAutoHint]         = useState(null);
  const [showDropdown, setShowDropdown] = useState(false);
  const [loading, setLoading]           = useState(false);
  const debounceRef = useRef(null);
  const wrapRef     = useRef(null);

  useEffect(() => { if (!value) setTyped(""); }, [value]);

  useEffect(() => {
    if (value && categories.length) {
      const found = categories.find(c => c._id === value);
      if (found && typed !== found.name) setTyped(found.name);
    }
  }, [value, categories]);

  useEffect(() => {
    const handler = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setShowDropdown(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  /** Recursively collect all leaf descendants of a given parentId */
  const getLeafDescendants = (parentId) => {
    const children = categories.filter(
      c => c.parentCategory?.toString() === parentId?.toString()
    );
    const leaves = [];
    for (const child of children) {
      if (child.isLeaf) leaves.push(child);
      else leaves.push(...getLeafDescendants(child._id));
    }
    return leaves;
  };

  /**
   * Build suggestion list from a typed string.
   * - Direct leaf matches come first
   * - Non-leaf matches are expanded to their leaf descendants (labelled "under X")
   */
  const buildLocalSuggestions = (q) => {
    const lower = q.toLowerCase().trim();
    if (!lower) {
      // No query — return all leaf categories (up to 50 for browsing)
      return categories
        .filter((c) => c.isLeaf)
        .slice(0, 50);
    }
    const directLeaf   = [];
    const expandedLeaf = [];
    const seen = new Set();

    for (const cat of categories) {
      if (!cat.name.toLowerCase().includes(lower)) continue;

      if (cat.isLeaf) {
        const key = cat._id?.toString();
        if (!seen.has(key)) { directLeaf.push(cat); seen.add(key); }
      } else {
        const leaves = getLeafDescendants(cat._id);
        for (const leaf of leaves) {
          const key = leaf._id?.toString();
          if (!seen.has(key)) {
            expandedLeaf.push({ ...leaf, _expandedFrom: cat.name });
            seen.add(key);
          }
        }
      }
    }

    return [...directLeaf, ...expandedLeaf].slice(0, 20);
  };

  const handleTyping = (e) => {
    const val = e.target.value;
    setTyped(val);
    setCorrection(null);
    setAutoHint(null);
    if (value) onChange("");

    // Show all categories when input is cleared
    if (!val.trim()) {
      const all = buildLocalSuggestions("");
      setSuggestions(all);
      setShowDropdown(all.length > 0);
      return;
    }

    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const res  = await categoryAPI.suggest(val.trim(), "", "");
        const data = res.data?.data || {};
        let matched = [];

        if (data.dbMatch) {
          const matchedCat = categories.find(
            c => c._id?.toString() === data.dbMatch.categoryId?.toString()
          );
          if (matchedCat) {
            if (matchedCat.isLeaf) {
              matched.push({ ...matchedCat, confidence: data.dbMatch.confidence });
            } else {
              const leaves = getLeafDescendants(matchedCat._id);
              leaves.forEach(leaf => matched.push({
                ...leaf, confidence: data.dbMatch.confidence, _expandedFrom: matchedCat.name,
              }));
            }
          }
          if (data.dbMatch.correction) setCorrection({ from: val.trim(), to: data.dbMatch.correction });
        }

        const local = buildLocalSuggestions(val);
        const existingIds = new Set(matched.map(m => m._id?.toString()));
        matched = [...matched, ...local.filter(m => !existingIds.has(m._id?.toString()))].slice(0, 20);

        setSuggestions(matched);
        setShowDropdown(matched.length > 0);
        if (data.autoHint) setAutoHint(data.autoHint);
      } catch {
        const local = buildLocalSuggestions(val);
        setSuggestions(local);
        setShowDropdown(local.length > 0);
      } finally {
        setLoading(false);
      }
    }, 350);
  };

  const selectCategory = (cat) => {
    setTyped(cat.name);
    onChange(cat._id);
    if (onCategorySelect) onCategorySelect(cat);
    setSuggestions([]);
    setShowDropdown(false);
    setCorrection(null);
    setAutoHint(null);
  };

  const acceptCorrection = () => {
    if (!correction) return;
    const correctedCat = categories.find(c => c.name.toLowerCase() === correction.to.toLowerCase());
    if (correctedCat) selectCategory(correctedCat);
    else { setTyped(correction.to); setCorrection(null); }
  };

  const isValid = !!value;

  return (
    <div ref={wrapRef} className="relative">
      <div className="relative">
        <input
          type="text"
          value={typed}
          onChange={handleTyping}
          onFocus={() => {
            if (suggestions.length > 0) { setShowDropdown(true); return; }
            // On focus with no query — show all available categories
            if (!typed.trim() && categories.length > 0) {
              const all = buildLocalSuggestions("");
              setSuggestions(all);
              setShowDropdown(all.length > 0);
            }
          }}
          placeholder="Type category name e.g. Electronics, Clothing…"
          autoComplete="off"
          className={`w-full rounded-xl border-2 px-4 py-3 pr-10 text-sm text-ink-900
            placeholder:text-ink-300 focus:outline-none transition-all duration-200
            ${isValid
              ? "border-emerald-400 bg-emerald-50/40 focus:border-emerald-500"
              : "border-ink-200 bg-white focus:border-ink-900 focus:ring-4 focus:ring-ink-900/5 hover:border-ink-300"
            }`}
        />
        <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1">
          {loading && (
            <svg className="animate-spin w-4 h-4 text-ink-400" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3"/>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
            </svg>
          )}
          {isValid && !loading && (
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
              <circle cx="9" cy="9" r="9" fill="#10b981"/>
              <path d="M5.5 9l2.5 2.5L12.5 6" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          )}
        </div>
      </div>

      {correction && (
        <div className="mt-2 flex items-center gap-2 px-3 py-2.5 rounded-xl border-2 border-amber-300 bg-amber-50">
          <span className="text-lg">⚠️</span>
          <span className="text-xs text-amber-800 flex-1">
            Did you mean <strong className="font-bold">"{correction.to}"</strong>?
          </span>
          <button type="button" onClick={acceptCorrection}
            className="text-xs font-bold px-3 py-1.5 rounded-lg bg-amber-500 text-white hover:bg-amber-600 transition-colors active:scale-95">
            Use it ✓
          </button>
          <button type="button" onClick={() => setCorrection(null)}
            className="text-xs text-amber-500 hover:text-amber-800 font-bold px-1">✕</button>
        </div>
      )}

      {autoHint && !isValid && !correction && (
        <div className="mt-2 flex items-center gap-2 px-3 py-2.5 rounded-xl border border-blue-200 bg-blue-50">
          <span className="text-lg">🤖</span>
          <span className="text-xs text-blue-700 flex-1">
            Auto-detected: <strong className="font-bold">{autoHint}</strong>
          </span>
          <button type="button"
            onClick={() => {
              const c = categories.find(x => x.name.toLowerCase().includes(autoHint.toLowerCase()));
              if (c) selectCategory(c);
            }}
            className="text-xs font-bold px-3 py-1.5 rounded-lg bg-blue-500 text-white hover:bg-blue-600 transition-colors active:scale-95">
            Apply
          </button>
        </div>
      )}

      {showDropdown && suggestions.length > 0 && (
        <div className="absolute z-50 mt-1.5 w-full rounded-2xl border-2 border-ink-200 bg-white shadow-2xl overflow-hidden">
          <div className="px-3 py-2 border-b border-ink-100 bg-ink-50 flex items-center justify-between">
            <p className="text-[11px] font-semibold text-ink-400 uppercase tracking-wider">
              {typed.trim() ? "Matching Categories" : `All Categories (${suggestions.length})`}
            </p>
            {typed.trim() && <p className="text-[10px] text-ink-300">Type to filter</p>}
          </div>
          <div className="max-h-64 overflow-y-auto">
            {suggestions.map((cat) => (
              <button
                key={cat._id}
                type="button"
                onClick={() => selectCategory(cat)}
                className="w-full px-4 py-3 text-left flex items-center justify-between hover:bg-brand-50 transition-colors border-b border-ink-50 last:border-b-0 group"
              >
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-ink-900 group-hover:text-brand-700">{cat.name}</span>
                    <span className="text-[10px] text-emerald-600 font-bold px-1.5 py-0.5 rounded-full bg-emerald-50">✓ Selectable</span>
                  </div>
                  {cat._expandedFrom && (
                    <span className="text-[10px] text-ink-400">
                      under <span className="font-semibold text-ink-500">{cat._expandedFrom}</span>
                    </span>
                  )}
                </div>
                {cat.confidence && (
                  <span className="text-[10px] text-ink-400 shrink-0">{cat.confidence}% match</span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {typed.length > 2 && !loading && suggestions.length === 0 && !isValid && (
        <p className="text-[11px] text-ink-400 mt-1.5">
          No categories found. Ask your admin to add this category first.
        </p>
      )}
    </div>
  );
}
