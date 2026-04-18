import { useEffect, useState, useRef, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { vendorAPI, categoryAPI } from "../../services/apis/index";
import { vendorExtrasAPI } from "../../services/apis/index";
import api from "../../services/api";
import { useToastStore } from "../../store/toastStore";
import { CategoryTextInput } from "../../components/vendor/CategoryTextInput";

/* ─── tiny shared UI atoms ─────────────────────────────────────── */
const Field = ({ label, hint, required, children }) => (
  <div>
    <label className="text-xs font-bold uppercase tracking-widest text-ink-500 mb-2 flex items-center gap-1">
      {label}
      {required && <span className="text-brand-500">*</span>}
      {hint && <span className="font-normal normal-case tracking-normal text-ink-400 ml-1">({hint})</span>}
    </label>
    {children}
  </div>
);

const Input = ({ className = "", ...props }) => (
  <input
    {...props}
    className={`w-full rounded-xl border-2 border-ink-200 bg-white px-4 py-3 text-ink-900 text-sm
      placeholder:text-ink-300 focus:outline-none focus:border-ink-900 focus:ring-4 focus:ring-ink-900/5
      transition-all hover:border-ink-300 ${className}`}
  />
);

const Textarea = ({ className = "", ...props }) => (
  <textarea
    {...props}
    className={`w-full rounded-xl border-2 border-ink-200 bg-white px-4 py-3 text-ink-900 text-sm
      placeholder:text-ink-300 resize-none focus:outline-none focus:border-ink-900 focus:ring-4
      focus:ring-ink-900/5 transition-all ${className}`}
  />
);

const Select = ({ children, className = "", ...props }) => (
  <select
    {...props}
    className={`w-full rounded-xl border-2 border-ink-200 bg-white px-4 py-3 text-ink-900 text-sm
      focus:outline-none focus:border-ink-900 focus:ring-4 focus:ring-ink-900/5 transition-all
      appearance-none cursor-pointer ${className}`}
  >
    {children}
  </select>
);

/* ─── Section header ────────────────────────────────────────────── */
function SectionTitle({ icon, children }) {
  return (
    <div className="flex items-center gap-2 mb-5 pb-3 border-b border-ink-100">
      <span className="text-base">{icon}</span>
      <h3 className="text-sm font-bold uppercase tracking-wider text-ink-600">{children}</h3>
    </div>
  );
}

/* ─── Image manager ─────────────────────────────────────────────── */
function ImageManager({ existingImages, newImages, onAddNew, onRemoveNew, onRemoveExisting }) {
  const inputRef = useRef(null);
  const [dragOver, setDragOver] = useState(false);

  const handleDrop = useCallback((e) => {
    e.preventDefault(); setDragOver(false);
    const files = Array.from(e.dataTransfer.files)
      .filter(f => f.type.startsWith("image/"))
      .slice(0, 5 - existingImages.length - newImages.length);
    if (files.length) onAddNew(files);
  }, [existingImages, newImages, onAddNew]);

  const totalCount = existingImages.length + newImages.length;

  return (
    <div className="space-y-4">
      {/* Existing server images */}
      {existingImages.length > 0 && (
        <div>
          <p className="text-[11px] font-semibold text-ink-400 uppercase tracking-wider mb-2">Current Images</p>
          <div className="grid grid-cols-5 gap-3">
            {existingImages.map((url, i) => (
              <div key={i} className="relative group aspect-square rounded-xl overflow-hidden border-2 border-ink-200">
                <img src={url} alt={`Product ${i + 1}`} className="w-full h-full object-cover" />
                {i === 0 && (
                  <div className="absolute top-1.5 left-1.5">
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md"
                      style={{ background: "linear-gradient(135deg,#f05f00,#ff7d07)", color: "white" }}>MAIN</span>
                  </div>
                )}
                <button type="button" onClick={() => onRemoveExisting(i)}
                  className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-red-500 text-white opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-xs font-bold">
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* New images to upload */}
      {newImages.length > 0 && (
        <div>
          <p className="text-[11px] font-semibold text-ink-400 uppercase tracking-wider mb-2">New Images (pending upload)</p>
          <div className="grid grid-cols-5 gap-3">
            {newImages.map((file, i) => (
              <div key={i} className="relative group aspect-square rounded-xl overflow-hidden border-2 border-brand-300">
                <img src={URL.createObjectURL(file)} alt={`New ${i + 1}`} className="w-full h-full object-cover" />
                <div className="absolute top-1.5 left-1.5">
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-brand-500 text-white">NEW</span>
                </div>
                <button type="button" onClick={() => onRemoveNew(i)}
                  className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-red-500 text-white opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-xs font-bold">
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Drop zone — show if under limit */}
      {totalCount < 5 && (
        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          className="cursor-pointer rounded-2xl border-2 border-dashed p-8 text-center transition-all duration-300"
          style={{ borderColor: dragOver ? "#ff7d07" : "#d9d9de", background: dragOver ? "rgba(255,125,7,0.04)" : "#f7f7f8" }}
        >
          <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files).slice(0, 5 - totalCount);
              onAddNew(files);
              e.target.value = "";
            }}
          />
          <div className="flex flex-col items-center gap-2">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-white shadow-sm">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={dragOver ? "#f05f00" : "#8e8e9a"} strokeWidth="1.5">
                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" strokeLinecap="round"/>
                <polyline points="17 8 12 3 7 8" strokeLinecap="round" strokeLinejoin="round"/>
                <line x1="12" y1="3" x2="12" y2="15" strokeLinecap="round"/>
              </svg>
            </div>
            <div>
              <p className="text-sm font-semibold text-ink-600">{dragOver ? "Drop to add" : "Add more images"}</p>
              <p className="text-xs text-ink-400 mt-0.5">{5 - totalCount} slot{5 - totalCount !== 1 ? "s" : ""} remaining · PNG, JPG, WebP</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── Attribute editor ──────────────────────────────────────────── */
function AttributeEditor({ categoryAttributes, attributes, onChange }) {
  if (!categoryAttributes.length) return (
    <div className="text-center py-8 text-ink-400 text-sm">
      No attributes defined for this category.
    </div>
  );

  return (
    <div className="space-y-5">
      {categoryAttributes.map((attr) => (
        <Field key={attr.code} label={attr.label} required={attr.required} hint={attr.unit}>
          {attr.dataType === "enum" ? (
            <div className="relative">
              <Select value={attributes[attr.code] || ""}
                onChange={(e) => onChange(attr.code, e.target.value)}>
                <option value="">Select {attr.label}</option>
                {attr.options?.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
              </Select>
              <div className="absolute inset-y-0 right-4 flex items-center pointer-events-none">
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <path d="M3 5l4 4 4-4" stroke="#8e8e9a" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </div>
            </div>
          ) : attr.dataType === "boolean" ? (
            <div className="flex gap-3">
              {["true", "false"].map((v) => (
                <button key={v} type="button"
                  onClick={() => onChange(attr.code, v)}
                  className="flex-1 py-3 px-4 rounded-xl border-2 text-sm font-semibold transition-all"
                  style={{
                    borderColor: attributes[attr.code] === v ? "#131318" : "#d9d9de",
                    background:  attributes[attr.code] === v ? "#131318" : "white",
                    color:       attributes[attr.code] === v ? "white"   : "#70707e",
                  }}>
                  {v === "true" ? "Yes" : "No"}
                </button>
              ))}
            </div>
          ) : (
            <Input
              type={attr.dataType === "number" ? "number" : "text"}
              value={attributes[attr.code] || ""}
              onChange={(e) => onChange(attr.code, e.target.value)}
              placeholder={`Enter ${attr.label}${attr.unit ? ` (${attr.unit})` : ""}`}
            />
          )}
        </Field>
      ))}
    </div>
  );
}

/* ─── Main component ────────────────────────────────────────────── */
export default function EditProduct() {
  const { id }    = useParams();
  const navigate  = useNavigate();
  const showToast = useToastStore((s) => s.showToast);

  /* core form */
  const [form, setForm] = useState({
    title: "", description: "", price: "", stock: "",
    categoryId: "",
    minDeliveryDays: "1", maxDeliveryDays: "5",
    vendorDiscountPercent: "0", minStockAlert: "5",
    manufacturingDate: "", expiryDate: "",
    saleType: "B2C",
  });

  /* images */
  const [existingImages, setExistingImages] = useState([]);  // URLs from server
  const [newImages, setNewImages]           = useState([]);   // File objects

  /* categories & attributes */
  const [allCategories, setAllCategories]         = useState([]);
  const [categoryAttributes, setCategoryAttributes] = useState([]);
  const [attributes, setAttributes]               = useState({});   // { code: value }

  /* bulk tiers */
  const [bulkTiers, setBulkTiers] = useState([]);

  /* UI */
  const [loading, setLoading] = useState(true);
  const [saving,  setSaving]  = useState(false);
  const [error,   setError]   = useState("");
  const [catLoading, setCatLoading] = useState(true);

  /* ── Load categories ── */
  useEffect(() => {
    categoryAPI.getAll()
      .then(res => setAllCategories(res.data?.data || []))
      .catch(() => {})
      .finally(() => setCatLoading(false));
  }, []);

  /* ── Load product ── */
  useEffect(() => {
    api.get(`/api/vendor/products/${id}`)
      .then((res) => {
        const p = res.data?.data?.product || res.data?.data;
        if (!p) { setError("Product not found."); return; }
        setForm({
          title:                p.title                || "",
          description:          p.description          || "",
          price:                p.price                ?? "",
          stock:                p.stock                ?? 0,
          categoryId:           p.categoryId           || p.category?._id || "",
          minDeliveryDays:      p.minDeliveryDays      ?? 1,
          maxDeliveryDays:      p.maxDeliveryDays      ?? 5,
          vendorDiscountPercent:p.vendorDiscountPercent?? 0,
          minStockAlert:        p.minStockAlert        ?? 5,
          manufacturingDate:    p.manufacturingDate ? p.manufacturingDate.split("T")[0] : "",
          expiryDate:           p.expiryDate       ? p.expiryDate.split("T")[0]       : "",
          saleType:             p.saleType          || "B2C",
        });
        setExistingImages(p.images || []);
        setBulkTiers(p.bulkPricingTiers || []);
      })
      .catch(() => setError("Failed to load product. Please try again."))
      .finally(() => setLoading(false));
  }, [id]);

  /* ── Load attributes when category changes ── */
  useEffect(() => {
    if (!form.categoryId) { setCategoryAttributes([]); setAttributes({}); return; }
    categoryAPI.getAttributes(form.categoryId).then((res) => {
      const attrs = res.data?.data || [];
      setCategoryAttributes(attrs);
      setAttributes(prev => {
        const defaults = {};
        attrs.forEach(a => { defaults[a.code] = prev[a.code] || ""; });
        return defaults;
      });
    }).catch(() => setCategoryAttributes([]));
  }, [form.categoryId]);

  /* ── Load existing attribute values when product loads ── */
  useEffect(() => {
    if (!id) return;
    api.get(`/api/vendor/products/${id}`).then(res => {
      const p = res.data?.data?.product || res.data?.data;
      if (p?.attributes?.length) {
        const vals = {};
        p.attributes.forEach(a => { vals[a.code] = a.value; });
        setAttributes(prev => ({ ...prev, ...vals }));
      }
    }).catch(() => {});
  }, [id]);

  const handleChange = (e) => setForm(f => ({ ...f, [e.target.name]: e.target.value }));
  const setAttr      = (code, val) => setAttributes(a => ({ ...a, [code]: val }));

  const addTier    = () => setBulkTiers(t => [...t, { minQty: "", discountPercent: "" }]);
  const removeTier = (i) => setBulkTiers(t => t.filter((_, idx) => idx !== i));
  const updateTier = (i, field, val) => {
    setBulkTiers(t => { const u = [...t]; u[i] = { ...u[i], [field]: val }; return u; });
  };

  /* ── Submit ── */
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title || !form.price || !form.stock) {
      showToast({ message: "Title, price and stock are required.", type: "error" }); return;
    }
    if (form.manufacturingDate && form.expiryDate && new Date(form.expiryDate) <= new Date(form.manufacturingDate)) {
      showToast({ message: "Expiry must be after manufacturing date.", type: "error" }); return;
    }
    setSaving(true); setError("");

    try {
      /* 1. Core product fields */
      const payload = {
        title: form.title, description: form.description,
        price: Number(form.price), stock: Number(form.stock),
        minDeliveryDays: Number(form.minDeliveryDays),
        maxDeliveryDays: Number(form.maxDeliveryDays),
        saleType: form.saleType,
      };
      if (form.categoryId) payload.categoryId = form.categoryId;
      if (form.manufacturingDate) payload.manufacturingDate = form.manufacturingDate;
      if (form.expiryDate)        payload.expiryDate = form.expiryDate;

      await vendorAPI.updateProduct(id, payload);

      /* 2. Discount & bulk tiers */
      const validTiers = bulkTiers.filter(t => t.minQty && t.discountPercent);
      await vendorExtrasAPI.updateDiscount(id, {
        vendorDiscountPercent: Number(form.vendorDiscountPercent) || 0,
        bulkPricingTiers: validTiers.map(t => ({
          minQty: Number(t.minQty), discountPercent: Number(t.discountPercent),
        })),
      });

      /* 3. Min stock alert */
      await vendorExtrasAPI.setMinStockAlert(id, Number(form.minStockAlert) || 5);

      /* 4. Attributes */
      const attrsArray = Object.entries(attributes)
        .filter(([, v]) => v !== "" && v !== null && v !== undefined)
        .map(([code, value]) => ({ code, value }));
      if (attrsArray.length > 0) {
        await vendorAPI.addProductAttributes(id, { attributes: attrsArray });
      }

      /* 5. New images */
      if (newImages.length > 0) {
        const formData = new FormData();
        newImages.forEach(img => formData.append("images", img));
        await vendorAPI.uploadProductImages(id, formData);
      }

      showToast({ message: "Product updated successfully!", type: "success" });
      navigate("/vendor/products");
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || "Update failed";
      setError(msg);
      showToast({ message: msg, type: "error" });
    } finally {
      setSaving(false);
    }
  };

  /* ── Loading state ── */
  if (loading) return (
    <div className="min-h-screen bg-ink-50 flex items-center justify-center">
      <div className="text-center">
        <div className="w-8 h-8 border-2 border-ink-200 border-t-ink-900 rounded-full animate-spin mx-auto mb-3"/>
        <p className="text-xs font-bold uppercase tracking-widest text-ink-400">Loading product…</p>
      </div>
    </div>
  );

  const leafCategories = allCategories.filter(c => c.isLeaf);

  return (
    <div className="min-h-screen bg-ink-50 py-8 px-4">
      <div className="max-w-2xl mx-auto">

        {/* Back button */}
        <button onClick={() => navigate("/vendor/products")}
          className="flex items-center gap-2 text-sm text-ink-500 hover:text-ink-900 mb-6 transition-colors group">
          <span className="group-hover:-translate-x-1 transition-transform">←</span>
          Back to Products
        </button>

        {/* Header card */}
        <div className="bg-white rounded-3xl border border-ink-200 shadow-sm overflow-hidden">
          <div className="px-8 py-6 border-b border-ink-100"
            style={{ background: "linear-gradient(135deg,#fafafa,#f7f7f8)" }}>
            <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-brand-600 mb-1">Vendor</p>
            <h1 className="text-2xl font-bold text-ink-900">Edit Product</h1>
            <p className="text-sm text-ink-500 mt-1">Update all details, images, and specifications.</p>
          </div>

          <div className="px-8 py-8 space-y-10">
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-600 text-sm px-4 py-3 rounded-xl">{error}</div>
            )}

            <form onSubmit={handleSubmit} className="space-y-10">

              {/* ── SECTION: Core Details ── */}
              <section>
                <SectionTitle icon="◈">Core Details</SectionTitle>
                <div className="space-y-5">
                  <Field label="Product Title" required>
                    <Input type="text" name="title" value={form.title} onChange={handleChange}
                      placeholder="e.g. Premium Organic Cotton T-Shirt" required/>
                  </Field>

                  <Field label="Category">
                    {catLoading ? (
                      <div className="h-12 rounded-xl bg-ink-100 animate-pulse"/>
                    ) : (
                      <>
                        <CategoryTextInput
                          categories={allCategories}
                          value={form.categoryId}
                          onChange={(id) => setForm(f => ({ ...f, categoryId: id }))}
                          onCategorySelect={(cat) => setForm(f => ({ ...f, categoryId: cat._id }))}
                        />
                        <p className="text-[11px] text-ink-400 mt-1.5">
                          Type any parent or leaf category — all selectable sub-categories will appear.
                        </p>
                      </>
                    )}
                  </Field>

                  <Field label="Description">
                    <Textarea name="description" rows={4} value={form.description} onChange={handleChange}
                      placeholder="Describe your product — materials, features, use cases…"/>
                  </Field>

                  <div className="grid grid-cols-2 gap-4">
                    <Field label="Price" required hint="₹ INR">
                      <div className="relative">
                        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-400 text-sm font-semibold">₹</span>
                        <Input type="number" name="price" value={form.price} onChange={handleChange}
                          placeholder="0.00" min="0" className="pl-8" required/>
                      </div>
                    </Field>
                    <Field label="Stock" required hint="units">
                      <Input type="number" name="stock" value={form.stock} onChange={handleChange}
                        placeholder="0" min="0" required/>
                    </Field>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <Field label="Vendor Discount %" hint="0 = no discount">
                      <div className="relative">
                        <Input type="number" name="vendorDiscountPercent" value={form.vendorDiscountPercent}
                          onChange={handleChange} min="0" max="100" placeholder="0"/>
                        <span className="absolute right-4 top-1/2 -translate-y-1/2 text-ink-400 text-sm">%</span>
                      </div>
                    </Field>
                    <Field label="Low Stock Alert At" hint="units">
                      <Input type="number" name="minStockAlert" value={form.minStockAlert}
                        onChange={handleChange} min="0" placeholder="5"/>
                    </Field>
                  </div>

                  <Field label="Delivery Window" required>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <div className="text-xs text-ink-400 mb-1.5">Minimum days</div>
                        <Input type="number" name="minDeliveryDays" value={form.minDeliveryDays}
                          onChange={handleChange} min="1" required/>
                      </div>
                      <div>
                        <div className="text-xs text-ink-400 mb-1.5">Maximum days</div>
                        <Input type="number" name="maxDeliveryDays" value={form.maxDeliveryDays}
                          onChange={handleChange} min="1" required/>
                      </div>
                    </div>
                  </Field>

                  <Field label="Product Dates" hint="Required for perishables">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <div className="text-xs text-ink-400 mb-1.5">Manufacturing Date</div>
                        <Input type="date" name="manufacturingDate" value={form.manufacturingDate}
                          onChange={handleChange} max={new Date().toISOString().split("T")[0]}/>
                      </div>
                      <div>
                        <div className="text-xs text-ink-400 mb-1.5">Expiry / Best Before</div>
                        <Input type="date" name="expiryDate" value={form.expiryDate}
                          onChange={handleChange}
                          min={form.manufacturingDate || new Date().toISOString().split("T")[0]}/>
                      </div>
                    </div>
                  </Field>
                </div>
              </section>

              {/* ── SECTION: Attributes ── */}
              <section>
                <SectionTitle icon="⬡">Category Attributes</SectionTitle>
                {!form.categoryId ? (
                  <div className="text-center py-6 rounded-xl bg-ink-50 border border-dashed border-ink-200">
                    <p className="text-sm text-ink-400">Select a category above to load attributes.</p>
                  </div>
                ) : (
                  <AttributeEditor
                    categoryAttributes={categoryAttributes}
                    attributes={attributes}
                    onChange={setAttr}
                  />
                )}
              </section>

              {/* ── SECTION: Images ── */}
              <section>
                <SectionTitle icon="▣">Product Images</SectionTitle>
                <ImageManager
                  existingImages={existingImages}
                  newImages={newImages}
                  onAddNew={(files) => setNewImages(prev => [...prev, ...files].slice(0, 5 - existingImages.length))}
                  onRemoveNew={(i) => setNewImages(prev => prev.filter((_, idx) => idx !== i))}
                  onRemoveExisting={(i) => setExistingImages(prev => prev.filter((_, idx) => idx !== i))}
                />
                {existingImages.length === 0 && newImages.length === 0 && (
                  <p className="text-[11px] text-ink-400 mt-2">Add at least one image to improve your listing.</p>
                )}
              </section>

              {/* ── SECTION: Bulk Pricing ── */}
              <section>
                <SectionTitle icon="◉">Bulk Pricing Tiers</SectionTitle>
                <div className="space-y-2">
                  {bulkTiers.map((tier, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <div className="flex-1">
                        <Input type="number" placeholder="Min qty" value={tier.minQty}
                          onChange={(e) => updateTier(i, "minQty", e.target.value)} min="1"/>
                      </div>
                      <span className="text-ink-400 text-sm shrink-0">→</span>
                      <div className="flex-1 relative">
                        <Input type="number" placeholder="Discount %" value={tier.discountPercent}
                          onChange={(e) => updateTier(i, "discountPercent", e.target.value)} min="1" max="100"/>
                        <span className="absolute right-4 top-1/2 -translate-y-1/2 text-ink-400 text-sm">%</span>
                      </div>
                      <button type="button" onClick={() => removeTier(i)}
                        className="w-9 h-9 rounded-lg bg-red-50 text-red-500 hover:bg-red-100 flex items-center justify-center text-sm transition-colors shrink-0">
                        ✕
                      </button>
                    </div>
                  ))}
                  <button type="button" onClick={addTier}
                    className="text-xs font-semibold text-brand-600 hover:text-brand-700 flex items-center gap-1.5 mt-2">
                    <span className="w-5 h-5 rounded-full bg-brand-100 flex items-center justify-center font-bold">+</span>
                    Add tier (e.g. buy 10+, get 5% off)
                  </button>
                </div>
              </section>

              {/* ── Submit ── */}
              <div className="pt-2 border-t border-ink-100">
                <button type="submit" disabled={saving}
                  className="w-full py-3.5 px-6 rounded-xl text-sm font-semibold text-white transition-all disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98]"
                  style={{
                    background:  saving ? "#8e8e9a" : "linear-gradient(135deg,#131318 0%,#3e3e48 100%)",
                    boxShadow:   saving ? "none"    : "0 4px 20px rgba(19,19,24,0.25)",
                  }}>
                  {saving ? (
                    <span className="flex items-center justify-center gap-2">
                      <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3"/>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                      </svg>
                      Saving changes…
                    </span>
                  ) : "Save All Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
