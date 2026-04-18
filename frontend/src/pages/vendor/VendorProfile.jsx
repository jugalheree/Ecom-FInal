/**
 * VendorProfile.jsx
 *
 * Full vendor profile panel:
 *  - View all personal + business info
 *  - Edit business details (shopName, businessType, delivery settings, GST, org info)
 *  - View / add / remove business addresses with full map interface
 */

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { vendorAPI, userAPI } from "../../services/apis/index";
import { useToastStore } from "../../store/toastStore";
import AddressFormWithMap from "../../components/map/AddressFormWithMap";
import { validateWithCache, vendorSetupProfileSchema } from "../../lib/validators";

/* ── helpers ── */
const Field = ({ label, value, fallback = "—" }) => (
  <div>
    <p className="text-xs font-semibold text-ink-400 uppercase tracking-wide mb-0.5">{label}</p>
    <p className="text-sm text-ink-800 font-medium">{value || fallback}</p>
  </div>
);

const SectionCard = ({ title, icon, children, action }) => (
  <div className="bg-white rounded-2xl border border-ink-100 shadow-sm overflow-hidden">
    <div className="flex items-center justify-between px-5 py-4 border-b border-ink-50">
      <div className="flex items-center gap-2">
        <span className="text-lg">{icon}</span>
        <h2 className="text-sm font-bold text-ink-900">{title}</h2>
      </div>
      {action}
    </div>
    <div className="p-5">{children}</div>
  </div>
);

const StatusBadge = ({ status }) => {
  const map = {
    APPROVED: { color: "bg-green-100 text-green-700 border-green-200", label: "✓ Approved" },
    PENDING:  { color: "bg-amber-100 text-amber-700 border-amber-200",  label: "⏳ Pending" },
    REJECTED: { color: "bg-red-100 text-red-700 border-red-200",        label: "✕ Rejected" },
  };
  const s = map[status] || map.PENDING;
  return (
    <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${s.color}`}>
      {s.label}
    </span>
  );
};

/* ── Edit Business Info Modal ── */
function EditProfileModal({ vendor, onClose, onSaved }) {
  const { showToast } = useToastStore();
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [form, setForm] = useState({
    shopName:               vendor.shopName || "",
    businessType:           vendor.businessType || "",
    gstNumber:              vendor.gstNumber || "",
    orgOwnerName:           vendor.orgOwnerName || "",
    orgOwnerPhone:          vendor.orgOwnerPhone || "",
    deliveryRadiusKm:       vendor.deliveryRadiusKm ?? 10,
    freeDeliveryDistanceKm: vendor.freeDeliveryDistanceKm ?? 0,
    deliveryChargePerKm:    vendor.deliveryChargePerKm ?? 0,
    isFastestDelivery:      vendor.isFastestDelivery ?? false,
    // ── ETA ranking ──
    isOpen:                 vendor.isOpen ?? true,
    deliverySpeed:          vendor.deliverySpeed ?? "medium",
  });

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const inp = "w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-black";

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validation = validateWithCache(vendorSetupProfileSchema, {
      vendorType: vendor.vendorType || "SOLO",
      ...form,
    });
    if (!validation.success) {
      setFieldErrors(validation.errors || {});
      showToast({ message: "Please fix the highlighted profile fields", type: "error" });
      return;
    }
    setLoading(true);
    try {
      await vendorAPI.updateProfile(form);
      showToast({ message: "Profile updated successfully", type: "success" });
      onSaved();
      onClose();
    } catch (err) {
      showToast({ message: err?.response?.data?.message || "Update failed", type: "error" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 sticky top-0 bg-white z-10">
          <h3 className="font-bold text-ink-900">Edit Business Profile</h3>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 text-gray-500 text-xl">✕</button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Shop Name */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Shop Name <span className="text-red-500">*</span></label>
            <input type="text" required value={form.shopName} onChange={e => { set("shopName", e.target.value); setFieldErrors((prev) => ({ ...prev, shopName: undefined })); }} className={inp} placeholder="Your shop name" />
            {fieldErrors.shopName?.[0] && <p className="mt-1 text-xs text-red-500">{fieldErrors.shopName[0]}</p>}
          </div>

          {/* Business Type */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Business Type <span className="text-red-500">*</span></label>
            <input type="text" required value={form.businessType} onChange={e => { set("businessType", e.target.value); setFieldErrors((prev) => ({ ...prev, businessType: undefined })); }} className={inp} placeholder="e.g. Retail, Wholesale, Electronics" />
            {fieldErrors.businessType?.[0] && <p className="mt-1 text-xs text-red-500">{fieldErrors.businessType[0]}</p>}
          </div>

          {/* GST */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">GST Number <span className="text-xs text-gray-400">(optional)</span></label>
            <input type="text" value={form.gstNumber} onChange={e => { set("gstNumber", e.target.value); setFieldErrors((prev) => ({ ...prev, gstNumber: undefined })); }} className={inp} placeholder="15-digit GST number" maxLength={15} />
            {fieldErrors.gstNumber?.[0] && <p className="mt-1 text-xs text-red-500">{fieldErrors.gstNumber[0]}</p>}
          </div>

          {/* Org fields — only if ORGANIZATION */}
          {vendor.vendorType === "ORGANIZATION" && (
            <>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Owner Name</label>
                <input type="text" value={form.orgOwnerName} onChange={e => { set("orgOwnerName", e.target.value); setFieldErrors((prev) => ({ ...prev, orgOwnerName: undefined })); }} className={inp} />
                {fieldErrors.orgOwnerName?.[0] && <p className="mt-1 text-xs text-red-500">{fieldErrors.orgOwnerName[0]}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Owner Phone</label>
                <input type="tel" value={form.orgOwnerPhone} onChange={e => { set("orgOwnerPhone", e.target.value); setFieldErrors((prev) => ({ ...prev, orgOwnerPhone: undefined })); }} className={inp} maxLength={10} />
                {fieldErrors.orgOwnerPhone?.[0] && <p className="mt-1 text-xs text-red-500">{fieldErrors.orgOwnerPhone[0]}</p>}
              </div>
            </>
          )}

          {/* Delivery settings */}
          <div className="border-t border-gray-100 pt-4">
            <p className="text-xs font-bold text-ink-500 uppercase tracking-wide mb-3">Delivery Settings</p>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Radius (km)</label>
                <input type="number" min={1} max={200} value={form.deliveryRadiusKm}
                  onChange={e => set("deliveryRadiusKm", e.target.value)} className={inp} />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Free delivery (km)</label>
                <input type="number" min={0} value={form.freeDeliveryDistanceKm}
                  onChange={e => set("freeDeliveryDistanceKm", e.target.value)} className={inp} />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Charge/km (₹)</label>
                <input type="number" min={0} value={form.deliveryChargePerKm}
                  onChange={e => set("deliveryChargePerKm", e.target.value)} className={inp} />
              </div>
            </div>

            {/* Fastest Delivery Toggle */}
            <div className="mt-3 flex items-center justify-between bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-amber-900">⚡ Fastest Delivery</p>
                <p className="text-xs text-amber-700 mt-0.5">Show a "Fastest Delivery" badge on your public store page</p>
              </div>
              <button
                type="button"
                onClick={() => set("isFastestDelivery", !form.isFastestDelivery)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${
                  form.isFastestDelivery ? "bg-amber-500" : "bg-gray-300"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                    form.isFastestDelivery ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>

            {/* Shop Open / Closed toggle */}
            <div className={`mt-3 flex items-center justify-between rounded-xl border px-4 py-3 ${form.isOpen ? "bg-green-50 border-green-200" : "bg-red-50 border-red-200"}`}>
              <div>
                <p className={`text-sm font-semibold ${form.isOpen ? "text-green-900" : "text-red-900"}`}>
                  {form.isOpen ? "🟢 Shop is Open" : "🔴 Shop is Closed"}
                </p>
                <p className={`text-xs mt-0.5 ${form.isOpen ? "text-green-700" : "text-red-700"}`}>
                  {form.isOpen
                    ? "You appear in buyer searches and ETA rankings"
                    : "You are hidden from buyer searches until you reopen"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => set("isOpen", !form.isOpen)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${
                  form.isOpen ? "bg-green-500" : "bg-red-400"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                    form.isOpen ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>

            {/* Delivery Speed */}
            <div className="mt-3">
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wide mb-2">
                Fulfilment Speed
              </label>
              <p className="text-xs text-gray-400 mb-2">
                Used to estimate your delivery time shown to buyers. Pick honestly — it affects your ETA ranking.
              </p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { value: "fast",   label: "⚡ Fast",     sub: "+5 min",  ring: "ring-emerald-400 bg-emerald-50 border-emerald-300 text-emerald-800" },
                  { value: "medium", label: "🚚 Medium",   sub: "+10 min", ring: "ring-sky-400 bg-sky-50 border-sky-300 text-sky-800" },
                  { value: "slow",   label: "🐢 Slow",     sub: "+15 min", ring: "ring-stone-400 bg-stone-100 border-stone-300 text-stone-700" },
                ].map(opt => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => set("deliverySpeed", opt.value)}
                    className={`flex flex-col items-center py-2.5 px-2 rounded-xl border-2 text-xs font-semibold transition-all ${
                      form.deliverySpeed === opt.value
                        ? `ring-2 ${opt.ring}`
                        : "border-gray-200 bg-white text-gray-500 hover:border-gray-300"
                    }`}
                  >
                    <span className="text-base">{opt.label.split(" ")[0]}</span>
                    <span className="mt-0.5">{opt.label.split(" ").slice(1).join(" ")}</span>
                    <span className="text-[10px] opacity-60 mt-0.5">{opt.sub}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose}
              className="flex-1 border border-gray-300 text-gray-700 py-2.5 rounded-xl text-sm font-medium hover:bg-gray-50 transition">
              Cancel
            </button>
            <button type="submit" disabled={loading}
              className="flex-1 bg-black text-white py-2.5 rounded-xl text-sm font-medium hover:bg-gray-900 transition disabled:opacity-50">
              {loading ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ── Add Address Modal (uses AddressFormWithMap — same as registration) ── */
function AddAddressModal({ vendorId, onClose, onSaved }) {
  const { showToast } = useToastStore();
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (addressData) => {
    setLoading(true);
    try {
      // Step 1: Create address in user addresses
      const addrRes = await userAPI.createAddress(addressData);
      const addressId = addrRes.data?.data?._id;
      if (!addressId) throw new Error("Address creation failed");

      // Step 2: Attach address to vendor (also syncs shopLocation coordinates)
      await vendorAPI.attachAddress(vendorId, { addressId });

      showToast({ message: "Address added and linked to your shop", type: "success" });
      onSaved();
      onClose();
    } catch (err) {
      showToast({ message: err?.response?.data?.message || err.message || "Failed to add address", type: "error" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl w-full sm:max-w-lg shadow-2xl max-h-[95vh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 sticky top-0 bg-white z-10">
          <div>
            <h3 className="font-bold text-ink-900">Add Business Address</h3>
            <p className="text-xs text-gray-500 mt-0.5">Pin your shop on the map for accurate delivery radius</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 text-gray-500 text-xl">✕</button>
        </div>
        <div className="p-5">
          <AddressFormWithMap
            onSubmit={handleSubmit}
            onCancel={onClose}
            loading={loading}
            submitLabel="Add Address"
            initialData={{ addressType: "SHOP" }}
          />
        </div>
      </div>
    </div>
  );
}

/* ── Address Card ── */
function AddressCard({ address, onRemove }) {
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const { showToast } = useToastStore();

  const handleRemove = async () => {
    setRemoving(true);
    try {
      await onRemove(address._id);
    } catch {
      showToast({ message: "Failed to remove address", type: "error" });
      setRemoving(false);
      setConfirming(false);
    }
  };

  const typeEmoji = { SHOP: "🏪", HOME: "🏠", WAREHOUSE: "🏭" };

  return (
    <div className="border border-gray-200 rounded-2xl p-4 relative group">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <span className="text-xl flex-shrink-0 mt-0.5">{typeEmoji[address.addressType] || "📍"}</span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-brand-600 uppercase tracking-wide mb-1">{address.addressType}</p>
            <p className="text-sm font-medium text-ink-900">
              {[address.buildingNameOrNumber, address.landmark].filter(Boolean).join(", ")}
            </p>
            <p className="text-sm text-ink-600 mt-0.5">
              {[address.area, address.city, address.state].filter(Boolean).join(", ")}
            </p>
            <p className="text-xs text-ink-400 mt-0.5">
              {address.pincode} · {address.country}
            </p>
            {address.location?.lat && address.location?.lng && (
              <p className="text-xs text-green-600 mt-1.5 flex items-center gap-1">
                <span>📌</span>
                <span>
                  Coordinates: {address.location.lat.toFixed(6)}, {address.location.lng.toFixed(6)}
                </span>
              </p>
            )}
          </div>
        </div>

        {/* Remove button */}
        <div className="flex-shrink-0">
          {confirming ? (
            <div className="flex flex-col gap-1.5">
              <button onClick={handleRemove} disabled={removing}
                className="text-xs bg-red-500 text-white px-3 py-1.5 rounded-lg font-medium hover:bg-red-600 transition disabled:opacity-50">
                {removing ? "Removing..." : "Confirm"}
              </button>
              <button onClick={() => setConfirming(false)}
                className="text-xs text-gray-500 hover:text-gray-800 text-center">Cancel</button>
            </div>
          ) : (
            <button onClick={() => setConfirming(true)}
              className="opacity-0 group-hover:opacity-100 transition text-xs text-red-400 hover:text-red-600 border border-red-200 px-2.5 py-1.5 rounded-lg hover:bg-red-50">
              Remove
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   Main VendorProfile Component
═══════════════════════════════════════════════════════════════ */
export default function VendorProfile() {
  const { showToast } = useToastStore();
  const [showEditModal, setShowEditModal] = useState(false);
  const [showAddAddressModal, setShowAddAddressModal] = useState(false);
  const queryClient = useQueryClient();
  const { data, isLoading: loading, refetch: fetchProfile } = useQuery({
    queryKey: ["vendor", "full-profile"],
    queryFn: () => vendorAPI.getFullProfile().then((res) => res.data?.data || null),
    staleTime: 5 * 60 * 1000,
    onError: (err) => {
      showToast({ message: err?.response?.data?.message || "Failed to load profile", type: "error" });
    },
  });

  const handleRemoveAddress = async (addressId) => {
    try {
      await vendorAPI.removeAddress(addressId);
      showToast({ message: "Address removed", type: "success" });
      queryClient.invalidateQueries({ queryKey: ["vendor", "full-profile"] });
      await fetchProfile();
    } catch (err) {
      showToast({ message: err?.response?.data?.message || "Failed to remove address", type: "error" });
      throw err;
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-4 animate-pulse">
        {[1,2,3].map(i => (
          <div key={i} className="bg-white rounded-2xl border border-ink-100 h-40" />
        ))}
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-6 text-center text-ink-500">
        <p className="text-lg font-medium">Unable to load profile</p>
        <button onClick={fetchProfile} className="mt-3 text-sm text-brand-600 hover:underline">Try again</button>
      </div>
    );
  }

  const { vendor, user, verificationStatus, adminRemark } = data;

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto space-y-5">

      {/* ── Header ── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-display font-bold text-ink-900">My Profile</h1>
          <p className="text-sm text-ink-500 mt-0.5">Manage your business details and addresses</p>
        </div>
        <StatusBadge status={verificationStatus} />
      </div>

      {/* ── Rejection remark ── */}
      {verificationStatus === "REJECTED" && adminRemark && (
        <div className="bg-red-50 border border-red-200 rounded-2xl px-4 py-3 flex gap-3">
          <span className="text-red-500 text-lg flex-shrink-0">⚠️</span>
          <div>
            <p className="text-sm font-semibold text-red-700">Rejection Reason</p>
            <p className="text-sm text-red-600 mt-0.5">{adminRemark}</p>
          </div>
        </div>
      )}

      {/* ── Personal Info ── */}
      <SectionCard title="Personal Information" icon="👤">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          <Field label="Full Name" value={user?.name} />
          <Field label="Email" value={user?.email} />
          <Field label="Phone" value={user?.phone} />
          <Field label="Account Role" value={user?.role} />
          <Field label="Member Since" value={user?.createdAt ? new Date(user.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : null} />
        </div>
      </SectionCard>

      {/* ── Business Info ── */}
      <SectionCard
        title="Business Information"
        icon="🏪"
        action={
          <button
            onClick={() => setShowEditModal(true)}
            className="flex items-center gap-1.5 text-xs font-semibold text-brand-600 hover:text-brand-700 bg-brand-50 hover:bg-brand-100 border border-brand-200 px-3 py-1.5 rounded-xl transition">
            ✏️ Edit
          </button>
        }
      >
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          <Field label="Shop Name" value={vendor.shopName} />
          <Field label="Business Type" value={vendor.businessType} />
          <Field label="Vendor Type" value={vendor.vendorType} />
          <Field label="PAN Number" value={vendor.panNumber} />
          <Field label="GST Number" value={vendor.gstNumber} />
          <Field label="Status" value={vendor.isActive ? "✅ Active" : "⏳ Inactive"} />
          {vendor.vendorType === "ORGANIZATION" && (
            <>
              <Field label="Owner Name" value={vendor.orgOwnerName} />
              <Field label="Owner Phone" value={vendor.orgOwnerPhone} />
            </>
          )}
        </div>

        <div className="mt-4 pt-4 border-t border-gray-100">
          <p className="text-xs font-bold text-ink-400 uppercase tracking-wide mb-3">Delivery Settings</p>
          <div className="grid grid-cols-3 gap-4">
            <Field label="Delivery Radius" value={vendor.deliveryRadiusKm ? `${vendor.deliveryRadiusKm} km` : null} />
            <Field label="Free Delivery Upto" value={vendor.freeDeliveryDistanceKm ? `${vendor.freeDeliveryDistanceKm} km` : "None"} />
            <Field label="Charge / km" value={vendor.deliveryChargePerKm ? `₹${vendor.deliveryChargePerKm}` : "Free"} />
          </div>
          <div className="mt-3">
            <p className="text-xs font-semibold text-ink-400 uppercase tracking-wide mb-1">Fastest Delivery</p>
            {vendor.isFastestDelivery ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold">
                ⚡ Enabled — badge shown on your store page
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gray-100 text-gray-500 border border-gray-200 text-xs font-semibold">
                ✗ Disabled
              </span>
            )}
          </div>
        </div>

        {vendor.shopLocation?.lat && vendor.shopLocation?.lng && (
          <div className="mt-4 pt-4 border-t border-gray-100">
            <p className="text-xs font-bold text-ink-400 uppercase tracking-wide mb-2">Shop Location (Map Pin)</p>
            <p className="text-sm text-green-700 flex items-center gap-1.5">
              <span>📌</span>
              <span>
                {vendor.shopLocation.lat.toFixed(6)}, {vendor.shopLocation.lng.toFixed(6)}
              </span>
            </p>
          </div>
        )}
      </SectionCard>

      {/* ── Performance Stats ── */}
      <SectionCard title="Performance Stats" icon="📊">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="text-center bg-gray-50 rounded-xl p-3">
            <p className="text-2xl font-bold text-ink-900">{vendor.vendorScore ?? 100}</p>
            <p className="text-xs text-ink-500 mt-0.5">Vendor Score</p>
          </div>
          <div className="text-center bg-gray-50 rounded-xl p-3">
            <p className="text-2xl font-bold text-ink-900">{vendor.totalOrders ?? 0}</p>
            <p className="text-xs text-ink-500 mt-0.5">Total Orders</p>
          </div>
          <div className="text-center bg-gray-50 rounded-xl p-3">
            <p className="text-2xl font-bold text-green-600">{vendor.orderSuccessRate ?? 100}%</p>
            <p className="text-xs text-ink-500 mt-0.5">Success Rate</p>
          </div>
          <div className="text-center bg-gray-50 rounded-xl p-3">
            <p className="text-2xl font-bold text-red-500">{vendor.cancelRate ?? 0}%</p>
            <p className="text-xs text-ink-500 mt-0.5">Cancel Rate</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 mt-3">
          <div className="text-center bg-gray-50 rounded-xl p-3">
            <p className="text-xl font-bold text-ink-900">{vendor.deliverySpeedScore ?? 5}/10</p>
            <p className="text-xs text-ink-500 mt-0.5">Delivery Speed</p>
          </div>
          <div className="text-center bg-gray-50 rounded-xl p-3">
            <p className="text-xl font-bold text-amber-500">{vendor.returnRate ?? 0}%</p>
            <p className="text-xs text-ink-500 mt-0.5">Return Rate</p>
          </div>
        </div>
      </SectionCard>

      {/* ── Business Addresses ── */}
      <SectionCard
        title="Business Addresses"
        icon="📍"
        action={
          <button
            onClick={() => setShowAddAddressModal(true)}
            className="flex items-center gap-1.5 text-xs font-semibold text-white bg-black hover:bg-gray-900 px-3 py-1.5 rounded-xl transition">
            + Add Address
          </button>
        }
      >
        {vendor.businessAddresses?.length > 0 ? (
          <div className="space-y-3">
            {vendor.businessAddresses.map((addr) => (
              <AddressCard key={addr._id} address={addr} onRemove={handleRemoveAddress} />
            ))}
          </div>
        ) : (
          <div className="text-center py-8">
            <div className="text-4xl mb-3">📍</div>
            <p className="text-sm font-medium text-ink-600">No business addresses yet</p>
            <p className="text-xs text-ink-400 mt-1 mb-4">
              Add your shop address to enable geo-based delivery radius and help buyers find you nearby
            </p>
            <button
              onClick={() => setShowAddAddressModal(true)}
              className="inline-flex items-center gap-2 bg-black text-white text-sm font-medium px-5 py-2.5 rounded-xl hover:bg-gray-900 transition">
              <span>📍</span> Add Shop Address
            </button>
          </div>
        )}
      </SectionCard>

      {/* ── Modals ── */}
      {showEditModal && (
        <EditProfileModal
          vendor={vendor}
          onClose={() => setShowEditModal(false)}
          onSaved={fetchProfile}
        />
      )}

      {showAddAddressModal && (
        <AddAddressModal
          vendorId={vendor._id}
          onClose={() => setShowAddAddressModal(false)}
          onSaved={fetchProfile}
        />
      )}
    </div>
  );
};
