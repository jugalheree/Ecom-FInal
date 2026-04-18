import { useEffect, useState, useRef, useCallback } from "react";
import { categoryAPI } from "../../services/apis/index";
import { useToastStore } from "../../store/toastStore";
import { Trash2, Zap, TrendingUp, TrendingDown, Info, ChevronDown, Bot, ToggleLeft, ToggleRight } from "lucide-react";
import Pagination from "../../components/ui/Pagination";
import { adminAttributeSchema, adminCategorySchema, validateWithCache } from "../../lib/validators";

const PAGE_SIZE = 15;

// ── Attribute Form (with optional AI parameter fields) ──────────────────────
function AttributeForm({ categoryId, onCreated, onClose }) {
  const showToast = useToastStore((s) => s.showToast);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    code: "", label: "", dataType: "string",
    options: "", unit: "", required: false, isFilterable: true,
    // AI parameter fields
    isAIParameter: false,
    aiIntensity: 5,
    aiLimitValue: "",
    aiInfluence: "positive",
  });
  const [fieldErrors, setFieldErrors] = useState({});

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm(f => ({ ...f, [name]: type === "checkbox" ? checked : value }));
    setFieldErrors((prev) => ({ ...prev, [name]: undefined }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validation = validateWithCache(adminAttributeSchema, form);
    if (!validation.success) {
      setFieldErrors(validation.errors || {});
      showToast({ message: "Please fix the highlighted attribute fields", type: "error" });
      return;
    }

    const payload = {
      code: form.code.toLowerCase().replace(/\s+/g, "_"),
      label: form.label,
      dataType: form.dataType,
      unit: form.unit || undefined,
      required: form.required,
      isFilterable: form.isFilterable,
      options: form.dataType === "enum" ? form.options.split(",").map(s => s.trim()).filter(Boolean) : [],
      isAIParameter: form.isAIParameter,
      ...(form.isAIParameter && {
        aiIntensity:  Number(form.aiIntensity),
        aiLimitValue: Number(form.aiLimitValue),
        aiInfluence:  form.aiInfluence,
      }),
    };

    setSaving(true);
    try {
      await categoryAPI.createAttribute(categoryId, payload);
      showToast({ message: "Attribute created!", type: "success" });
      onCreated();
      onClose();
    } catch (err) {
      showToast({ message: err?.response?.data?.message || "Failed to create attribute", type: "error" });
    } finally { setSaving(false); }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 mt-4 p-4 bg-sand-50 rounded-xl border border-ink-200">
      <p className="text-xs font-bold uppercase tracking-wider text-ink-500">New Attribute</p>

      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-ink-700 mb-1">Attribute Code *</label>
          <input name="code" value={form.code} onChange={handleChange}
            placeholder="e.g. size, color, brand" className="input-base text-sm" />
          {fieldErrors.code?.[0] && <p className="mt-1 text-xs text-red-500">{fieldErrors.code[0]}</p>}
        </div>
        <div>
          <label className="block text-xs font-semibold text-ink-700 mb-1">Display Label *</label>
          <input name="label" value={form.label} onChange={handleChange}
            placeholder="e.g. Size, Color, Brand" className="input-base text-sm" />
          {fieldErrors.label?.[0] && <p className="mt-1 text-xs text-red-500">{fieldErrors.label[0]}</p>}
        </div>
        <div>
          <label className="block text-xs font-semibold text-ink-700 mb-1">Data Type *</label>
          <select name="dataType" value={form.dataType} onChange={handleChange} className="input-base text-sm">
            <option value="string">Text</option>
            <option value="number">Number</option>
            <option value="boolean">Yes/No</option>
            <option value="enum">Options (dropdown)</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-ink-700 mb-1">Unit <span className="text-ink-400 font-normal">(optional)</span></label>
          <input name="unit" value={form.unit} onChange={handleChange}
            placeholder="e.g. kg, cm, GB" className="input-base text-sm" />
        </div>
        {form.dataType === "enum" && (
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-ink-700 mb-1">Options * <span className="text-ink-400 font-normal">(comma-separated)</span></label>
            <input name="options" value={form.options} onChange={handleChange}
              placeholder="Small, Medium, Large, XL" className="input-base text-sm" />
            {fieldErrors.options?.[0] && <p className="mt-1 text-xs text-red-500">{fieldErrors.options[0]}</p>}
          </div>
        )}
        <div className="flex items-center gap-4 sm:col-span-2">
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" name="required" checked={form.required} onChange={handleChange} className="rounded" />
            <span className="text-sm font-medium text-ink-700">Required field</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" name="isFilterable" checked={form.isFilterable} onChange={handleChange} className="rounded" />
            <span className="text-sm font-medium text-ink-700">Show as filter</span>
          </label>
        </div>
      </div>

      {/* ── AI Parameter Toggle ─────────────────────────────────────── */}
      <div className="border border-brand-200 rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setForm(f => ({ ...f, isAIParameter: !f.isAIParameter }))}
          className={`w-full flex items-center justify-between px-4 py-3 text-sm font-semibold transition-colors ${
            form.isAIParameter
              ? "bg-brand-600 text-white"
              : "bg-brand-50 text-brand-700 hover:bg-brand-100"
          }`}
        >
          <span className="flex items-center gap-2">
            <Bot size={15} />
            Use as AI Scoring Parameter
          </span>
          {form.isAIParameter
            ? <ToggleRight size={20} className="text-white" />
            : <ToggleLeft size={20} className="text-brand-400" />
          }
        </button>

        {form.isAIParameter && (
          <div className="p-4 bg-gradient-to-br from-brand-50/60 to-white grid sm:grid-cols-2 gap-3">
            <p className="sm:col-span-2 text-[11px] text-brand-700 bg-brand-50 border border-brand-200 rounded-lg px-3 py-2">
              <strong>Note:</strong> Requires Number data type. Vendor fills a value; AI compares it against your limit to give a score out of 5. Optional — vendors are not forced to fill AI parameters.
            </p>

            <div>
              <label className="block text-xs font-semibold text-ink-700 mb-1">
                Limit Value (Max/Benchmark) *
              </label>
              <input
                type="number" name="aiLimitValue" value={form.aiLimitValue}
                onChange={handleChange} placeholder="e.g. 100, 5000, 64"
                className="input-base text-sm"
                min="0.01" step="any"
              />
              {fieldErrors.aiLimitValue?.[0] && <p className="mt-1 text-xs text-red-500">{fieldErrors.aiLimitValue[0]}</p>}
              <p className="text-[10px] text-ink-400 mt-1">Vendor value is compared against this benchmark</p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-700 mb-1">
                Intensity Weight: <span className="text-brand-600 font-bold">{form.aiIntensity}</span>/10
              </label>
              <input
                type="range" name="aiIntensity" min="1" max="10"
                value={form.aiIntensity} onChange={handleChange}
                className="w-full accent-brand-500 mt-2"
              />
              <div className="flex justify-between text-[10px] text-ink-400 mt-1">
                <span>Low importance</span>
                <span>High importance</span>
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-ink-700 mb-2">Rating Influence</label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setForm(f => ({ ...f, aiInfluence: "positive" }))}
                  className={`flex-1 py-2 px-3 rounded-xl border text-sm font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    form.aiInfluence === "positive"
                      ? "bg-green-100 text-green-700 border-green-400"
                      : "bg-white text-ink-500 border-ink-200 hover:border-green-200"
                  }`}
                >
                  <TrendingUp size={15} /> Positive — higher value = better score
                </button>
                <button
                  type="button"
                  onClick={() => setForm(f => ({ ...f, aiInfluence: "negative" }))}
                  className={`flex-1 py-2 px-3 rounded-xl border text-sm font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    form.aiInfluence === "negative"
                      ? "bg-red-100 text-red-700 border-red-400"
                      : "bg-white text-ink-500 border-ink-200 hover:border-red-200"
                  }`}
                >
                  <TrendingDown size={15} /> Negative — lower value = better score
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="flex gap-2">
        <button type="submit" disabled={saving} className="btn-primary text-sm px-4 py-2">
          {saving ? "Saving..." : "Add Attribute"}
        </button>
        <button type="button" onClick={onClose} className="px-4 py-2 text-sm rounded-xl border border-ink-200 text-ink-600 hover:bg-ink-50">
          Cancel
        </button>
      </div>
    </form>
  );
}

// ── Edit AI Parameter inline (for existing attributes) ──────────────────────
function AIParameterEditor({ attr, onSaved }) {
  const showToast = useToastStore((s) => s.showToast);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    isAIParameter: attr.isAIParameter || false,
    aiIntensity:   attr.aiIntensity  || 5,
    aiLimitValue:  attr.aiLimitValue || "",
    aiInfluence:   attr.aiInfluence  || "positive",
  });

  const handleSave = async () => {
    if (form.isAIParameter && attr.dataType !== "number") {
      showToast({ message: "Only Number attributes can be AI parameters", type: "error" }); return;
    }
    if (form.isAIParameter && (!form.aiLimitValue || Number(form.aiLimitValue) <= 0)) {
      showToast({ message: "Set a positive limit value", type: "error" }); return;
    }
    setSaving(true);
    try {
      await categoryAPI.updateAttribute(attr._id, {
        isAIParameter: form.isAIParameter,
        aiIntensity:   Number(form.aiIntensity),
        aiLimitValue:  form.isAIParameter ? Number(form.aiLimitValue) : null,
        aiInfluence:   form.aiInfluence,
      });
      showToast({ message: "Attribute updated!", type: "success" });
      onSaved();
    } catch (err) {
      showToast({ message: err?.response?.data?.message || "Failed to update", type: "error" });
    } finally { setSaving(false); }
  };

  return (
    <div className="mt-2 pt-2 border-t border-ink-100 space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-ink-500">AI Parameter</span>
        <button
          type="button"
          onClick={() => setForm(f => ({ ...f, isAIParameter: !f.isAIParameter }))}
          className={`flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded-lg transition-colors ${
            form.isAIParameter ? "bg-brand-600 text-white" : "bg-ink-100 text-ink-500"
          }`}
        >
          <Bot size={11} />
          {form.isAIParameter ? "ON" : "OFF"}
        </button>
      </div>

      {form.isAIParameter && (
        <div className="space-y-2">
          {attr.dataType !== "number" && (
            <p className="text-[10px] text-red-600 bg-red-50 px-2 py-1 rounded">
              ⚠ Only Number type attributes can be AI parameters
            </p>
          )}
          {attr.dataType === "number" && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-ink-500 font-semibold">Limit Value</label>
                  <input
                    type="number" value={form.aiLimitValue} min="0.01" step="any"
                    onChange={e => setForm(f => ({ ...f, aiLimitValue: e.target.value }))}
                    className="input-base text-xs py-1.5 mt-0.5" placeholder="e.g. 100"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-ink-500 font-semibold">Intensity: {form.aiIntensity}/10</label>
                  <input
                    type="range" min="1" max="10" value={form.aiIntensity}
                    onChange={e => setForm(f => ({ ...f, aiIntensity: e.target.value }))}
                    className="w-full accent-brand-500 mt-2"
                  />
                </div>
              </div>
              <div className="flex gap-1.5">
                {["positive", "negative"].map(inf => (
                  <button
                    key={inf} type="button"
                    onClick={() => setForm(f => ({ ...f, aiInfluence: inf }))}
                    className={`flex-1 py-1 text-[10px] font-bold rounded-lg border transition-all flex items-center justify-center gap-1 ${
                      form.aiInfluence === inf
                        ? inf === "positive" ? "bg-green-100 border-green-400 text-green-700" : "bg-red-100 border-red-400 text-red-700"
                        : "bg-white border-ink-200 text-ink-400"
                    }`}
                  >
                    {inf === "positive" ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
                    {inf}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      <button
        type="button" onClick={handleSave} disabled={saving}
        className="w-full py-1.5 text-xs font-semibold rounded-lg bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-50 transition-colors"
      >
        {saving ? "Saving..." : "Save Changes"}
      </button>
    </div>
  );
}

// ── Category Row ────────────────────────────────────────────────────────────
function CategoryRow({ cat, subCategories, allCategories, onRefresh, isNested = false }) {
  const [expanded, setExpanded]           = useState(false);
  const [showAttrForm, setShowAttrForm]   = useState(false);
  const [attributes, setAttributes]       = useState([]);
  const [loadingExtras, setLoadingExtras] = useState(false);
  const [expandedAttrId, setExpandedAttrId] = useState(null);
  const showToast = useToastStore((s) => s.showToast);

  const subs = subCategories(cat._id);

  const loadExtras = useCallback(async () => {
    if (!cat.isLeaf) return;
    setLoadingExtras(true);
    try {
      const attrRes = await categoryAPI.getAttributes(cat._id).catch(() => ({ data: { data: [] } }));
      setAttributes(attrRes.data?.data || []);
    } catch {}
    finally { setLoadingExtras(false); }
  }, [cat._id, cat.isLeaf]);

  useEffect(() => {
    if (expanded && cat.isLeaf) loadExtras();
  }, [expanded, loadExtras]);

  const aiParams = attributes.filter(a => a.isAIParameter);

  return (
    <div className={`card overflow-hidden ${isNested ? "ml-8 border-l-4 border-brand-200 rounded-l-none" : ""}`}>
      {/* Category header */}
      <div
        className="flex items-center gap-3 px-5 py-4 cursor-pointer hover:bg-sand-50 transition-colors"
        onClick={() => setExpanded(e => !e)}
      >
        <div className="w-8 h-8 rounded-lg bg-brand-100 text-brand-700 flex items-center justify-center font-bold text-sm flex-shrink-0">
          {cat.name[0]}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="font-semibold text-ink-900 text-sm">{cat.name}</p>
            {cat.isLeaf && (
              <span className="text-[10px] font-bold bg-green-50 text-green-700 border border-green-200 px-1.5 py-0.5 rounded-full">LEAF</span>
            )}
            {!cat.isLeaf && subs.length > 0 && (
              <span className="text-[10px] text-ink-400 bg-ink-100 px-1.5 py-0.5 rounded-full">{subs.length} subcategories</span>
            )}
          </div>
          {cat.description && <p className="text-xs text-ink-400 mt-0.5 truncate">{cat.description}</p>}
        </div>
        <ChevronDown size={14} className={`text-ink-400 transition-transform flex-shrink-0 ${expanded ? "rotate-180" : ""}`} />
      </div>

      {expanded && (
        <div className="border-t border-ink-100">
          {/* Subcategories */}
          {subs.length > 0 && (
            <div className="divide-y divide-ink-50">
              {subs.map((sub) => (
                <CategoryRow key={sub._id} cat={sub} subCategories={subCategories} allCategories={allCategories} onRefresh={onRefresh} isNested />
              ))}
            </div>
          )}

          {cat.isLeaf && (
            <div className="px-5 pb-5 pt-4 bg-sand-50/30">

              {/* AI Parameters summary banner */}
              {aiParams.length > 0 && (
                <div className="mb-4 p-3 bg-gradient-to-r from-brand-50 to-purple-50 border border-brand-200 rounded-xl flex items-center gap-3">
                  <Bot size={18} className="text-brand-600 shrink-0" />
                  <div>
                    <p className="text-xs font-bold text-brand-800">
                      {aiParams.length} AI Scoring Parameter{aiParams.length !== 1 ? "s" : ""} active
                    </p>
                    <p className="text-[11px] text-brand-600 mt-0.5">
                      {aiParams.map(p => p.label).join(", ")} — these score vendor products out of 5 pts
                    </p>
                  </div>
                </div>
              )}

              {/* Product Attributes */}
              <div className="border border-ink-100 p-4 rounded-xl bg-white shadow-sm">
                <div className="flex items-center justify-between mb-3 border-b border-ink-50 pb-2">
                  <p className="text-xs font-bold text-ink-500 uppercase tracking-wider">
                    Attributes {loadingExtras ? "(loading…)" : `(${attributes.length})`}
                  </p>
                  <button
                    onClick={(e) => { e.stopPropagation(); setShowAttrForm(v => !v); }}
                    className="text-xs font-semibold text-brand-600 hover:text-brand-700 flex items-center gap-1 bg-brand-50 px-2 py-1 rounded"
                  >
                    <Zap size={12} /> Add Attribute
                  </button>
                </div>

                {attributes.length > 0 ? (
                  <div className="space-y-2">
                    {attributes.map((attr) => {
                      const isOpen = expandedAttrId === attr._id;
                      return (
                        <div key={attr._id} className={`rounded-lg border transition-all ${attr.isAIParameter ? "border-brand-200 bg-brand-50/30" : "border-ink-100 bg-white"}`}>
                          <div
                            className="flex items-center gap-2 px-3 py-2 cursor-pointer"
                            onClick={() => setExpandedAttrId(isOpen ? null : attr._id)}
                          >
                            <div className="flex-1 flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-semibold text-ink-800">{attr.label}</span>
                              <span className="text-[10px] text-ink-400 bg-ink-100 px-1.5 rounded">{attr.dataType}</span>
                              {attr.unit && <span className="text-[10px] text-ink-400">{attr.unit}</span>}
                              {attr.required && <span className="text-[10px] font-bold text-red-500 bg-red-50 px-1 rounded">required</span>}
                              {attr.isAIParameter && (
                                <span className="text-[10px] font-bold text-brand-700 bg-brand-100 border border-brand-200 px-1.5 py-0.5 rounded-full flex items-center gap-0.5">
                                  <Bot size={9} /> AI · {attr.aiInfluence === "positive" ? "+" : "-"} · Int:{attr.aiIntensity} · Lim:{attr.aiLimitValue}
                                </span>
                              )}
                            </div>
                            <ChevronDown size={12} className={`text-ink-300 flex-shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                          </div>

                          {isOpen && (
                            <div className="px-3 pb-3">
                              <AIParameterEditor attr={attr} onSaved={() => { loadExtras(); setExpandedAttrId(null); }} />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : !loadingExtras && (
                  <p className="text-xs text-ink-400 italic">No attributes yet. Add attributes to let vendors fill product specs.</p>
                )}

                {showAttrForm && <AttributeForm categoryId={cat._id} onCreated={loadExtras} onClose={() => setShowAttrForm(false)} />}
              </div>

              {/* Instructions */}
              <div className="mt-3 p-3 rounded-xl bg-gradient-to-r from-blue-50 to-brand-50 border border-blue-200">
                <p className="text-[11px] font-bold text-blue-800 flex items-center gap-1.5 mb-1"><Info size={12} /> How AI Scoring works</p>
                <p className="text-[11px] text-blue-700">
                  Mark any <strong>Number</strong> attribute as an <strong>AI Parameter</strong>. When a vendor fills that value during product creation, the AI computes a score (0–5) based on how it compares to your limit, weighted by intensity. This is <em>optional</em> — vendors are never required to fill AI parameter fields.
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Main Component ──────────────────────────────────────────────────────────
export default function AdminCategories() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading]       = useState(true);
  const [showForm, setShowForm]     = useState(false);
  const [catPage, setCatPage]       = useState(1);
  const showToast = useToastStore((s) => s.showToast);

  const nameRef   = useRef(null);
  const descRef   = useRef(null);
  const parentRef = useRef(null);
  const isLeafRef = useRef(null);
  const [formKey, setFormKey]   = useState(0);
  const [creating, setCreating] = useState(false);
  const [formErrors, setFormErrors] = useState({});

  const load = useCallback(() => {
    categoryAPI.getAll()
      .then((r) => setCategories(r.data?.data || []))
      .catch(() => showToast({ message: "Failed to load categories", type: "error" }))
      .finally(() => setLoading(false));
  }, [showToast]);

  useEffect(() => { load(); }, [load]);

  const rootCategories = categories.filter((c) => !c.parentCategory);

  const subCategories = (parentId) => {
    if (!parentId) return [];
    const pidStr = parentId.toString();
    return categories.filter((c) => {
      const parent = c.parentCategory;
      if (!parent) return false;
      const actualPid = typeof parent === "object" ? (parent._id || parent.id) : parent;
      return actualPid?.toString() === pidStr;
    });
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    const name          = nameRef.current?.value?.trim();
    const description   = descRef.current?.value?.trim();
    const parentCategory = parentRef.current?.value;
    const isLeaf        = isLeafRef.current?.checked;

    const validation = validateWithCache(adminCategorySchema, { name, description, parentCategory, isLeaf });
    if (!validation.success) {
      setFormErrors(validation.errors || {});
      showToast({ message: "Please fix the highlighted category fields", type: "error" });
      return;
    }

    setCreating(true);
    try {
      await categoryAPI.create({ name, description: description || undefined, parentCategory: parentCategory || undefined, isLeaf });
      showToast({ message: "Category created!", type: "success" });
      setShowForm(false);
      setFormErrors({});
      setFormKey(k => k + 1);
      load();
    } catch (err) {
      showToast({ message: err?.response?.data?.message || "Failed to create category", type: "error" });
    } finally { setCreating(false); }
  };

  return (
    <div className="min-h-screen bg-sand-50 p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <p className="section-label">Admin</p>
          <h1 className="text-2xl font-display font-bold text-ink-900 mt-1">Categories & AI Scoring</h1>
          <p className="text-ink-400 text-sm mt-0.5">
            Manage categories, product attributes, and optional AI scoring parameters.
          </p>
        </div>
        <button onClick={() => setShowForm(!showForm)} className="btn-primary px-5 py-2.5 text-sm shadow-md">
          {showForm ? "✕ Cancel" : "+ New Category"}
        </button>
      </div>

      {/* Rating system info banner */}
      <div className="mb-6 p-4 bg-gradient-to-r from-purple-50 to-brand-50 border border-purple-200 rounded-2xl">
        <p className="text-sm font-bold text-purple-800 mb-2 flex items-center gap-2"><Bot size={16} /> Product Rating System (out of 10)</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs text-purple-700">
          {[
            ["🤖 AI Parameters", "0–5 pts", "Vendor attribute values vs your limits"],
            ["⭐ Buyer Rating",   "0–3 pts", "Buyer stars (1-5) scaled to 0-3"],
            ["↩️ Return Rate",   "0–2 pts", "Lower return rate = higher score"],
            ["📝 Description",   "0–1 pts", "Description quality & keywords"],
          ].map(([label, pts, desc]) => (
            <div key={label} className="bg-white/70 rounded-xl p-2.5 border border-purple-100">
              <p className="font-bold text-purple-900">{label}</p>
              <p className="font-semibold text-brand-600 mt-0.5">{pts}</p>
              <p className="text-[10px] text-purple-600 mt-0.5 leading-snug">{desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Create category form */}
      {showForm && (
        <div className="card p-6 mb-6 border-2 border-brand-200 bg-brand-50 shadow-md">
          <h2 className="font-display font-bold text-ink-900 text-lg mb-5">Create Category</h2>
          <form key={formKey} onSubmit={handleCreate} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-ink-700 mb-1.5">Category Name *</label>
                <input ref={nameRef} defaultValue="" placeholder="e.g. Electronics, T-Shirts" className="input-base" autoFocus />
                {formErrors.name?.[0] && <p className="mt-1 text-xs text-red-500">{formErrors.name[0]}</p>}
              </div>
              <div>
                <label className="block text-sm font-semibold text-ink-700 mb-1.5">Parent Category <span className="text-ink-400 font-normal">(optional)</span></label>
                <select ref={parentRef} defaultValue="" className="input-base">
                  <option value="">Root category (top-level)</option>
                  {rootCategories.map((c) => (
                    <optgroup key={c._id} label={c.name}>
                      <option value={c._id}>{c.name}</option>
                      {subCategories(c._id).map((sub) => (
                        <option key={sub._id} value={sub._id}>↳ {sub.name}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-sm font-semibold text-ink-700 mb-1.5">Description <span className="text-ink-400 font-normal">(optional)</span></label>
                <input ref={descRef} defaultValue="" placeholder="Brief description" className="input-base" />
                {formErrors.description?.[0] && <p className="mt-1 text-xs text-red-500">{formErrors.description[0]}</p>}
              </div>
            </div>
            <label className="flex items-center gap-3 p-4 bg-white rounded-xl border-2 border-brand-200 cursor-pointer hover:border-brand-400 transition-colors w-fit shadow-sm">
              <input type="checkbox" ref={isLeafRef} defaultChecked={false} className="rounded accent-brand-500 w-5 h-5" />
              <div>
                <p className="text-sm font-semibold text-ink-900">This is a leaf (product) category</p>
                <p className="text-xs text-ink-500 mt-0.5 max-w-md">Vendors can add products directly here. Attributes & AI parameters can only be added to leaf categories.</p>
              </div>
            </label>
            <div className="flex gap-3">
              <button type="submit" disabled={creating} className="btn-primary px-6 py-2.5 text-sm">{creating ? "Creating..." : "Create Category"}</button>
              <button type="button" onClick={() => setShowForm(false)} className="px-6 py-2.5 text-sm rounded-xl border border-ink-200 text-ink-600 hover:bg-ink-50 font-semibold">Cancel</button>
            </div>
          </form>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="card p-5"><div className="skeleton h-10 rounded-xl" /></div>)}</div>
      ) : categories.length === 0 ? (
        <div className="card p-16 text-center">
          <div className="text-5xl mb-4">🗂️</div>
          <h3 className="font-display font-bold text-ink-900 text-lg">No categories yet</h3>
          <p className="text-ink-500 text-sm mt-2">Create your first category to let vendors list products.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {rootCategories.slice((catPage - 1) * PAGE_SIZE, catPage * PAGE_SIZE).map((cat) => (
            <CategoryRow key={cat._id} cat={cat} subCategories={subCategories} allCategories={categories} onRefresh={load} />
          ))}
          <Pagination page={catPage} totalPages={Math.ceil(rootCategories.length / PAGE_SIZE)} total={rootCategories.length} onPageChange={setCatPage} />
        </div>
      )}
    </div>
  );
}
