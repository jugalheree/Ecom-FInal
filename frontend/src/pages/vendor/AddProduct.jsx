import { useState, useEffect, useRef, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { vendorAPI, categoryAPI, scoresAPI } from "../../services/apis/index";
import { useNavigate } from "react-router-dom";
import { useToastStore } from "../../store/toastStore";
import { CategoryTextInput } from "../../components/vendor/CategoryTextInput";
import { AIScorePreview } from "../../components/vendor/AIScorePreview";
import { Bot, TrendingUp, TrendingDown } from "lucide-react";
import { productDetailsSchema, validateWithCache } from "../../lib/validators";

const FloatingOrbs = () => (
  <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
    <div className="absolute top-[-10%] right-[-5%] w-[600px] h-[600px] rounded-full opacity-[0.04]"
      style={{ background: "radial-gradient(circle, #ff7d07, transparent 70%)" }} />
    <div className="absolute bottom-[-10%] left-[-5%] w-[500px] h-[500px] rounded-full opacity-[0.03]"
      style={{ background: "radial-gradient(circle, #d946ef, transparent 70%)" }} />
  </div>
);

const STEPS = [
  { id: 1, label: "Details",    icon: "◈", desc: "Core product info" },
  { id: 2, label: "Attributes", icon: "⬡", desc: "Category specs" },
  { id: 3, label: "Images",     icon: "▣", desc: "Visual assets" },
  { id: 4, label: "Review",     icon: "◉", desc: "Final check" },
];

function StepRail({ currentStep, completedSteps }) {
  return (
    <div className="relative flex items-start gap-0 mb-12">
      {STEPS.map((step, idx) => {
        const isActive = currentStep === step.id;
        const isDone   = completedSteps.includes(step.id);
        const isLast   = idx === STEPS.length - 1;
        return (
          <div key={step.id} className="flex items-start flex-1">
            <div className="flex flex-col items-center" style={{ minWidth: 0 }}>
              <div className="relative flex items-center justify-center w-11 h-11 rounded-full text-sm font-bold transition-all duration-500"
                style={{
                  background: isDone ? "linear-gradient(135deg,#f05f00,#ff7d07)" : isActive ? "linear-gradient(135deg,#131318,#3e3e48)" : "transparent",
                  border: isDone ? "2px solid #ff7d07" : isActive ? "2px solid #131318" : "2px solid #d9d9de",
                  color: isDone || isActive ? "#fff" : "#8e8e9a",
                  boxShadow: isActive ? "0 0 0 4px rgba(19,19,24,0.08),0 4px 16px rgba(19,19,24,0.15)" : isDone ? "0 0 0 4px rgba(255,125,7,0.12)" : "none",
                  transform: isActive ? "scale(1.08)" : "scale(1)",
                }}>
                {isDone ? (<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M3 8l3.5 3.5L13 5" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>) : <span className="font-mono text-xs">{step.icon}</span>}
              </div>
              <div className="mt-2.5 text-center px-1">
                <p className={`text-xs font-semibold transition-colors duration-300 ${isActive ? "text-ink-900" : isDone ? "text-brand-600" : "text-ink-400"}`}>{step.label}</p>
                <p className={`text-[10px] mt-0.5 transition-colors duration-300 ${isActive ? "text-ink-500" : "text-ink-300"}`}>{step.desc}</p>
              </div>
            </div>
            {!isLast && (
              <div className="flex-1 h-[2px] mt-[22px] mx-2 rounded-full overflow-hidden bg-ink-200">
                <div className="h-full rounded-full transition-all duration-700" style={{ width: isDone ? "100%" : "0%", background: "linear-gradient(90deg,#f05f00,#ff7d07)" }} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function FieldLabel({ children, required, hint }) {
  return (
    <div className="flex items-center justify-between mb-2">
      <label style={{ letterSpacing: "0.04em", fontSize: "11px" }} className="text-xs font-bold uppercase tracking-widest text-ink-500">
        {children}{required && <span className="text-brand-500 ml-1">*</span>}
      </label>
      {hint && <span className="text-[11px] text-ink-400">{hint}</span>}
    </div>
  );
}

function StyledInput({ className = "", ...props }) {
  return <input {...props} className={`w-full rounded-xl border-2 border-ink-200 bg-white px-4 py-3 text-ink-900 text-sm placeholder:text-ink-300 focus:outline-none focus:border-ink-900 focus:ring-4 focus:ring-ink-900/5 transition-all duration-200 hover:border-ink-300 ${className}`} />;
}
function StyledTextarea({ className = "", ...props }) {
  return <textarea {...props} className={`w-full rounded-xl border-2 border-ink-200 bg-white px-4 py-3 text-ink-900 text-sm placeholder:text-ink-300 resize-none focus:outline-none focus:border-ink-900 focus:ring-4 focus:ring-ink-900/5 transition-all duration-200 ${className}`} />;
}
function StyledSelect({ children, className = "", ...props }) {
  return <select {...props} className={`w-full rounded-xl border-2 border-ink-200 bg-white px-4 py-3 text-ink-900 text-sm focus:outline-none focus:border-ink-900 focus:ring-4 focus:ring-ink-900/5 transition-all duration-200 appearance-none cursor-pointer ${className}`}>{children}</select>;
}
function PrimaryButton({ children, loading, onClick, type = "button", disabled }) {
  return (
    <button type={type} onClick={onClick} disabled={loading || disabled}
      className="relative w-full py-3.5 px-6 rounded-xl text-sm font-semibold text-white overflow-hidden transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98]"
      style={{ background: loading || disabled ? "#8e8e9a" : "linear-gradient(135deg,#131318 0%,#3e3e48 100%)", boxShadow: loading || disabled ? "none" : "0 4px 20px rgba(19,19,24,0.25),inset 0 1px 0 rgba(255,255,255,0.08)" }}>
      <span className="flex items-center justify-center gap-2">
        {loading && <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>}
        {children}
      </span>
    </button>
  );
}
function GhostButton({ children, onClick }) {
  return <button type="button" onClick={onClick} className="w-full py-3.5 px-6 rounded-xl text-sm font-semibold text-ink-600 border-2 border-ink-200 hover:border-ink-400 hover:text-ink-900 transition-all duration-200 active:scale-[0.98]">{children}</button>;
}

function ImageDropZone({ images, onAdd, onRemove }) {
  const inputRef = useRef(null);
  const [dragOver, setDragOver] = useState(false);
  const handleDrop = useCallback((e) => {
    e.preventDefault(); setDragOver(false);
    const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith("image/")).slice(0, 5 - images.length);
    if (files.length) onAdd(files);
  }, [images, onAdd]);
  return (
    <div className="space-y-4">
      <div onDragOver={(e) => { e.preventDefault(); setDragOver(true); }} onDragLeave={() => setDragOver(false)} onDrop={handleDrop} onClick={() => inputRef.current?.click()}
        className="relative cursor-pointer rounded-2xl border-2 border-dashed p-10 text-center transition-all duration-300"
        style={{ borderColor: dragOver ? "#ff7d07" : "#d9d9de", background: dragOver ? "rgba(255,125,7,0.04)" : "#f7f7f8" }}>
        <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden"
          onChange={(e) => { const files = Array.from(e.target.files).slice(0, 5 - images.length); onAdd(files); }} />
        <div className="flex flex-col items-center gap-3">
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center transition-transform duration-300"
            style={{ background: dragOver ? "rgba(255,125,7,0.1)" : "white", boxShadow: "0 2px 8px rgba(0,0,0,0.06)", transform: dragOver ? "scale(1.08)" : "scale(1)" }}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={dragOver ? "#f05f00" : "#8e8e9a"} strokeWidth="1.5">
              <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" strokeLinecap="round" />
              <polyline points="17 8 12 3 7 8" strokeLinecap="round" strokeLinejoin="round" />
              <line x1="12" y1="3" x2="12" y2="15" strokeLinecap="round" />
            </svg>
          </div>
          <div>
            <p className="text-sm font-semibold text-ink-700">{dragOver ? "Drop images here" : "Upload product images"}</p>
            <p className="text-xs text-ink-400 mt-1">Drag & drop or click · PNG, JPG, WebP · Up to 5 images</p>
          </div>
        </div>
      </div>
      {images.length > 0 && (
        <div className="grid grid-cols-5 gap-3">
          {images.map((img, i) => (
            <div key={i} className="relative group aspect-square rounded-xl overflow-hidden border-2 border-ink-200">
              <img src={URL.createObjectURL(img)} alt={`Preview ${i + 1}`} className="w-full h-full object-cover" />
              {i === 0 && <div className="absolute top-1.5 left-1.5"><span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md" style={{ background: "linear-gradient(135deg,#f05f00,#ff7d07)", color: "white" }}>MAIN</span></div>}
              <button type="button" onClick={() => onRemove(i)} className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-red-500 text-white opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center text-xs font-bold">×</button>
            </div>
          ))}
          {images.length < 5 && (
            <button type="button" onClick={() => inputRef.current?.click()} className="aspect-square rounded-xl border-2 border-dashed border-ink-200 flex items-center justify-center text-ink-300 hover:border-ink-400 hover:text-ink-500 transition-all duration-200">
              <span className="text-2xl font-light">+</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function AddProduct() {
  const navigate  = useNavigate();
  const showToast = useToastStore((s) => s.showToast);

  const [categories, setCategories]         = useState([]);
  const [allCategories, setAllCategories]   = useState([]);
  const [categoryAttributes, setCategoryAttributes] = useState([]);
  const [aiParameters, setAiParameters]     = useState([]); // AI-flagged attributes for this category
  const [parameterValues, setParameterValues] = useState({}); // vendor-filled AI param values
  const [attributes, setAttributes]         = useState({});
  const [images, setImages]                 = useState([]);
  const [loading, setLoading]               = useState(false);
  const [step, setStep]                     = useState(1);
  const [completedSteps, setCompletedSteps] = useState([]);
  const [createdProductId, setCreatedProductId] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});

  const [form, setForm] = useState({
    title: "", description: "", price: "", stock: "",
    categoryId: "", saleType: "B2C",
    vendorDiscountPercent: 0, minStockAlert: 5,
    minDeliveryDays: "1", maxDeliveryDays: "5",
    manufacturingDate: "", expiryDate: "",
    clothingSizes: [],
    productCategory: "GENERAL",
  });

  const selectedCategory = allCategories.find((c) => c._id === form.categoryId);
  const isClothCategory  = selectedCategory?.name?.toLowerCase().match(/cloth|textile|fabric|apparel|garment|fashion|wear/);

  const { data: fetchedCategories, isLoading: catLoading } = useQuery({
    queryKey: ["categories", "all"],
    queryFn: () => categoryAPI.getAll().then((res) => res.data?.data || []),
    staleTime: 10 * 60 * 1000,
  });

  useEffect(() => {
    if (!fetchedCategories) return;
    setAllCategories(fetchedCategories);
    setCategories(fetchedCategories.filter((c) => c.isLeaf));
  }, [fetchedCategories]);

  useEffect(() => {
    if (!form.categoryId) {
      setCategoryAttributes([]); setAttributes({});
      setAiParameters([]); setParameterValues({});
      return;
    }
    Promise.allSettled([
      categoryAPI.getAttributes(form.categoryId),
      categoryAPI.getAIParameters(form.categoryId),
    ]).then(([attrsRes, paramsRes]) => {
      const attrs = attrsRes.status === "fulfilled" ? (attrsRes.value.data?.data || []) : [];
      setCategoryAttributes(attrs);
      setAttributes(Object.fromEntries(attrs.map((a) => [a.code, ""])));

      const params = paramsRes.status === "fulfilled" ? (paramsRes.value.data?.data || []) : [];
      setAiParameters(params);
      setParameterValues(Object.fromEntries(params.map((p) => [p.code, ""])));
    });
  }, [form.categoryId]);

  const handleChange   = (e) => {
    setFieldErrors((prev) => ({ ...prev, [e.target.name]: undefined }));
    setForm({ ...form, [e.target.name]: e.target.value });
  };
  const markDone       = (stepId) => setCompletedSteps((prev) => [...new Set([...prev, stepId])]);

  const handleParamChange = (code, val) => {
    setParameterValues(prev => ({ ...prev, [code]: val }));
  };

  const handleCreateProduct = async (e) => {
    e.preventDefault();
    const validation = validateWithCache(productDetailsSchema, {
      title: form.title,
      description: form.description,
      price: Number(form.price),
      stock: Number(form.stock),
      categoryId: form.categoryId,
      saleType: form.saleType,
      minDeliveryDays: Number(form.minDeliveryDays),
      maxDeliveryDays: Number(form.maxDeliveryDays),
      vendorDiscountPercent: Number(form.vendorDiscountPercent) || 0,
      minStockAlert: Number(form.minStockAlert) || 5,
    });
    if (!validation.success) {
      setFieldErrors(validation.errors || {});
      const first = Object.values(validation.errors || {})[0]?.[0];
      if (first) showToast({ message: first, type: "error" });
      return;
    }
    if (form.manufacturingDate && form.expiryDate && new Date(form.expiryDate) <= new Date(form.manufacturingDate)) {
      showToast({ message: "Expiry date must be after manufacturing date", type: "error" }); return;
    }
    setFieldErrors({});
    setLoading(true);
    try {
      // Send parameterValues keyed by attribute code (not ID)
      const filteredParamValues = {};
      Object.entries(parameterValues).forEach(([code, val]) => {
        if (val !== "" && val !== null && val !== undefined) filteredParamValues[code] = Number(val);
      });

      const payload = {
        title:               form.title,
        description:         form.description,
        price:               Number(form.price),
        stock:               Number(form.stock),
        categoryId:          form.categoryId,
        saleType:            form.saleType,
        minDeliveryDays:     Number(form.minDeliveryDays),
        maxDeliveryDays:     Number(form.maxDeliveryDays),
        vendorDiscountPercent: Number(form.vendorDiscountPercent) || 0,
        minStockAlert:       Number(form.minStockAlert) || 5,
        productCategory:     form.productCategory || "GENERAL",
        parameterValues:     JSON.stringify(filteredParamValues),
      };
      if (form.manufacturingDate) payload.manufacturingDate = form.manufacturingDate;
      if (form.expiryDate)        payload.expiryDate = form.expiryDate;
      if (form.clothingSizes?.length > 0) payload.clothingSizes = JSON.stringify(form.clothingSizes);

      const res = await vendorAPI.createProduct(payload);
      const productId = res.data?.data?._id;
      setCreatedProductId(productId);
      markDone(1);
      showToast({ message: "Product created! Add attributes next.", type: "success" });
      if (categoryAttributes.length > 0) { setStep(2); } else { markDone(2); setStep(3); }
    } catch (err) {
      showToast({ message: err?.response?.data?.message || "Failed to create product", type: "error" });
    } finally { setLoading(false); }
  };

  const handleAddAttributes = async () => {
    const attrsArray = Object.entries(attributes).filter(([, v]) => v !== "").map(([code, value]) => ({ code, value }));
    if (attrsArray.length === 0) { markDone(2); setStep(3); return; }
    setLoading(true);
    try {
      await vendorAPI.addProductAttributes(createdProductId, { attributes: attrsArray });
      markDone(2);
      showToast({ message: "Attributes saved!", type: "success" });
      setStep(3);
    } catch (err) {
      showToast({ message: err?.response?.data?.message || "Failed to save attributes", type: "error" });
    } finally { setLoading(false); }
  };

  const handleImagesDone = async () => {
    if (images.length === 0) { markDone(3); setStep(4); return; }
    const formData = new FormData();
    images.forEach((img) => formData.append("images", img));
    setLoading(true);
    try {
      await vendorAPI.uploadProductImages(createdProductId, formData);
      markDone(3);
      showToast({ message: "Images uploaded!", type: "success" });
      setStep(4);
    } catch (err) {
      showToast({ message: err?.response?.data?.message || "Image upload failed", type: "error" });
    } finally { setLoading(false); }
  };

  const handleFinish = () => {
    showToast({ message: "🎉 Product listed on TradeSphere!", type: "success" });
    navigate("/vendor/products");
  };

  return (
    <div className="min-h-screen relative" style={{ background: "#f7f7f8" }}>
      <FloatingOrbs />
      <div className="relative z-10 max-w-2xl mx-auto px-4 py-12">
        <button onClick={() => navigate("/vendor/products")} className="flex items-center gap-2 text-sm text-ink-500 hover:text-ink-900 mb-8 transition-colors duration-200 group">
          <span className="group-hover:-translate-x-1 transition-transform duration-200">←</span>Back to Products
        </button>
        <div className="mb-10">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-sm font-bold" style={{ background: "linear-gradient(135deg,#131318,#3e3e48)" }}>+</div>
            <h1 className="text-3xl font-bold text-ink-900 font-display tracking-tight">New Product</h1>
          </div>
          <p className="text-ink-500 text-sm">Complete all steps to list your product on TradeSphere marketplace.</p>
        </div>
        <StepRail currentStep={step} completedSteps={completedSteps} />

        <div className="bg-white rounded-3xl shadow-sm border border-ink-200 overflow-hidden">
          <div className="px-8 pt-8 pb-6 border-b border-ink-100">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-ink-400 mb-1">Step {step} of {STEPS.length}</p>
                <h2 className="text-xl font-bold text-ink-900 font-display">{STEPS[step - 1].label}</h2>
              </div>
              <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: "#f0fdfa", border: "2px solid #ccfbf1" }}>
                <span className="text-lg text-brand-600">{STEPS[step - 1].icon}</span>
              </div>
            </div>
          </div>

          <div className="px-8 py-8">
            {/* ─── STEP 1: Details ─────────────────────────────────────────── */}
            {step === 1 && (
              <form onSubmit={handleCreateProduct} className="space-y-6">
                <div>
                  <FieldLabel required>Product Title</FieldLabel>
                  <StyledInput type="text" name="title" value={form.title} onChange={handleChange} placeholder="e.g. Premium Organic Cotton T-Shirt" required />
                </div>

                <div>
                  <FieldLabel required>Category</FieldLabel>
                  <CategoryTextInput
                    categories={allCategories}
                    value={form.categoryId}
                    onChange={(id) => setForm(f => ({ ...f, categoryId: id }))}
                    onCategorySelect={(cat) => setForm(f => ({ ...f, categoryId: cat._id }))}
                  />
                  <p className="text-[11px] text-ink-400 mt-1.5">Start typing — AI will suggest and auto-correct spelling</p>
                </div>

                {/* ── AI Scoring Parameters (optional) ─────────────────────── */}
                {aiParameters.length > 0 && (
                  <div className="rounded-2xl border-2 border-brand-100 bg-gradient-to-br from-brand-50/50 to-purple-50/30 overflow-hidden">
                    <div className="px-5 py-4 border-b border-brand-100 flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-brand-600 flex items-center justify-center text-white shrink-0">
                        <Bot size={15} />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-ink-900">AI Quality Parameters</p>
                        <p className="text-[11px] text-brand-600 font-medium">
                          Optional — fill these to get an AI quality score (0–5 pts)
                        </p>
                      </div>
                    </div>
                    <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {aiParameters.map((param) => {
                        const val = parameterValues[param.code] || "";
                        const filledNum = Number(val);
                        const isPositive = param.aiInfluence === "positive";
                        const hasValue = val !== "" && !isNaN(filledNum);
                        const normalizedScore = hasValue
                          ? isPositive
                            ? Math.min(filledNum / param.aiLimitValue, 1)
                            : Math.max(0, 1 - filledNum / param.aiLimitValue)
                          : null;

                        return (
                          <div key={param.code} className="bg-white rounded-xl border border-ink-100 p-3 shadow-sm">
                            <div className="flex items-center justify-between mb-2">
                              <label className="text-[11px] font-bold text-ink-600 uppercase tracking-wider">
                                {param.label}
                                {param.unit && <span className="ml-1 normal-case font-normal text-ink-400">({param.unit})</span>}
                              </label>
                              <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full flex items-center gap-0.5 ${isPositive ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
                                {isPositive ? <TrendingUp size={9} /> : <TrendingDown size={9} />}
                                {isPositive ? "positive" : "negative"}
                              </span>
                            </div>
                            <input
                              type="number"
                              value={val}
                              onChange={(e) => handleParamChange(param.code, e.target.value)}
                              placeholder={`e.g. ${Math.round(param.aiLimitValue * 0.8)}`}
                              className="w-full px-3 py-2 rounded-lg border-2 border-ink-200 text-sm focus:border-brand-500 focus:outline-none transition-all"
                            />
                            <div className="flex items-center justify-between mt-1.5 text-[10px] text-ink-400">
                              <span>Limit: {param.aiLimitValue} · Weight: {param.aiIntensity}/10</span>
                              {normalizedScore !== null && (
                                <span className={`font-bold ${normalizedScore >= 0.7 ? "text-green-600" : normalizedScore >= 0.4 ? "text-amber-600" : "text-red-500"}`}>
                                  {Math.round(normalizedScore * 100)}%
                                </span>
                              )}
                            </div>
                            {/* Mini progress bar */}
                            {normalizedScore !== null && (
                              <div className="mt-1.5 h-1 rounded-full bg-ink-100 overflow-hidden">
                                <div
                                  className="h-full rounded-full transition-all duration-500"
                                  style={{
                                    width: `${normalizedScore * 100}%`,
                                    background: normalizedScore >= 0.7 ? "#10b981" : normalizedScore >= 0.4 ? "#f59e0b" : "#ef4444",
                                  }}
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <p className="px-5 pb-4 text-[11px] text-brand-700 italic">
                      These fields are optional — not filling them won't block product creation, but will lower your AI quality score.
                    </p>
                  </div>
                )}

                <div>
                  <FieldLabel hint="Optional">Description</FieldLabel>
                  <StyledTextarea name="description" rows={4} value={form.description} onChange={handleChange} placeholder="Describe your product — materials, key features, use cases..." />
                </div>

                {/* Live Score Preview */}
                {(form.title || form.description || Object.values(parameterValues).some(v => v !== "")) && (
                  <AIScorePreview
                    title={form.title}
                    description={form.description}
                    productCategory={form.productCategory || "GENERAL"}
                    categoryId={form.categoryId || undefined}
                    parameterValues={parameterValues}
                    aiParams={aiParameters}
                  />
                )}

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <FieldLabel required hint="₹ INR">Price</FieldLabel>
                    <div className="relative">
                      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-400 text-sm font-semibold">₹</span>
                      <StyledInput type="number" name="price" value={form.price} onChange={handleChange} placeholder="0.00" min="0" className="pl-8" required />
                    </div>
                  </div>
                  <div>
                    <FieldLabel required hint="units">Stock</FieldLabel>
                    <StyledInput type="number" name="stock" value={form.stock} onChange={handleChange} placeholder="0" min="0" required />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <FieldLabel hint="0 = no discount">Vendor Discount %</FieldLabel>
                    <div className="relative">
                      <StyledInput type="number" name="vendorDiscountPercent" value={form.vendorDiscountPercent || ""} onChange={handleChange} placeholder="0" min="0" max="100" />
                      <span className="absolute right-4 top-1/2 -translate-y-1/2 text-ink-400 text-sm">%</span>
                    </div>
                  </div>
                  <div>
                    <FieldLabel hint="units">Low Stock Alert At</FieldLabel>
                    <StyledInput type="number" name="minStockAlert" value={form.minStockAlert || ""} onChange={handleChange} placeholder="5" min="0" />
                  </div>
                </div>

                <div>
                  <FieldLabel hint="Required for perishables">Product Dates</FieldLabel>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <div className="text-xs text-ink-400 mb-1.5">Manufacturing Date</div>
                      <StyledInput type="date" name="manufacturingDate" value={form.manufacturingDate} onChange={handleChange} max={new Date().toISOString().split("T")[0]} />
                    </div>
                    <div>
                      <div className="text-xs text-ink-400 mb-1.5">Expiry / Best Before</div>
                      <StyledInput type="date" name="expiryDate" value={form.expiryDate} onChange={handleChange} min={form.manufacturingDate || new Date().toISOString().split("T")[0]} />
                    </div>
                  </div>
                </div>

                <div>
                  <FieldLabel required>Delivery Window</FieldLabel>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <div className="text-xs text-ink-400 mb-1.5">Minimum days</div>
                      <StyledInput type="number" name="minDeliveryDays" value={form.minDeliveryDays} onChange={handleChange} min="1" required />
                    </div>
                    <div>
                      <div className="text-xs text-ink-400 mb-1.5">Maximum days</div>
                      <StyledInput type="number" name="maxDeliveryDays" value={form.maxDeliveryDays} onChange={handleChange} min="1" required />
                    </div>
                  </div>
                </div>

                {isClothCategory && (
                  <div>
                    <FieldLabel hint="Select all that apply">Available Sizes</FieldLabel>
                    <div className="flex flex-wrap gap-2 mt-1">
                      {["XS","S","M","L","XL","XXL","XXXL","FREE SIZE","28","30","32","34","36","38","40","42","44","46"].map((size) => {
                        const selected = (form.clothingSizes || []).includes(size);
                        return (
                          <button key={size} type="button"
                            onClick={() => {
                              const cur = form.clothingSizes || [];
                              setForm({ ...form, clothingSizes: selected ? cur.filter(s => s !== size) : [...cur, size] });
                            }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border-2 transition-all duration-200 ${selected ? "border-ink-900 bg-ink-900 text-white" : "border-ink-200 text-ink-500 hover:border-ink-400"}`}>
                            {size}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <PrimaryButton type="submit" loading={loading}>
                  {loading ? "Creating Product…" : "Create Product & Continue →"}
                </PrimaryButton>
              </form>
            )}

            {/* ─── STEP 2: Attributes ──────────────────────────────────────── */}
            {step === 2 && (
              <div className="space-y-6">
                {categoryAttributes.length === 0 ? (
                  <div className="text-center py-8">
                    <div className="text-4xl mb-3">⬡</div>
                    <p className="text-ink-500 text-sm">No attributes defined for this category.</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <p className="text-xs text-ink-400">Fill in the specifications for your product. Required fields are marked with *.</p>
                    {categoryAttributes.filter((attr) => !attr.isAIParameter).map((attr) => (
                      <div key={attr.code}>
                        <FieldLabel required={attr.required} hint={attr.unit || undefined}>
                          {attr.label}
                          {attr.isAIParameter && (
                            <span className="ml-2 text-[9px] font-bold bg-brand-100 text-brand-700 px-1.5 py-0.5 rounded-full normal-case tracking-normal flex items-center gap-0.5 inline-flex">
                              <Bot size={9} /> AI param
                            </span>
                          )}
                        </FieldLabel>
                        {attr.dataType === "boolean" ? (
                          <div className="flex gap-3">
                            {["true", "false"].map((v) => (
                              <button key={v} type="button"
                                onClick={() => setAttributes(a => ({ ...a, [attr.code]: v }))}
                                className={`flex-1 py-2.5 rounded-xl border-2 text-sm font-semibold transition-all ${attributes[attr.code] === v ? "border-ink-900 bg-ink-900 text-white" : "border-ink-200 text-ink-500 hover:border-ink-400"}`}>
                                {v === "true" ? "Yes" : "No"}
                              </button>
                            ))}
                          </div>
                        ) : attr.dataType === "enum" ? (
                          <StyledSelect value={attributes[attr.code] || ""} onChange={(e) => setAttributes(a => ({ ...a, [attr.code]: e.target.value }))}>
                            <option value="">Select {attr.label}</option>
                            {(attr.options || []).map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                          </StyledSelect>
                        ) : (
                          <StyledInput
                            type={attr.dataType === "number" ? "number" : "text"}
                            value={attributes[attr.code] || ""}
                            onChange={(e) => setAttributes(a => ({ ...a, [attr.code]: e.target.value }))}
                            placeholder={`Enter ${attr.label.toLowerCase()}${attr.unit ? ` (${attr.unit})` : ""}`}
                          />
                        )}
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex gap-3 pt-2">
                  <PrimaryButton onClick={handleAddAttributes} loading={loading}>
                    {loading ? "Saving…" : "Save Attributes & Continue →"}
                  </PrimaryButton>
                  <GhostButton onClick={() => { markDone(2); setStep(3); }}>Skip</GhostButton>
                </div>
              </div>
            )}

            {/* ─── STEP 3: Images ──────────────────────────────────────────── */}
            {step === 3 && (
              <div className="space-y-6">
                <ImageDropZone
                  images={images}
                  onAdd={(files) => setImages(prev => [...prev, ...files].slice(0, 5))}
                  onRemove={(i) => setImages(prev => prev.filter((_, idx) => idx !== i))}
                />
                <div className="flex gap-3 pt-2">
                  <PrimaryButton onClick={handleImagesDone} loading={loading}>
                    {loading ? "Uploading…" : images.length === 0 ? "Skip & Continue →" : "Upload & Continue →"}
                  </PrimaryButton>
                </div>
              </div>
            )}

            {/* ─── STEP 4: Review ──────────────────────────────────────────── */}
            {step === 4 && (
              <div className="space-y-6">
                <div className="rounded-2xl bg-green-50 border border-green-200 p-5 flex items-start gap-4">
                  <div className="w-10 h-10 rounded-xl bg-green-500 flex items-center justify-center text-white shrink-0">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M20 6L9 17l-5-5" /></svg>
                  </div>
                  <div>
                    <p className="font-bold text-green-900 text-sm">Product Created Successfully!</p>
                    <p className="text-xs text-green-700 mt-1 leading-relaxed">
                      Your product is now pending admin approval. Once approved it will appear on the marketplace.
                      Your AI score has been calculated based on your description and AI parameters.
                    </p>
                  </div>
                </div>

                {/* Rating system explanation */}
                <div className="rounded-2xl border border-ink-200 overflow-hidden">
                  <div className="px-5 py-3 bg-ink-50 border-b border-ink-100">
                    <p className="text-xs font-bold text-ink-500 uppercase tracking-wider">Your Product Score (out of 10)</p>
                  </div>
                  <div className="p-5 space-y-3">
                    {[
                      ["🤖 AI Parameters", "0–5 pts", "Calculated from the attribute values you filled", "Calculated now"],
                      ["📝 Description",   "0–1 pts", "Title & description quality",                    "Calculated now"],
                      ["⭐ Buyer Rating",   "0–3 pts", "Average buyer stars (1-5 → scaled to 0-3)",     "Added after sales"],
                      ["↩️ Return Rate",   "0–2 pts", "Lower return rate = higher score",               "Added after sales"],
                    ].map(([label, pts, desc, when]) => (
                      <div key={label} className="flex items-start gap-3">
                        <div className="w-8 h-8 rounded-lg bg-ink-100 flex items-center justify-center text-sm shrink-0">{label.split(" ")[0]}</div>
                        <div className="flex-1">
                          <div className="flex items-center justify-between">
                            <p className="text-xs font-bold text-ink-800">{label.slice(2)}</p>
                            <span className="text-xs font-bold text-brand-600">{pts}</span>
                          </div>
                          <p className="text-[11px] text-ink-400 mt-0.5">{desc}</p>
                        </div>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold shrink-0 ${when === "Calculated now" ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}>
                          {when}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <PrimaryButton onClick={handleFinish}>
                  🎉 Go to My Products
                </PrimaryButton>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
