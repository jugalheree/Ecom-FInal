import { useEffect, useState } from "react";
import { assignmentAPI } from "../../services/apis/index";
import { useToastStore } from "../../store/toastStore";

const STATUS_CONFIG = {
  ASSIGNED:         { label: "Assigned — Accept to begin", color: "bg-amber-50 text-amber-700 border-amber-200",    next: [{ action: "ACCEPTED",         label: "✅ Accept Order",                color: "bg-blue-600" }] },
  ACCEPTED:         { label: "Accepted — Go pick up",      color: "bg-blue-50 text-blue-700 border-blue-200",      next: [{ action: "PICKED_UP",         label: "📦 Mark Picked Up",             color: "bg-indigo-600" }] },
  PICKED_UP:        { label: "Picked Up",                  color: "bg-indigo-50 text-indigo-700 border-indigo-200", next: [{ action: "OUT_FOR_DELIVERY",  label: "🚚 Out for Delivery",           color: "bg-orange-500" }] },
  OUT_FOR_DELIVERY: { label: "Out for Delivery",           color: "bg-orange-50 text-orange-700 border-orange-200", next: [
    { action: "VERIFY_OTP",    label: "🔐 Verify OTP & Deliver",         color: "bg-green-600" },
    { action: "FAILED",        label: "❌ Failed Attempt",                color: "bg-red-500" },
    { action: "RETURN_PICKUP", label: "🔄 Pickup Return (Buyer→Vendor)", color: "bg-purple-600" },
  ]},
  RETURN_PICKUP:    { label: "Return Pickup — Collect from buyer", color: "bg-purple-50 text-purple-700 border-purple-200", next: [
    { action: "RETURN_DELIVERED", label: "✅ Returned to Vendor", color: "bg-green-600" },
  ]},
  RETURN_DELIVERED: { label: "Return Delivered ✓", color: "bg-green-50 text-green-700 border-green-200",  next: [] },
  DELIVERED:        { label: "Delivered ✓",         color: "bg-green-50 text-green-700 border-green-200",  next: [] },
  FAILED:           { label: "Failed",              color: "bg-red-50 text-red-700 border-red-200",        next: [] },
};

// Statuses where location sharing makes sense
const LOCATION_SHAREABLE = ["ACCEPTED","PICKED_UP","OUT_FOR_DELIVERY","RETURN_PICKUP"];

export default function DeliveryOrders() {
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading]         = useState(true);
  const [updating, setUpdating]       = useState({});
  const [filter, setFilter]           = useState("active");
  const showToast = useToastStore(s => s.showToast);

  // OTP modal state
  const [otpModal, setOtpModal]       = useState(null);
  const [otpDigits, setOtpDigits]     = useState(["","","",""]);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpVerified, setOtpVerified]   = useState(false);

  // Per-assignment location state
  const [locationMap, setLocationMap] = useState({});
  const [locating, setLocating]       = useState(null); // assignmentId being located

  const load = () => {
    setLoading(true);
    assignmentAPI.getMy()
      .then(r => setAssignments(r.data?.data || []))
      .catch(() => showToast({ message: "Failed to load assignments", type: "error" }))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [filter]);

  const handleAction = async (assignmentId, action) => {
    if (action === "VERIFY_OTP") {
      setOtpDigits(["","","",""]);
      setOtpVerified(false);
      setOtpModal({ assignmentId });
      return;
    }
    setUpdating(s => ({ ...s, [assignmentId]: true }));
    let note = "";
    if (action === "FAILED") {
      note = prompt("Reason for failed delivery (e.g. customer not home):") || "Delivery attempt failed";
    }
    try {
      await assignmentAPI.updateStatus(assignmentId, { status: action, message: note || undefined, failReason: action === "FAILED" ? note : undefined });
      showToast({ message: `Status updated: ${action.replace(/_/g," ")}`, type: "success" });
      setAssignments(prev => prev.map(a => a._id === assignmentId ? { ...a, status: action } : a));
    } catch (err) {
      showToast({ message: err?.response?.data?.message || "Failed to update", type: "error" });
    } finally {
      setUpdating(s => ({ ...s, [assignmentId]: false }));
    }
  };

  const handleShareLocation = async (assignmentId) => {
    if (!navigator.geolocation) {
      showToast({ message: "Geolocation not supported by your browser", type: "error" }); return;
    }
    setLocating(assignmentId);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude, assignmentId };
        try {
          await assignmentAPI.updateLocation(coords);
          setLocationMap(prev => ({ ...prev, [assignmentId]: { lat: coords.lat, lng: coords.lng, sharedAt: new Date() } }));
          showToast({ message: "📍 Location shared with buyer!", type: "success" });
        } catch {
          showToast({ message: "Could not sync location to server. Try again.", type: "error" });
        } finally { setLocating(null); }
      },
      () => { showToast({ message: "Could not get location. Check browser permissions.", type: "error" }); setLocating(null); }
    );
  };

  // OTP digit handler
  const handleOtpDigit = (index, value) => {
    if (!/^\d*$/.test(value)) return;
    const next = [...otpDigits];
    next[index] = value.slice(-1);
    setOtpDigits(next);
    if (value && index < 3) document.getElementById(`otp-digit-${index+1}`)?.focus();
  };
  const handleOtpKeyDown = (index, e) => {
    if (e.key === "Backspace" && !otpDigits[index] && index > 0) document.getElementById(`otp-digit-${index-1}`)?.focus();
  };

  const handleVerifyOtp = async () => {
    const otp = otpDigits.join("");
    if (otp.length !== 4) { showToast({ message: "Please enter all 4 digits", type: "error" }); return; }
    setOtpVerifying(true);
    try {
      await assignmentAPI.verifyOtp(otpModal.assignmentId, otp);
      setOtpVerified(true);
      showToast({ message: "OTP verified! Now mark as delivered.", type: "success" });
    } catch (err) {
      showToast({ message: err?.response?.data?.message || "Incorrect OTP", type: "error" });
      setOtpDigits(["","","",""]);
      document.getElementById("otp-digit-0")?.focus();
    } finally { setOtpVerifying(false); }
  };

  const handleConfirmDelivery = async () => {
    const { assignmentId } = otpModal;
    setOtpVerifying(true);
    try {
      await assignmentAPI.updateStatus(assignmentId, { status: "DELIVERED" });
      showToast({ message: "Order marked as delivered! 🎉", type: "success" });
      setAssignments(prev => prev.map(a => a._id === assignmentId ? { ...a, status: "DELIVERED" } : a));
      setOtpModal(null);
    } catch (err) {
      showToast({ message: err?.response?.data?.message || "Failed to mark delivered", type: "error" });
    } finally { setOtpVerifying(false); }
  };

  const active  = assignments.filter(a => !["DELIVERED","FAILED","REASSIGNED","RETURN_DELIVERED"].includes(a.status));
  const done    = assignments.filter(a => ["DELIVERED","FAILED","RETURN_DELIVERED"].includes(a.status));
  const display = filter === "active" ? active : filter === "done" ? done : assignments;

  return (
    <div className="min-h-screen bg-sand-50 p-6">
      <div className="mb-6">
        <p className="section-label">Delivery</p>
        <h1 className="text-2xl font-display font-bold text-ink-900 mt-1">My Deliveries</h1>
        <p className="text-ink-400 text-sm mt-0.5">Orders assigned to you</p>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-3 gap-3 mb-5">
        {[
          { label: "Pending",   value: active.length,                                              color: "text-amber-600", icon: "📋" },
          { label: "Delivered", value: done.filter(a => a.status === "DELIVERED").length,          color: "text-green-600", icon: "✅" },
          { label: "Failed",    value: done.filter(a => a.status === "FAILED").length,             color: "text-red-500",   icon: "❌" },
        ].map((s, i) => (
          <div key={i} className="card p-3.5 flex items-center gap-2.5">
            <span className="text-xl">{s.icon}</span>
            <div>
              <p className={`text-xl font-display font-bold ${s.color}`}>{s.value}</p>
              <p className="text-[10px] text-ink-400 font-medium">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2 mb-5">
        {[["active","Active"], ["done","Completed"], ["all","All"]].map(([v, label]) => (
          <button key={v} onClick={() => setFilter(v)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
              filter === v ? "bg-ink-900 text-white" : "bg-white border border-ink-200 text-ink-600 hover:border-ink-400"
            }`}>
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="card p-5"><div className="skeleton h-20 rounded-xl"/></div>)}</div>
      ) : display.length === 0 ? (
        <div className="card p-16 text-center">
          <div className="text-5xl mb-4">📬</div>
          <p className="font-display font-bold text-ink-900 text-lg">
            {filter === "active" ? "No active deliveries" : "No deliveries here"}
          </p>
          <p className="text-ink-500 text-sm mt-2">
            {filter === "active" ? "You're all caught up! New assignments will appear here." : "Nothing to show for this filter."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {display.map(a => {
            const order      = a.orderId;
            const cfg        = STATUS_CONFIG[a.status] || { label: a.status, color: "bg-ink-50 text-ink-600 border-ink-200", next: [] };
            const isUpdating = updating[a._id];
            const isLocating = locating === a._id;
            const loc        = locationMap[a._id];
            const canShareLoc = LOCATION_SHAREABLE.includes(a.status);

            return (
              <div key={a._id} className={`card overflow-hidden ${
                a.status === "ASSIGNED" ? "border-l-4 border-l-amber-400" :
                a.status === "DELIVERED" ? "border-l-4 border-l-green-400" :
                a.status === "OUT_FOR_DELIVERY" ? "border-l-4 border-l-orange-400" : ""
              }`}>
                <div className="p-5">
                  {/* Header */}
                  <div className="flex items-start justify-between gap-3 flex-wrap mb-4">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <p className="font-mono text-sm font-bold text-ink-700">
                          #{order?.orderNumber || order?._id?.slice(-8).toUpperCase() || "—"}
                        </p>
                        <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${cfg.color}`}>
                          {cfg.label}
                        </span>
                      </div>

                      {/* Customer */}
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className="text-xs">👤</span>
                        <p className="text-sm font-semibold text-ink-800">{order?.buyerId?.name || "Customer"}</p>
                        {order?.buyerId?.phone && (
                          <a href={`tel:${order.buyerId.phone}`} className="text-xs font-bold text-brand-600 hover:text-brand-700 ml-1">
                            📞 {order.buyerId.phone}
                          </a>
                        )}
                      </div>

                      {/* Address */}
                      {order?.deliveryAddress?.city && (
                        <div className="flex items-start gap-1.5 mt-1">
                          <span className="text-xs mt-0.5">📍</span>
                          <p className="text-xs text-ink-600 leading-snug">
                            {[order.deliveryAddress.street, order.deliveryAddress.area, order.deliveryAddress.city, order.deliveryAddress.state, order.deliveryAddress.pincode].filter(Boolean).join(", ")}
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="text-right flex-shrink-0">
                      <p className="text-sm font-bold text-ink-900">₹{order?.totalAmount?.toLocaleString()}</p>
                      <p className="text-xs text-ink-400">{order?.items?.length || 0} item{(order?.items?.length||0) !== 1 ? "s" : ""}</p>
                    </div>
                  </div>

                  {/* Latest note */}
                  {a.deliveryNotes?.length > 0 && (
                    <div className="mb-3 p-2.5 bg-sand-50 rounded-xl border border-ink-100">
                      <p className="text-[11px] text-ink-500">💬 {a.deliveryNotes.slice(-1)[0].message}</p>
                    </div>
                  )}

                  {/* Location share strip for active deliveries */}
                  {canShareLoc && (
                    <div className={`mb-3 p-3 rounded-xl border flex items-center justify-between gap-2 ${
                      loc ? "bg-green-50 border-green-200" : "bg-sand-50 border-ink-200"
                    }`}>
                      <div>
                        <p className="text-xs font-semibold text-ink-700">
                          {loc ? "📡 Location shared with buyer" : "📍 Share your location with buyer"}
                        </p>
                        {loc && (
                          <p className="text-[10px] text-green-600 mt-0.5">
                            Updated {loc.sharedAt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                          </p>
                        )}
                      </div>
                      <button
                        onClick={() => handleShareLocation(a._id)}
                        disabled={isLocating}
                        className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-all flex-shrink-0 disabled:opacity-50 ${
                          loc ? "bg-green-600 text-white hover:bg-green-700" : "bg-brand-600 text-white hover:bg-brand-700"
                        }`}>
                        {isLocating
                          ? <div className="w-3 h-3 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                          : loc ? "Update" : "Share"}
                      </button>
                    </div>
                  )}

                  {/* Action buttons */}
                  {cfg.next.length > 0 && (
                    <div className="flex gap-2 flex-wrap">
                      {cfg.next.map(btn => (
                        <button key={btn.action}
                          onClick={() => handleAction(a._id, btn.action)}
                          disabled={isUpdating}
                          className={`flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-white text-xs font-bold transition-all active:scale-95 disabled:opacity-50 ${btn.color}`}>
                          {isUpdating ? <div className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : null}
                          {btn.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* OTP Verification Modal */}
      {otpModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 px-4">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-2xl border border-ink-100">
            {!otpVerified ? (
              <>
                <div className="text-center mb-5">
                  <div className="w-14 h-14 bg-amber-100 rounded-2xl flex items-center justify-center mx-auto mb-3">
                    <span className="text-3xl">🔐</span>
                  </div>
                  <h3 className="font-display font-bold text-ink-900 text-lg">Enter Delivery OTP</h3>
                  <p className="text-ink-500 text-sm mt-1">Ask the buyer for their 4-digit OTP to confirm delivery</p>
                </div>
                <div className="flex gap-3 justify-center mb-6">
                  {otpDigits.map((digit, i) => (
                    <input key={i} id={`otp-digit-${i}`} type="text" inputMode="numeric" maxLength={1}
                      value={digit} onChange={e => handleOtpDigit(i, e.target.value)} onKeyDown={e => handleOtpKeyDown(i, e)}
                      className="w-14 h-16 text-center text-2xl font-display font-bold border-2 border-ink-200 rounded-xl outline-none focus:border-amber-400 focus:ring-4 focus:ring-amber-400/20 transition-all"
                      autoFocus={i === 0} />
                  ))}
                </div>
                <div className="flex gap-3">
                  <button onClick={() => setOtpModal(null)}
                    className="flex-1 border border-ink-200 py-3 rounded-xl font-display font-semibold text-sm text-ink-700 hover:bg-ink-50 transition active:scale-[0.97]">
                    Cancel
                  </button>
                  <button onClick={handleVerifyOtp} disabled={otpVerifying || otpDigits.join("").length !== 4}
                    className="flex-1 bg-amber-500 text-white py-3 rounded-xl font-display font-semibold text-sm hover:bg-amber-600 transition disabled:opacity-50 active:scale-[0.97] flex items-center justify-center gap-2">
                    {otpVerifying ? <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : "Verify OTP"}
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="text-center mb-6">
                  <div className="w-16 h-16 bg-green-100 rounded-2xl flex items-center justify-center mx-auto mb-3">
                    <span className="text-4xl">✅</span>
                  </div>
                  <h3 className="font-display font-bold text-ink-900 text-lg">OTP Verified!</h3>
                  <p className="text-ink-500 text-sm mt-1">The OTP matched. Confirm to complete this delivery.</p>
                </div>
                <div className="bg-green-50 border border-green-200 rounded-xl p-4 mb-5 flex items-center gap-3">
                  <span className="text-2xl">🔓</span>
                  <div>
                    <p className="text-sm font-bold text-green-700">Identity Confirmed</p>
                    <p className="text-xs text-green-600">Buyer verified — safe to hand over the package</p>
                  </div>
                </div>
                <div className="flex gap-3">
                  <button onClick={() => { setOtpModal(null); setOtpVerified(false); }}
                    className="flex-1 border border-ink-200 py-3 rounded-xl font-display font-semibold text-sm text-ink-700 hover:bg-ink-50 transition active:scale-[0.97]">
                    Cancel
                  </button>
                  <button onClick={handleConfirmDelivery} disabled={otpVerifying}
                    className="flex-1 bg-green-600 text-white py-3 rounded-xl font-display font-semibold text-sm hover:bg-green-700 transition disabled:opacity-50 active:scale-[0.97] flex items-center justify-center gap-2">
                    {otpVerifying ? <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : "✅ Mark Delivered"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};