/**
 * VendorSetup.jsx
 * Step 1 — Business Profile  (vendor type: SOLO or ORGANIZATION)
 * Step 2 — Shop Address      (Leaflet map pin — coordinates saved to vendor.shopLocation)
 * Step 3 — Verification Docs (Aadhaar + PAN required, Shop Licence optional)
 */

import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { vendorAPI, userAPI } from "../../services/apis/index";
import { useNavigate } from "react-router-dom";
import { useToastStore } from "../../store/toastStore";
import { useAuthStore } from "../../store/authStore";
import Card from "../../components/ui/Card";
import Input from "../../components/ui/Input";
import AddressFormWithMap from "../../components/map/AddressFormWithMap";
import { validateWithCache, vendorAddressSchema, vendorSetupProfileSchema } from "../../lib/validators";

/* ── Vendor Type Card ────────────────────────────────────────────────────── */
function VendorTypeCard({ type, selected, onSelect }) {
  const config = {
    SOLO: {
      icon: "🧑‍💼",
      label: "Solo Vendor",
      tagline: "Individual seller / freelancer",
      perks: ["Single owner", "PAN-based KYC", "Simple setup"],
      color: selected ? "border-brand-500 bg-brand-50 shadow-md" : "border-ink-200 bg-white hover:border-brand-300",
      labelColor: selected ? "text-brand-700" : "text-ink-800",
    },
    ORGANIZATION: {
      icon: "🏢",
      label: "Organization",
      tagline: "Registered business / company",
      perks: ["Business entity", "Owner details required", "GST-ready"],
      color: selected ? "border-brand-500 bg-brand-50 shadow-md" : "border-ink-200 bg-white hover:border-brand-300",
      labelColor: selected ? "text-brand-700" : "text-ink-800",
    },
  };

  const c = config[type];

  return (
    <button
      type="button"
      onClick={() => onSelect(type)}
      className={`flex-1 rounded-2xl border-2 p-5 text-left transition-all duration-200 ${c.color}`}
    >
      <div className="flex items-start gap-3">
        <span className="text-3xl leading-none mt-0.5">{c.icon}</span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <span className={`text-base font-bold ${c.labelColor}`}>{c.label}</span>
            {selected && (
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-brand-500">
                <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                  <path d="M2 5l2.5 2.5L8 3" stroke="white" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </span>
            )}
          </div>
          <p className="text-xs text-ink-400 mb-3">{c.tagline}</p>
          <ul className="space-y-1">
            {c.perks.map((p) => (
              <li key={p} className="flex items-center gap-1.5 text-xs text-ink-500">
                <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${selected ? "bg-brand-400" : "bg-ink-300"}`} />
                {p}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </button>
  );
}

/* ── Document slot component ─────────────────────────────────────────────── */
function DocSlot({ label, docKey, required, icon, file, onSelect, onRemove }) {
  const inputId = `doc-${docKey}`;
  return (
    <div className={`rounded-2xl border-2 p-4 transition-all ${
      file
        ? "border-green-400 bg-green-50"
        : required
        ? "border-amber-300 bg-amber-50"
        : "border-ink-200 bg-sand-50 hover:border-ink-300"
    }`}>
      <div className="flex items-center gap-3 mb-3">
        <span className="text-2xl">{icon}</span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold text-ink-900">
            {label}
            {required && <span className="ml-1 text-red-500 text-xs">*required</span>}
          </p>
          {!file && (
            <p className="text-xs text-ink-400 mt-0.5">JPEG, PNG or WebP · max 10 MB</p>
          )}
        </div>
        {file && (
          <button type="button" onClick={() => onRemove(docKey)}
            className="text-xs text-red-400 hover:text-red-600 font-semibold flex items-center gap-1">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
            Remove
          </button>
        )}
      </div>

      {file ? (
        <div className="relative rounded-xl overflow-hidden border border-green-200">
          <img
            src={URL.createObjectURL(file)}
            alt={label}
            className="w-full h-36 object-cover"
          />
          <div className="absolute bottom-0 left-0 right-0 bg-green-800/70 text-white text-xs px-3 py-1.5 flex items-center gap-1.5">
            <span>✓</span>
            <span className="truncate">{file.name}</span>
          </div>
        </div>
      ) : (
        <label htmlFor={inputId}
          className="flex flex-col items-center justify-center gap-2 cursor-pointer border-2 border-dashed border-ink-200 rounded-xl h-32 hover:border-brand-400 hover:bg-brand-50 transition-all">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-ink-300">
            <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/>
            <polyline points="17 8 12 3 7 8"/>
            <line x1="12" y1="3" x2="12" y2="15"/>
          </svg>
          <span className="text-xs font-semibold text-ink-400">Click to upload</span>
          <input id={inputId} type="file" accept="image/jpeg,image/jpg,image/png,image/webp"
            className="sr-only" onChange={(e) => { if (e.target.files?.[0]) onSelect(docKey, e.target.files[0]); }} />
        </label>
      )}
    </div>
  );
}

/* ── Main component ──────────────────────────────────────────────────────── */
export default function VendorSetup() {
  const navigate   = useNavigate();
  const showToast  = useToastStore((s) => s.showToast);
  const loginStore = useAuthStore((s) => s.login);
  const storeUser  = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  const [step, setStep] = useState(1);
  const [vendorId, setVendorId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});

  // ── Profile state — vendorType added, org fields added ──────────────────
  const [profile, setProfile] = useState({
    vendorType: "SOLO",            // "SOLO" | "ORGANIZATION"
    shopName: "",
    businessType: "RETAIL",
    panNumber: "",
    gstNumber: "",
    // Organization-only
    orgOwnerName: "",
    orgOwnerPhone: "",
    // Delivery settings
    freeDeliveryDistanceKm: "5",
    deliveryChargePerKm: "10",
  });

  const isOrg = profile.vendorType === "ORGANIZATION";

  const setField = (key, val) => setProfile((p) => ({ ...p, [key]: val }));

  const { data: existingVendor } = useQuery({
    queryKey: ["vendor", "setup", "profile"],
    queryFn: () => vendorAPI.getProfile().then((res) => res.data?.data || null),
    retry: 0,
    staleTime: 5 * 60 * 1000,
  });

  // ── Restore state on refresh — load existing vendor if any ─────────────
  useEffect(() => {
    async function restoreVendorState() {
      try {
        const v = existingVendor;
        if (!v) return;

        setVendorId(v._id);
        setProfile({
          vendorType:               v.vendorType              || "SOLO",
          shopName:                 v.shopName                || "",
          businessType:             v.businessType            || "RETAIL",
          panNumber:                v.panNumber               || "",
          gstNumber:                v.gstNumber               || "",
          orgOwnerName:             v.orgOwnerName            || "",
          orgOwnerPhone:            v.orgOwnerPhone           || "",
          freeDeliveryDistanceKm:   String(v.freeDeliveryDistanceKm  ?? "5"),
          deliveryChargePerKm:      String(v.deliveryChargePerKm     ?? "10"),
        });

        // Determine which step to restore to
        const hasAddress = v.businessAddresses?.length > 0 || v.shopLocation?.lat;
        if (hasAddress) {
          // Address saved → jump to docs step
          setStep(3);
        } else {
          // Profile saved but no address yet
          setStep(2);
        }
      } catch {
        // No existing vendor → stay on step 1 (fresh setup)
      }
    }
    restoreVendorState();
  }, [existingVendor]);

  // Structured docs: { aadhaar: File|null, pan: File|null, shopLicence: File|null }
  const [docs, setDocs] = useState({ aadhaar: null, pan: null, shopLicence: null });

  const handleDocSelect = (key, file) => setDocs((d) => ({ ...d, [key]: file }));
  const handleDocRemove = (key) => setDocs((d) => ({ ...d, [key]: null }));

  // ── Step 1: Create vendor profile ───────────────────────────────────────
  const handleCreateProfile = async (e) => {
    e.preventDefault();
    const validation = validateWithCache(vendorSetupProfileSchema, profile);
    if (!validation.success) {
      setFieldErrors(validation.errors || {});
      const first = Object.values(validation.errors || {})[0]?.[0];
      if (first) showToast({ message: first, type: "error" });
      return;
    }
    setFieldErrors({});

    setLoading(true);
    try {
      const payload = {
        vendorType: profile.vendorType,
        shopName: profile.shopName.trim(),
        businessType: profile.businessType,
        panNumber: profile.panNumber.trim().toUpperCase(),
        gstNumber: profile.gstNumber.trim() || undefined,
        freeDeliveryDistanceKm: Number(profile.freeDeliveryDistanceKm) || 0,
        deliveryChargePerKm: Number(profile.deliveryChargePerKm) || 0,
      };

      if (isOrg) {
        payload.orgOwnerName  = profile.orgOwnerName.trim();
        payload.orgOwnerPhone = profile.orgOwnerPhone.trim();
      }

      // Backend returns 200 (update existing) or 201 (new) — both include vendor in data
      const res = await vendorAPI.createProfile(payload);
      const savedVendor = res.data?.data;
      setVendorId(savedVendor?._id);
      queryClient.setQueryData(["vendor", "setup", "profile"], savedVendor);
      showToast({ message: "Profile saved! Now pin your shop on the map.", type: "success" });
      setStep(2);
    } catch (err) {
      showToast({ message: err?.response?.data?.message || err.message || "Failed to save profile", type: "error" });
    } finally {
      setLoading(false);
    }
  };

  // ── Step 2: Create & attach address ─────────────────────────────────────
  const handleCreateAddress = async (addressData) => {
    const validation = validateWithCache(vendorAddressSchema, addressData);
    if (!validation.success) {
      const first = Object.values(validation.errors || {})[0]?.[0];
      if (first) showToast({ message: first, type: "error" });
      return;
    }
    setLoading(true);
    try {
      const addrRes = await userAPI.createAddress({
        ...addressData,
        addressType: "SHOP",
        location: addressData.location?.lat ? addressData.location : undefined,
      });
      const newAddressId = addrRes.data?.data?._id;

      const attachRes = await vendorAPI.attachAddress(vendorId, { addressId: newAddressId });
      const syncedLocation = attachRes.data?.data?.shopLocation;

      if (syncedLocation?.lat) {
        showToast({ message: `Shop pinned at ${syncedLocation.lat.toFixed(5)}, ${syncedLocation.lng.toFixed(5)}. Upload documents next!`, type: "success" });
      } else {
        showToast({ message: "Shop address saved! Upload documents next.", type: "success" });
      }
      setStep(3);
    } catch (err) {
      showToast({ message: err?.response?.data?.message || err.message || "Failed to save address", type: "error" });
    } finally {
      setLoading(false);
    }
  };

  // ── Step 3: Upload verification documents ───────────────────────────────
  const handleUploadDocuments = async () => {
    if (!docs.aadhaar) { showToast({ message: "Aadhaar card is required", type: "error" }); return; }
    if (!docs.pan)     { showToast({ message: "PAN card is required",     type: "error" }); return; }

    setLoading(true);
    try {
      const formData = new FormData();
      const keys = ["aadhaar", "pan", "shopLicence"];
      const labels = [];
      keys.forEach((key) => {
        if (docs[key]) { formData.append("documents", docs[key]); labels.push(key); }
      });
      formData.append("docLabels", JSON.stringify(labels));

      await vendorAPI.uploadDocuments(formData);
      // Update auth store so ProtectedRoute sees VENDOR role immediately
      if (storeUser) loginStore({ user: { ...storeUser, role: "VENDOR" }, role: "VENDOR" });
      showToast({ message: "Documents submitted! Your account is under review.", type: "success" });
      navigate("/vendor/dashboard");
    } catch (err) {
      showToast({ message: err?.response?.data?.message || err.message || "Document upload failed", type: "error" });
    } finally {
      setLoading(false);
    }
  };

  const steps = ["Business Profile", "Shop Address", "Verification Docs"];
  const completedDocs = Object.values(docs).filter(Boolean).length;
  const requiredDone  = docs.aadhaar && docs.pan;

  return (
    <div className="min-h-screen bg-ink-50 px-4 py-12">
      <div className="max-w-2xl mx-auto">

        {/* Page title */}
        <div className="mb-10 text-center">
          <h1 className="text-4xl font-bold text-ink-900 mb-2">Set up your vendor profile</h1>
          <p className="text-ink-500">Complete these steps to start selling on TradeSphere.</p>
        </div>

        {/* Step indicator */}
        <div className="flex items-center justify-center gap-2 mb-10">
          {steps.map((label, i) => (
            <div key={i} className="flex items-center gap-2">
              <div className="flex flex-col items-center">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-all ${
                  step === i + 1 ? "bg-black text-white shadow-md" :
                  step > i + 1  ? "bg-emerald-500 text-white" : "bg-ink-200 text-ink-500"
                }`}>
                  {step > i + 1 ? "✓" : i + 1}
                </div>
                <span className="text-xs text-ink-500 mt-1 whitespace-nowrap">{label}</span>
              </div>
              {i < 2 && <div className={`w-12 h-px mb-4 transition-all ${step > i + 1 ? "bg-emerald-400" : "bg-ink-300"}`} />}
            </div>
          ))}
        </div>

        <Card className="p-8 border-2 border-ink-200">

          {/* ════════════════════════════════════════════════════════════════
              STEP 1 — Business Profile
          ════════════════════════════════════════════════════════════════ */}
          {step === 1 && (
            <form onSubmit={handleCreateProfile} className="space-y-6">
              <h2 className="text-xl font-semibold text-ink-900">Business Profile</h2>

              {/* ── Vendor Type Selector ───────────────────────────────── */}
              <div>
                <label className="block text-sm font-semibold text-ink-700 mb-3">
                  Vendor Type <span className="text-red-500">*</span>
                </label>
                <div className="flex gap-3">
                  <VendorTypeCard
                    type="SOLO"
                    selected={profile.vendorType === "SOLO"}
                    onSelect={(t) => setField("vendorType", t)}
                  />
                  <VendorTypeCard
                    type="ORGANIZATION"
                    selected={profile.vendorType === "ORGANIZATION"}
                    onSelect={(t) => setField("vendorType", t)}
                  />
                </div>
                {/* Context hint */}
                <p className="text-xs text-ink-400 mt-2">
                  {profile.vendorType === "SOLO"
                    ? "🧑‍💼 For individuals — a self-run shop, freelancer, or sole proprietor."
                    : "🏢 For registered businesses — includes partnership firms, LLPs, and companies."}
                </p>
              </div>

              {/* Divider */}
              <div className="border-t border-ink-100" />

              {/* ── Common fields ──────────────────────────────────────── */}
              <Input
                label="Shop Name *"
                placeholder="Your shop or business name"
                value={profile.shopName}
                onChange={(e) => setField("shopName", e.target.value)}
              />

              <div>
                <label className="block text-sm font-medium text-ink-700 mb-2">Business Type *</label>
                <select
                  value={profile.businessType}
                  onChange={(e) => setField("businessType", e.target.value)}
                  className="w-full rounded-xl border border-ink-300 px-4 py-3 focus:outline-none focus:ring-2 focus:ring-black transition"
                >
                  <option value="RETAIL">Retail</option>
                  <option value="WHOLESALE">Wholesale</option>
                  <option value="MANUFACTURER">Manufacturer</option>
                  <option value="DISTRIBUTOR">Distributor</option>
                </select>
              </div>

              <Input
                label="PAN Number *"
                placeholder="e.g. ABCDE1234F"
                value={profile.panNumber}
                onChange={(e) => setField("panNumber", e.target.value.toUpperCase())}
              />

              <Input
                label="GST Number (optional)"
                placeholder="e.g. 22AAAAA0000A1Z5"
                value={profile.gstNumber}
                onChange={(e) => setField("gstNumber", e.target.value.toUpperCase())}
              />

              {/* ── Organization-only fields ───────────────────────────── */}
              {isOrg && (
                <div className="rounded-2xl border-2 border-brand-200 bg-brand-50 p-5 space-y-4">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-lg">🏢</span>
                    <p className="text-sm font-bold text-brand-800">Organization Details</p>
                  </div>
                  <p className="text-xs text-brand-600 -mt-1">
                    Required for registered businesses. This information is used for KYC and legal verification.
                  </p>
                  <Input
                    label="Authorized Owner / Director Name *"
                    placeholder="Full legal name of owner or director"
                    value={profile.orgOwnerName}
                    onChange={(e) => setField("orgOwnerName", e.target.value)}
                  />
                  <Input
                    label="Owner / Director Phone *"
                    placeholder="10-digit mobile number"
                    type="tel"
                    maxLength={10}
                    value={profile.orgOwnerPhone}
                    onChange={(e) => setField("orgOwnerPhone", e.target.value.replace(/\D/g, "").slice(0, 10))}
                  />
                </div>
              )}

              {/* ── Delivery settings ──────────────────────────────────── */}
              <div className="grid grid-cols-2 gap-4">
                <Input
                  label="Free delivery distance (km)"
                  type="number"
                  min="0"
                  value={profile.freeDeliveryDistanceKm}
                  onChange={(e) => setField("freeDeliveryDistanceKm", e.target.value)}
                />
                <Input
                  label="Delivery charge per km (₹)"
                  type="number"
                  min="0"
                  value={profile.deliveryChargePerKm}
                  onChange={(e) => setField("deliveryChargePerKm", e.target.value)}
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-black text-white py-3 rounded-xl font-medium hover:bg-ink-900 transition disabled:opacity-50"
              >
                {loading ? "Creating profile..." : "Next: Add address →"}
              </button>
            </form>
          )}

          {/* ════════════════════════════════════════════════════════════════
              STEP 2 — Shop Address with Leaflet Map
          ════════════════════════════════════════════════════════════════ */}
          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-xl font-semibold text-ink-900">Shop Address</h2>
                <p className="text-sm text-ink-500 mt-1">
                  Pin your shop on the map so buyers near you can find your products.
                </p>
              </div>
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-xs text-blue-800 flex items-start gap-2">
                <span>📍</span>
                <span>
                  <strong>Accuracy tip:</strong> After the map loads, drag the pin or click exactly on your shop building
                  for the most precise location. This is what buyers and delivery use.
                </span>
              </div>
              <AddressFormWithMap
                onSubmit={handleCreateAddress}
                loading={loading}
                initialData={{ addressType: "SHOP" }}
                submitLabel="Save & Continue →"
              />
              <button
                type="button"
                onClick={() => setStep(1)}
                className="mt-1 text-sm text-ink-400 hover:text-ink-600"
              >
                ← Back to Business Profile
              </button>
            </div>
          )}

          {/* ════════════════════════════════════════════════════════════════
              STEP 3 — Verification Documents
          ════════════════════════════════════════════════════════════════ */}
          {step === 3 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-semibold text-ink-900">Verification Documents</h2>
                <p className="text-ink-500 text-sm mt-1">
                  Upload clear photos or scans. Aadhaar and PAN are compulsory.
                </p>
              </div>

              {/* Org reminder banner */}
              {isOrg && (
                <div className="flex items-start gap-2 p-3 bg-brand-50 border border-brand-200 rounded-xl text-xs text-brand-800">
                  <span>🏢</span>
                  <span>
                    <strong>Organization KYC:</strong> Upload the owner/director's Aadhaar and PAN. A shop licence or GST certificate is recommended.
                  </span>
                </div>
              )}

              {/* Progress */}
              <div className="flex items-center gap-3 p-3 bg-sand-100 rounded-xl">
                <div className="flex gap-1">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className={`w-5 h-5 rounded-full text-xs flex items-center justify-center font-bold ${
                      completedDocs >= n ? "bg-emerald-500 text-white" : "bg-ink-200 text-ink-400"
                    }`}>
                      {completedDocs >= n ? "✓" : n}
                    </div>
                  ))}
                </div>
                <span className="text-sm text-ink-600 font-medium">
                  {completedDocs} / 3 documents uploaded
                  {requiredDone ? " — required docs done ✓" : " — 2 required remaining"}
                </span>
              </div>

              {/* Doc slots */}
              <div className="space-y-4">
                <DocSlot label="Aadhaar Card"         docKey="aadhaar"     required icon="🪪" file={docs.aadhaar}      onSelect={handleDocSelect} onRemove={handleDocRemove} />
                <DocSlot label="PAN Card"             docKey="pan"         required icon="💳" file={docs.pan}          onSelect={handleDocSelect} onRemove={handleDocRemove} />
                <DocSlot label="Shop / Trade Licence" docKey="shopLicence" required={false} icon="🏪" file={docs.shopLicence} onSelect={handleDocSelect} onRemove={handleDocRemove} />
              </div>

              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-800 flex items-start gap-2">
                <span>⚠️</span>
                <span>Your account will be under review for 24–48 hours after submission. We'll notify you on approval.</span>
              </div>

              <button
                onClick={handleUploadDocuments}
                disabled={loading || !requiredDone}
                className="w-full bg-black text-white py-3 rounded-xl font-medium hover:bg-ink-900 transition disabled:opacity-50"
              >
                {loading ? (
                  <span className="flex items-center justify-center gap-2">
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Uploading...
                  </span>
                ) : !requiredDone ? "Upload Aadhaar & PAN to continue" : "Submit for verification →"}
              </button>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="w-full mt-1 text-sm text-ink-400 hover:text-ink-600 text-center py-2"
              >
                ← Back to Shop Address
              </button>
            </div>
          )}

        </Card>
      </div>
    </div>
  );
};
