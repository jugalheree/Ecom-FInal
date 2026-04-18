import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCartStore } from "../../store/cartStore";
import { useAuthStore } from "../../store/authStore";
import { useToastStore } from "../../store/toastStore";
import { advancedOrderAPI, userAPI, couponAPI } from "../../services/apis/index";
import AddressFormWithMap from "../../components/map/AddressFormWithMap";
import { advancedOrderSchema, couponSchema, getFieldError, validateWithCache } from "../../lib/validators";

// ── Helpers ──────────────────────────────────────────────────────────────────
function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function toDateInputValue(date) {
  return date.toISOString().split("T")[0];
}

function formatDate(dateStr) {
  return new Date(dateStr).toLocaleDateString("en-IN", {
    day: "numeric", month: "short", year: "numeric",
  });
}

// ── Step indicator ────────────────────────────────────────────────────────────
function StepBadge({ n, label, active }) {
  return (
    <div className="flex items-center gap-2">
      <span className={`w-7 h-7 rounded-full text-sm flex items-center justify-center font-bold flex-shrink-0 ${active ? "bg-brand-600 text-white" : "bg-brand-100 text-brand-700"}`}>{n}</span>
      <span className="font-display font-bold text-ink-900 text-lg">{label}</span>
    </div>
  );
}

// ── Delivery Schedules preview ────────────────────────────────────────────────
function SchedulePreview({ schedules }) {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? schedules : schedules.slice(0, 5);

  return (
    <div className="mt-3 space-y-1.5">
      {visible.map((s) => (
        <div key={s.occurrenceNumber} className="flex items-center gap-3 text-sm">
          <span className="w-6 h-6 rounded-full bg-brand-100 text-brand-700 text-xs font-bold flex items-center justify-center flex-shrink-0">
            {s.occurrenceNumber}
          </span>
          <span className="text-ink-700 font-medium">{formatDate(s.scheduledDate)}</span>
          <span className="text-xs text-ink-400 ml-auto">Delivery #{s.occurrenceNumber}</span>
        </div>
      ))}
      {schedules.length > 5 && (
        <button
          type="button"
          onClick={() => setShowAll(!showAll)}
          className="text-xs text-brand-600 font-semibold hover:underline mt-1"
        >
          {showAll ? "Show less ▲" : `+ ${schedules.length - 5} more deliveries ▼`}
        </button>
      )}
    </div>
  );
}

// ── Main Component ─────────────────────────────────────────────────────────────
export default function AdvancedOrderCheckout() {
  const cart = useCartStore((s) => s.cart);
  const clearCart = useCartStore((s) => s.clearCart);
  const syncGuestCart = useCartStore((s) => s.syncGuestCartToBackend);
  const user = useAuthStore((s) => s.user);
  const showToast = useToastStore((s) => s.showToast);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // ── Form state ──────────────────────────────────────────────────────────────
  const [form, setForm] = useState({
    name: user?.name || "",
    phone: user?.phone || "",
    paymentMethod: "TRADE_WALLET",
  });

  // ── Advanced order state ────────────────────────────────────────────────────
  const [advancedOrderType, setAdvancedOrderType] = useState("SCHEDULED"); // "SCHEDULED" | "INTERVAL"

  // SCHEDULED
  const [scheduledDate, setScheduledDate] = useState("");

  // INTERVAL
  const [intervalDays, setIntervalDays] = useState(3);
  const [maxOccurrences, setMaxOccurrences] = useState(5);

  // ── Address state ───────────────────────────────────────────────────────────
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState(null);
  const [showNewForm, setShowNewForm] = useState(false);
  const [savingNewAddress, setSavingNewAddress] = useState(false);

  // ── Coupon state ────────────────────────────────────────────────────────────
  const [couponCode, setCouponCode] = useState("");
  const [coupon, setCoupon] = useState(null);
  const [couponLoading, setCouponLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});

  // ── Loading ─────────────────────────────────────────────────────────────────
  const [loading, setLoading] = useState(false);

  // ── Derived: minimum vendor delivery days across cart items ─────────────────
  // Cart items may have minDeliveryDays from product data
  const maxMinDeliveryDays = Math.max(
    ...cart.map((item) => item.productId?.minDeliveryDays || item.minDeliveryDays || 1),
    1
  );

  const minAllowedDate = toDateInputValue(addDays(new Date(), maxMinDeliveryDays));

  // ── Compute interval schedule preview ───────────────────────────────────────
  const intervalSchedule = (() => {
    if (advancedOrderType !== "INTERVAL" || intervalDays < 1 || maxOccurrences < 1) return [];
    const schedules = [];
    const today = new Date();
    for (let i = 0; i < maxOccurrences; i++) {
      schedules.push({
        occurrenceNumber: i + 1,
        scheduledDate: addDays(today, intervalDays * (i + 1)),
      });
    }
    return schedules;
  })();

  // ── Effects ─────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (user) setForm((f) => ({ ...f, name: f.name || user.name || "", phone: f.phone || user.phone || "" }));
  }, [user]);

  const { data: fetchedAddresses, isLoading: addressesLoading } = useQuery({
    queryKey: ["user", "addresses"],
    queryFn: () => userAPI.getAddresses().then((res) => res.data?.data || []),
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    if (!fetchedAddresses) return;
    setSavedAddresses(fetchedAddresses);
    if (fetchedAddresses.length > 0) {
      setSelectedAddressId((prev) => prev || fetchedAddresses[0]._id);
      setShowNewForm(false);
    } else {
      setShowNewForm(true);
    }
  }, [fetchedAddresses]);

  // Set default scheduledDate to minAllowedDate on load
  useEffect(() => {
    setScheduledDate(minAllowedDate);
  }, [minAllowedDate]);

  // ── Pricing ──────────────────────────────────────────────────────────────────
  const subtotal = cart.reduce((sum, item) => {
    const price = item.priceAtTime || item.price || item.productId?.price || 0;
    return sum + price * (item.quantity || 1);
  }, 0);
  const shipping = subtotal > 499 ? 0 : 49;
  const discount = coupon?.discountAmount || 0;
  const total = Math.max(0, subtotal + shipping - discount);

  // Total across ALL occurrences for interval orders (informational)
  const intervalTotal = advancedOrderType === "INTERVAL"
    ? total * maxOccurrences
    : total;

  // ── Coupon handler ───────────────────────────────────────────────────────────
  const applyCoupon = async () => {
    const validation = validateWithCache(couponSchema, { code: couponCode.trim() });
    if (!validation.success) {
      setFieldErrors((prev) => ({ ...prev, couponCode: validation.errors?.code }));
      return;
    }
    setCouponLoading(true);
    try {
      const res = await couponAPI.validate(couponCode.trim(), subtotal);
      setCoupon(res.data?.data);
      showToast({ message: `Coupon applied! You save ₹${res.data?.data?.discountAmount}`, type: "success" });
    } catch (err) {
      showToast({ message: err?.response?.data?.message || "Invalid coupon", type: "error" });
      setCoupon(null);
    } finally { setCouponLoading(false); }
  };

  const handleChange = (e) => {
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
    setFieldErrors((prev) => ({ ...prev, [e.target.name]: undefined }));
  };

  // ── New address save handler ─────────────────────────────────────────────────
  const handleNewAddressSave = async (addressData) => {
    setSavingNewAddress(true);
    try {
      const res = await userAPI.createAddress(addressData);
      const saved = res.data?.data;
      const updated = [saved, ...savedAddresses];
      setSavedAddresses(updated);
      queryClient.setQueryData(["user", "addresses"], updated);
      setSelectedAddressId(saved._id);
      setShowNewForm(false);
      showToast({ message: "Address saved!", type: "success" });
    } catch (err) {
      showToast({ message: err?.response?.data?.message || "Could not save address", type: "error" });
    } finally { setSavingNewAddress(false); }
  };

  // ── Validation before submit ─────────────────────────────────────────────────
  const validate = () => {
    const validation = validateWithCache(advancedOrderSchema, {
      ...form,
      advancedOrderType,
      scheduledDate,
      intervalDays,
      maxOccurrences,
    });
    if (!validation.success) {
      setFieldErrors(validation.errors || {});
      showToast({ message: getFieldError(validation.errors, "name") || getFieldError(validation.errors, "phone") || getFieldError(validation.errors, "scheduledDate") || getFieldError(validation.errors, "intervalDays") || "Please fix the highlighted fields", type: "error" });
      return false;
    }
    if (!selectedAddressId || showNewForm) {
      showToast({ message: "Please save your delivery address first", type: "error" });
      return false;
    }
    if (advancedOrderType === "SCHEDULED") {
      if (!scheduledDate) {
        showToast({ message: "Please select a delivery date", type: "error" });
        return false;
      }
      if (scheduledDate < minAllowedDate) {
        showToast({ message: `Delivery date must be at least ${maxMinDeliveryDays} day(s) from today`, type: "error" });
        return false;
      }
    }
    if (advancedOrderType === "INTERVAL") {
      if (!intervalDays || intervalDays < maxMinDeliveryDays) {
        showToast({ message: `Interval must be at least ${maxMinDeliveryDays} day(s) (vendor minimum delivery time)`, type: "error" });
        return false;
      }
      if (!maxOccurrences || maxOccurrences < 1 || maxOccurrences > 365) {
        showToast({ message: "Number of deliveries must be between 1 and 365", type: "error" });
        return false;
      }
    }
    return true;
  };

  // ── Submit ────────────────────────────────────────────────────────────────────
  const handleOrder = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    const saved = savedAddresses.find((a) => a._id === selectedAddressId);
    const deliveryAddress = {
      name: form.name || user?.name || "",
      phone: form.phone || user?.phone || "",
      street: saved.buildingNameOrNumber,
      area: saved.area,
      city: saved.city,
      state: saved.state,
      pincode: saved.pincode,
    };

    setLoading(true);
    try {
      await syncGuestCart();
      const selectedProductIds = cart.map((c) => c.productId?._id || c.productId || c._id).filter(Boolean);

      const payload = {
        selectedProductIds,
        deliveryAddress,
        paymentMethod: form.paymentMethod,
        couponCode: coupon?.code || undefined,
        advancedOrderType,
        ...(advancedOrderType === "SCHEDULED"
          ? { scheduledDate }
          : {
              recurringIntervalDays: Number(intervalDays),
              maxOccurrences: Number(maxOccurrences),
            }),
      };

      const res = await advancedOrderAPI.placeAdvancedOrder(payload);
      const advancedOrder = res.data?.data?.advancedOrder;

      clearCart();
      showToast({ message: "Advanced order placed successfully! 🎉", type: "success" });
      navigate(`/advanced-orders/${advancedOrder?._id || ""}`);
    } catch (err) {
      showToast({ message: err?.response?.data?.message || err?.message || "Failed to place order", type: "error" });
    } finally { setLoading(false); }
  };

  // ── Guards ────────────────────────────────────────────────────────────────────
  if (!user) {
    return (
      <div className="min-h-screen bg-sand-50 flex items-center justify-center px-4">
        <div className="card p-10 text-center max-w-md w-full">
          <div className="text-6xl mb-6">🔐</div>
          <h2 className="text-2xl font-display font-bold text-ink-900 mb-2">Sign in to continue</h2>
          <p className="text-ink-500 text-sm mb-8">Please sign in to place an advanced order.</p>
          <Link to="/login?redirect=/advanced-checkout">
            <button className="btn-primary w-full py-3">Sign In →</button>
          </Link>
        </div>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="min-h-screen bg-sand-50 flex items-center justify-center">
        <div className="text-center">
          <div className="text-5xl mb-4">🛒</div>
          <h2 className="text-2xl font-display font-bold text-ink-900">Your cart is empty</h2>
          <button onClick={() => navigate("/market")} className="btn-primary mt-6 px-8 py-3">Browse Marketplace →</button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-sand-50 py-10">
      <div className="container-app max-w-5xl">
        {/* Header */}
        <div className="mb-8">
          <p className="section-label">Advanced Order</p>
          <h1 className="text-3xl font-display font-bold text-ink-900 mt-1">Schedule Your Delivery</h1>
          <p className="text-ink-500 text-sm mt-2">
            Set a future date or create a repeating delivery schedule — place once, receive automatically.
          </p>
        </div>

        {/* Vendor minimum delivery notice */}
        {maxMinDeliveryDays > 1 && (
          <div className="mb-6 flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
            <span className="text-amber-500 text-lg flex-shrink-0 mt-0.5">⚠️</span>
            <p className="text-sm text-amber-800">
              <strong>Vendor delivery minimum:</strong> Items in your cart require at least <strong>{maxMinDeliveryDays} day(s)</strong> for delivery.
              Your selected date or interval must meet this requirement.
            </p>
          </div>
        )}

        <form onSubmit={handleOrder} className="flex flex-col lg:flex-row gap-8">
          {/* ── Left Column ── */}
          <div className="flex-1 space-y-6">

            {/* ── Step 1: Delivery Address ── */}
            <div className="card p-6">
              <StepBadge n="1" label="Delivery Address" active />

              {savedAddresses.length > 0 && (
                <div className="space-y-2 mt-5 mb-4">
                  {savedAddresses.map((addr) => (
                    <label key={addr._id} className={`flex items-start gap-3 p-4 rounded-xl border-2 cursor-pointer transition-all ${selectedAddressId === addr._id && !showNewForm ? "border-brand-500 bg-brand-50" : "border-ink-200 bg-white hover:border-ink-300"}`}>
                      <input type="radio" name="savedAddress" checked={selectedAddressId === addr._id && !showNewForm}
                        onChange={() => { setSelectedAddressId(addr._id); setShowNewForm(false); }} className="mt-0.5 accent-brand-600" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold uppercase tracking-wide text-ink-500">{addr.addressType}</span>
                          {selectedAddressId === addr._id && !showNewForm && <span className="text-xs text-brand-600 font-semibold">✓ Selected</span>}
                        </div>
                        <p className="text-sm text-ink-800 mt-0.5 font-medium">{addr.buildingNameOrNumber}</p>
                        <p className="text-xs text-ink-500">{addr.area}, {addr.city} — {addr.pincode}</p>
                      </div>
                      <button type="button" onClick={async (e) => {
                        e.preventDefault();
                        try {
                          await userAPI.deleteAddress(addr._id);
                          const updated = savedAddresses.filter((a) => a._id !== addr._id);
                          setSavedAddresses(updated);
                          if (selectedAddressId === addr._id) {
                            if (updated.length > 0) setSelectedAddressId(updated[0]._id);
                            else { setSelectedAddressId(null); setShowNewForm(true); }
                          }
                        } catch {}
                      }} className="text-xs text-red-400 hover:text-red-600 flex-shrink-0 font-semibold">Remove</button>
                    </label>
                  ))}
                  {!showNewForm && (
                    <button type="button" onClick={() => { setShowNewForm(true); setSelectedAddressId(null); }}
                      className="w-full flex items-center gap-3 p-4 rounded-xl border-2 border-dashed border-ink-200 text-ink-500 hover:border-brand-400 hover:text-brand-600 transition-all text-sm font-semibold">
                      <span className="text-lg">+</span> Add a different address
                    </button>
                  )}
                </div>
              )}

              {/* Contact info */}
              <div className="grid sm:grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="block text-sm font-semibold text-ink-700 mb-1.5">Full Name *</label>
                  <input name="name" value={form.name} onChange={handleChange} placeholder="Recipient name" className="input-base" />
                  {fieldErrors.name?.[0] && <p className="mt-1 text-xs text-red-500">{fieldErrors.name[0]}</p>}
                </div>
                <div>
                  <label className="block text-sm font-semibold text-ink-700 mb-1.5">Phone *</label>
                  <input name="phone" value={form.phone} onChange={handleChange} placeholder="10-digit mobile" className="input-base" type="tel" />
                  {fieldErrors.phone?.[0] && <p className="mt-1 text-xs text-red-500">{fieldErrors.phone[0]}</p>}
                </div>
              </div>

              {showNewForm && (
                <div className="pt-4 border-t border-ink-100">
                  <div className="flex items-center justify-between mb-4">
                    <p className="text-sm font-bold text-ink-700 flex items-center gap-2"><span>📍</span> Pin your delivery location</p>
                    {savedAddresses.length > 0 && (
                      <button type="button" onClick={() => { setShowNewForm(false); setSelectedAddressId(savedAddresses[0]._id); }}
                        className="text-xs text-ink-400 hover:text-ink-600 font-semibold">← Use saved address</button>
                    )}
                  </div>
                  <AddressFormWithMap
                    onSubmit={handleNewAddressSave}
                    onCancel={savedAddresses.length > 0 ? () => { setShowNewForm(false); setSelectedAddressId(savedAddresses[0]._id); } : undefined}
                    loading={savingNewAddress}
                    submitLabel="Save & Use This Address"
                    initialData={{ addressType: "HOME" }}
                  />
                </div>
              )}
            </div>

            {/* ── Step 2: Advanced Order Type ── */}
            <div className="card p-6">
              <StepBadge n="2" label="Order Type" active />
              <p className="text-sm text-ink-500 mt-1 mb-5 ml-9">Choose how you want your order delivered</p>

              <div className="grid sm:grid-cols-2 gap-3 mb-6">
                {[
                  {
                    value: "SCHEDULED",
                    icon: "📅",
                    label: "Advance Order",
                    desc: "Pick a specific future date for one-time delivery",
                  },
                  {
                    value: "INTERVAL",
                    icon: "🔁",
                    label: "Interval Order",
                    desc: "Order once, get delivered every N days automatically",
                  },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setAdvancedOrderType(opt.value)}
                    className={`text-left p-4 rounded-xl border-2 transition-all ${advancedOrderType === opt.value ? "border-brand-500 bg-brand-50" : "border-ink-200 bg-white hover:border-ink-300"}`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xl">{opt.icon}</span>
                      <span className="font-semibold text-ink-900 text-sm">{opt.label}</span>
                      {advancedOrderType === opt.value && <span className="ml-auto text-brand-500 text-xs font-bold">✓</span>}
                    </div>
                    <p className="text-xs text-ink-500 leading-relaxed">{opt.desc}</p>
                  </button>
                ))}
              </div>

              {/* ── SCHEDULED config ── */}
              {advancedOrderType === "SCHEDULED" && (
                <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 space-y-4">
                  <p className="text-sm font-bold text-blue-800 flex items-center gap-2">📅 Select Delivery Date</p>
                  <div>
                    <label className="block text-sm font-semibold text-ink-700 mb-1.5">
                      Delivery Date <span className="text-ink-400 font-normal">(earliest: {formatDate(minAllowedDate)})</span>
                    </label>
                    <input
                      type="date"
                      value={scheduledDate}
                      min={minAllowedDate}
                      onChange={(e) => { setScheduledDate(e.target.value); setFieldErrors((prev) => ({ ...prev, scheduledDate: undefined })); }}
                      className="input-base"
                    />
                    {fieldErrors.scheduledDate?.[0] && <p className="text-xs text-red-500 mt-2">{fieldErrors.scheduledDate[0]}</p>}
                    {scheduledDate && (
                      <p className="text-xs text-blue-700 mt-2 font-medium">
                        📦 Your order will be delivered on <strong>{formatDate(scheduledDate)}</strong>
                      </p>
                    )}
                  </div>
                  <div className="bg-white rounded-lg p-3 border border-blue-100">
                    <p className="text-xs text-ink-600 font-semibold mb-1">ℹ️ How Advance Order works</p>
                    <ul className="text-xs text-ink-500 space-y-1 list-disc list-inside">
                      <li>Your order is placed now and payment is collected</li>
                      <li>Vendor will approve and prepare for your chosen date</li>
                      <li>You can cancel before vendor starts processing</li>
                    </ul>
                  </div>
                </div>
              )}

              {/* ── INTERVAL config ── */}
              {advancedOrderType === "INTERVAL" && (
                <div className="bg-purple-50 border border-purple-200 rounded-xl p-4 space-y-4">
                  <p className="text-sm font-bold text-purple-800 flex items-center gap-2">🔁 Set Your Delivery Interval</p>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-semibold text-ink-700 mb-1.5">
                        Every (days) <span className="text-ink-400 font-normal">min {maxMinDeliveryDays}</span>
                      </label>
                      <input
                        type="number"
                        value={intervalDays}
                        min={maxMinDeliveryDays}
                        max={365}
                        onChange={(e) => { setIntervalDays(Math.max(maxMinDeliveryDays, Number(e.target.value))); setFieldErrors((prev) => ({ ...prev, intervalDays: undefined })); }}
                        className="input-base"
                      />
                      {fieldErrors.intervalDays?.[0] && <p className="mt-1 text-xs text-red-500">{fieldErrors.intervalDays[0]}</p>}
                      <p className="text-xs text-ink-400 mt-1">Delivery every {intervalDays} day(s)</p>
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-ink-700 mb-1.5">
                        Number of Deliveries
                      </label>
                      <input
                        type="number"
                        value={maxOccurrences}
                        min={1}
                        max={365}
                        onChange={(e) => { setMaxOccurrences(Math.max(1, Math.min(365, Number(e.target.value)))); setFieldErrors((prev) => ({ ...prev, maxOccurrences: undefined })); }}
                        className="input-base"
                      />
                      {fieldErrors.maxOccurrences?.[0] && <p className="mt-1 text-xs text-red-500">{fieldErrors.maxOccurrences[0]}</p>}
                      <p className="text-xs text-ink-400 mt-1">Total {maxOccurrences} deliveries</p>
                    </div>
                  </div>

                  {/* Summary pill */}
                  {intervalDays >= maxMinDeliveryDays && maxOccurrences >= 1 && (
                    <div className="bg-white rounded-lg px-4 py-3 border border-purple-100 space-y-1">
                      <p className="text-sm font-bold text-purple-800">📊 Order Summary</p>
                      <div className="grid grid-cols-3 gap-2 text-center mt-2">
                        <div className="bg-purple-50 rounded-lg py-2">
                          <p className="text-lg font-bold text-purple-700">{maxOccurrences}</p>
                          <p className="text-xs text-purple-500">Deliveries</p>
                        </div>
                        <div className="bg-purple-50 rounded-lg py-2">
                          <p className="text-lg font-bold text-purple-700">{intervalDays}d</p>
                          <p className="text-xs text-purple-500">Interval</p>
                        </div>
                        <div className="bg-purple-50 rounded-lg py-2">
                          <p className="text-lg font-bold text-purple-700">{intervalDays * maxOccurrences}d</p>
                          <p className="text-xs text-purple-500">Total span</p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Schedule preview */}
                  {intervalSchedule.length > 0 && (
                    <div className="bg-white rounded-lg p-3 border border-purple-100">
                      <p className="text-xs font-bold text-ink-700 mb-2">📋 Your Delivery Schedule Preview</p>
                      <SchedulePreview schedules={intervalSchedule} />
                    </div>
                  )}

                  <div className="bg-white rounded-lg p-3 border border-purple-100">
                    <p className="text-xs text-ink-600 font-semibold mb-1">ℹ️ How Interval Order works</p>
                    <ul className="text-xs text-ink-500 space-y-1 list-disc list-inside">
                      <li>Pay once now — for the entire series</li>
                      <li>Stock is reserved for all your deliveries</li>
                      <li>Vendor delivers on each scheduled date</li>
                      <li>Cancel before first delivery for full refund</li>
                      <li>Partial refund if cancelled mid-series</li>
                    </ul>
                  </div>
                </div>
              )}
            </div>

            {/* ── Step 3: Payment Method ── */}
            <div className="card p-6">
              <StepBadge n="3" label="Payment Method" active />
              <div className="grid sm:grid-cols-2 gap-3 mt-5">
                {[
                  { value: "TRADE_WALLET", label: "Trade Wallet", icon: "💳", desc: "Pay from wallet balance" },
                  { value: "COD", label: "Cash on Delivery", icon: "💵", desc: "Pay on first delivery" },
                ].map((pm) => (
                  <label key={pm.value} className={`flex items-center gap-3 p-4 rounded-xl border-2 cursor-pointer transition-all ${form.paymentMethod === pm.value ? "border-brand-500 bg-brand-50" : "border-ink-200 bg-white hover:border-ink-300"}`}>
                    <input type="radio" name="paymentMethod" value={pm.value} checked={form.paymentMethod === pm.value} onChange={handleChange} className="sr-only" />
                    <span className="text-xl">{pm.icon}</span>
                    <div>
                      <p className="text-sm font-semibold text-ink-900">{pm.label}</p>
                      <p className="text-xs text-ink-400">{pm.desc}</p>
                    </div>
                    {form.paymentMethod === pm.value && <span className="ml-auto text-brand-500">✓</span>}
                  </label>
                ))}
              </div>
            </div>
          </div>

          {/* ── Right Column: Order Summary ── */}
          <div className="w-full lg:w-80 flex-shrink-0">
            <div className="card p-6 sticky top-24 space-y-5">
              <h2 className="text-lg font-display font-bold text-ink-900">Order Summary</h2>

              {/* Items */}
              <div className="space-y-3 max-h-48 overflow-y-auto">
                {cart.map((item, i) => {
                  const price = item.priceAtTime || item.price || item.productId?.price || 0;
                  return (
                    <div key={i} className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-lg bg-sand-100 flex items-center justify-center flex-shrink-0 overflow-hidden">
                        {item.imageUrl ? <img src={item.imageUrl} alt="" className="w-full h-full object-cover" /> : "🛍️"}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-ink-800 line-clamp-2">{item.name || item.productId?.title || "Product"}</p>
                        <p className="text-xs text-ink-400 mt-0.5">Qty {item.quantity || 1}</p>
                      </div>
                      <span className="text-sm font-bold text-ink-900 flex-shrink-0">₹{(price * (item.quantity || 1)).toLocaleString()}</span>
                    </div>
                  );
                })}
              </div>

              {/* Pricing breakdown */}
              <div className="border-t border-ink-100 pt-4 space-y-2.5">
                <div className="flex justify-between text-sm text-ink-600">
                  <span>Subtotal ({cart.length} items)</span>
                  <span>₹{subtotal.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-sm text-ink-600">
                  <span>Delivery</span>
                  <span className={shipping === 0 ? "text-green-600 font-semibold" : ""}>{shipping === 0 ? "Free" : `₹${shipping}`}</span>
                </div>
                {discount > 0 && (
                  <div className="flex justify-between text-sm text-green-600 font-semibold">
                    <span>Coupon Discount</span><span>−₹{discount.toLocaleString()}</span>
                  </div>
                )}
                <div className="border-t border-ink-100 pt-3 flex justify-between font-bold text-ink-900 text-base">
                  <span>Per Delivery</span>
                  <span>₹{total.toLocaleString()}</span>
                </div>
                {advancedOrderType === "INTERVAL" && maxOccurrences > 1 && (
                  <div className="flex justify-between text-sm text-purple-700 font-bold bg-purple-50 rounded-lg px-3 py-2">
                    <span>Total ({maxOccurrences}×)</span>
                    <span>₹{intervalTotal.toLocaleString()}</span>
                  </div>
                )}
              </div>

              {/* Coupon */}
              {!coupon ? (
                <div className="flex gap-2">
                  <input type="text" value={couponCode}
                    onChange={(e) => { setCouponCode(e.target.value.toUpperCase()); setFieldErrors((prev) => ({ ...prev, couponCode: undefined })); }}
                    onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), applyCoupon())}
                    placeholder="Promo code"
                    className="flex-1 px-3 py-2 rounded-xl border-2 border-ink-200 text-sm focus:outline-none focus:border-ink-900 transition-all" />
                  <button type="button" onClick={applyCoupon} disabled={couponLoading || !couponCode.trim()}
                    className="px-4 py-2 rounded-xl bg-ink-900 text-white text-sm font-semibold disabled:opacity-40 hover:bg-ink-700 transition-all">
                    {couponLoading ? "..." : "Apply"}
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between bg-green-50 border border-green-200 rounded-xl px-3 py-2">
                  <div>
                    <p className="text-xs font-bold text-green-700">🏷️ {coupon.code}</p>
                    <p className="text-xs text-green-600">{coupon.description || "Discount applied"}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-green-700">−₹{discount.toLocaleString()}</p>
                    <button type="button" onClick={() => { setCoupon(null); setCouponCode(""); }} className="text-xs text-red-400 hover:text-red-600">Remove</button>
                  </div>
                </div>
              )}
              {fieldErrors.couponCode?.[0] && <p className="text-xs text-red-500">{fieldErrors.couponCode[0]}</p>}

              {/* Order type badge */}
              <div className={`rounded-xl px-3 py-2.5 text-xs font-semibold flex items-center gap-2 ${advancedOrderType === "SCHEDULED" ? "bg-blue-50 text-blue-700 border border-blue-200" : "bg-purple-50 text-purple-700 border border-purple-200"}`}>
                <span>{advancedOrderType === "SCHEDULED" ? "📅" : "🔁"}</span>
                {advancedOrderType === "SCHEDULED"
                  ? scheduledDate ? `Delivery on ${formatDate(scheduledDate)}` : "Select a delivery date"
                  : maxOccurrences && intervalDays ? `${maxOccurrences} deliveries × every ${intervalDays} days` : "Configure interval above"}
              </div>

              <button
                type="submit"
                disabled={loading || showNewForm || addressesLoading}
                className="btn-primary w-full py-3.5 text-sm disabled:opacity-50"
              >
                {loading
                  ? <span className="flex items-center justify-center gap-2"><div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />Placing Order...</span>
                  : addressesLoading
                  ? "Loading addresses..."
                  : showNewForm
                  ? "Save address above to continue"
                  : advancedOrderType === "INTERVAL"
                  ? `Place Interval Order • ₹${total.toLocaleString()}/delivery`
                  : `Schedule Order • ₹${total.toLocaleString()}`}
              </button>
              {showNewForm && <p className="text-center text-xs text-amber-600">⬆ Save the address above first</p>}
              <p className="text-center text-xs text-ink-400">🔒 Secure checkout — stock reserved on order</p>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
