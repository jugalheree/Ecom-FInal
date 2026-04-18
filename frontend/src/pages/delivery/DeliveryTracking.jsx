import { useEffect, useState, useCallback, useRef } from "react";
import { assignmentAPI } from "../../services/apis/index";
import { useToastStore } from "../../store/toastStore";

const STEPS = [
  { key: "ORDER_PLACED",      label: "Order Placed",     icon: "🛒" },
  { key: "CONFIRMED",         label: "Confirmed",        icon: "✅" },
  { key: "PACKED",            label: "Packed",           icon: "📦" },
  { key: "PICKED_UP",         label: "Picked Up",        icon: "🚛" },
  { key: "OUT_FOR_DELIVERY",  label: "Out for Delivery", icon: "📍" },
  { key: "DELIVERED",         label: "Delivered",        icon: "🏠" },
];

const STATUS_IDX = {
  CONFIRMED: 1, PROCESSING: 1, PACKED: 2,
  PICKED_UP: 3, ACCEPTED: 3, SHIPPED: 3,
  OUT_FOR_DELIVERY: 4, DELIVERED: 5,
};

const ASSIGN_TO_ORDER_STATUS = {
  ASSIGNED:         "CONFIRMED",
  ACCEPTED:         "PICKED_UP",
  PICKED_UP:        "PICKED_UP",
  OUT_FOR_DELIVERY: "OUT_FOR_DELIVERY",
  DELIVERED:        "DELIVERED",
};

const STATUS_BADGE = {
  ASSIGNED:         "bg-amber-50 text-amber-700",
  ACCEPTED:         "bg-blue-50 text-blue-700",
  PICKED_UP:        "bg-indigo-50 text-indigo-700",
  OUT_FOR_DELIVERY: "bg-orange-50 text-orange-700",
  DELIVERED:        "bg-green-50 text-green-700",
  RETURN_PICKUP:    "bg-purple-50 text-purple-700",
  RETURN_DELIVERED: "bg-green-50 text-green-700",
  FAILED:           "bg-red-50 text-red-700",
};

export default function DeliveryTracking() {
  const showToast = useToastStore((s) => s.showToast);
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading]         = useState(true);
  const [selected, setSelected]       = useState(null);
  const [locationMap, setLocationMap] = useState({});
  const [locating, setLocating]       = useState(false);

  const loadAssignments = useCallback(() => {
    assignmentAPI.getMy()
      .then((r) => {
        const list = r.data?.data || [];
        const active = list.filter(a => !["FAILED","REASSIGNED","DELIVERED","RETURN_DELIVERED"].includes(a.status));
        setAssignments(active);
        setSelected(prev => {
          if (prev && active.find(a => a._id === prev)) return prev;
          return active.length > 0 ? active[0]._id : null;
        });
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadAssignments();
    const timer = setInterval(loadAssignments, 60_000);
    return () => clearInterval(timer);
  }, [loadAssignments]);

  const handleShareLocation = (assignmentId) => {
    if (!assignmentId) {
      showToast({ message: "Select a delivery from the list first", type: "error" });
      return;
    }
    if (!navigator.geolocation) {
      showToast({ message: "Geolocation is not supported by your browser", type: "error" });
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude, assignmentId };
        try {
          await assignmentAPI.updateLocation(coords);
          setLocationMap(prev => ({ ...prev, [assignmentId]: { ...coords, sharedAt: new Date(), syncFailed: false } }));
          showToast({ message: "📍 Location shared with buyer!", type: "success" });
        } catch {
          setLocationMap(prev => ({ ...prev, [assignmentId]: { ...coords, sharedAt: new Date(), syncFailed: true } }));
          showToast({ message: "Location captured but failed to sync. Tap again to retry.", type: "error" });
        } finally {
          setLocating(false);
        }
      },
      (err) => {
        const msgs = { 1: "Location access denied. Enable it in browser settings.", 2: "Location unavailable.", 3: "Location request timed out." };
        showToast({ message: msgs[err.code] || "Could not get location.", type: "error" });
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 }
    );
  };

  const currentAssignment = assignments.find(a => a._id === selected);
  const order             = currentAssignment?.orderId;
  const orderStatus       = ASSIGN_TO_ORDER_STATUS[currentAssignment?.status] || "CONFIRMED";
  const stepIdx           = STATUS_IDX[orderStatus] ?? 1;
  const myLoc             = selected ? locationMap[selected] : null;

  return (
    <div className="min-h-screen bg-sand-50 p-6">
      <div className="mb-6">
        <p className="section-label">Delivery</p>
        <h1 className="text-2xl font-display font-bold text-ink-900 mt-1">Live Tracking</h1>
        <p className="text-ink-400 text-sm mt-0.5">Track and share your location for active deliveries</p>
      </div>

      {loading ? (
        <div className="space-y-4">{[1,2].map(i => <div key={i} className="card p-6"><div className="skeleton h-20 rounded-xl"/></div>)}</div>
      ) : assignments.length === 0 ? (
        <div className="card p-16 text-center">
          <div className="text-5xl mb-4">🗺️</div>
          <h3 className="font-display font-bold text-ink-900 text-lg">No active deliveries</h3>
          <p className="text-ink-500 text-sm mt-2">Active assigned deliveries appear here. Check your Orders tab.</p>
        </div>
      ) : (
        <div className="flex flex-col lg:flex-row gap-6">

          {/* Assignment sidebar */}
          <div className="w-full lg:w-72 flex-shrink-0 space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-ink-400 mb-2">
              Your Deliveries ({assignments.length})
            </p>
            {assignments.map(a => {
              const o = a.orderId;
              const loc = locationMap[a._id];
              return (
                <button key={a._id} onClick={() => setSelected(a._id)}
                  className={`w-full text-left p-4 rounded-2xl border-2 transition-all ${
                    selected === a._id ? "border-brand-400 bg-brand-50" : "border-ink-200 bg-white hover:border-ink-300"
                  }`}>
                  <p className="font-mono text-xs font-bold text-ink-600">
                    #{o?.orderNumber || o?._id?.slice(-8).toUpperCase() || a._id.slice(-8).toUpperCase()}
                  </p>
                  <p className="text-sm font-semibold text-ink-900 mt-1">{o?.buyerId?.name || "Customer"}</p>
                  <p className="text-xs text-ink-400 mt-0.5 truncate">📍 {o?.deliveryAddress?.city || "—"}</p>
                  <div className="flex items-center gap-2 mt-2 flex-wrap">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${STATUS_BADGE[a.status] || "bg-ink-50 text-ink-600"}`}>
                      {a.status?.replace(/_/g," ")}
                    </span>
                    {loc && !loc.syncFailed && (
                      <span className="text-[10px] font-bold text-green-600 bg-green-50 px-2 py-0.5 rounded-full">📡 Shared</span>
                    )}
                    {loc?.syncFailed && (
                      <span className="text-[10px] font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded-full">⚠️ Retry</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Detail panel */}
          {currentAssignment && (
            <div className="flex-1 space-y-4">

              {/* Progress stepper */}
              <div className="card p-6">
                <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
                  <div>
                    <p className="text-xs text-ink-400 font-medium">Order</p>
                    <p className="font-mono font-bold text-ink-900">
                      #{order?.orderNumber || order?._id?.slice(-8).toUpperCase() || "—"}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-ink-400">Amount</p>
                    <p className="font-bold text-ink-900">₹{order?.totalAmount?.toLocaleString() || "—"}</p>
                  </div>
                </div>
                {currentAssignment.vendorId?.shopName && (
                  <div className="mb-4 p-2.5 bg-sand-50 rounded-xl border border-ink-100 flex items-center gap-2">
                    <span className="text-sm">🏪</span>
                    <p className="text-xs font-semibold text-ink-700">Pickup from: {currentAssignment.vendorId.shopName}</p>
                  </div>
                )}
                <div className="flex items-center justify-between mt-6 relative">
                  <div className="absolute top-5 left-0 right-0 h-0.5 bg-ink-100 z-0" />
                  <div className="absolute top-5 left-0 h-0.5 bg-brand-500 z-0 transition-all duration-700"
                    style={{ width: `${(stepIdx / (STEPS.length - 1)) * 100}%` }} />
                  {STEPS.map((s, i) => (
                    <div key={s.key} className="flex flex-col items-center z-10 flex-1">
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center text-lg border-2 transition-all ${
                        i < stepIdx ? "bg-brand-500 border-brand-500 text-white" :
                        i === stepIdx ? "bg-white border-brand-500 shadow-lg" :
                        "bg-white border-ink-200 opacity-50"
                      }`}>{s.icon}</div>
                      <p className={`text-[10px] font-semibold mt-2 text-center leading-tight max-w-[56px] ${
                        i <= stepIdx ? "text-ink-700" : "text-ink-400"
                      }`}>{s.label}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Location share card */}
              <div className={`card p-5 border-2 transition-all ${
                myLoc?.syncFailed ? "border-red-200 bg-red-50/40" :
                myLoc ? "border-green-200 bg-green-50" :
                "border-dashed border-ink-200"
              }`}>
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="flex-1">
                    <h3 className="font-display font-bold text-ink-900 flex items-center gap-2 flex-wrap">
                      📡 Share Your Location
                      {myLoc && !myLoc.syncFailed && (
                        <span className="text-[10px] font-bold bg-green-100 text-green-700 px-2 py-0.5 rounded-full animate-pulse">LIVE</span>
                      )}
                      {myLoc?.syncFailed && (
                        <span className="text-[10px] font-bold bg-red-100 text-red-700 px-2 py-0.5 rounded-full">SYNC FAILED</span>
                      )}
                    </h3>
                    {myLoc ? (
                      <div className="mt-1 space-y-0.5">
                        <p className="text-xs font-mono text-ink-600">{myLoc.lat.toFixed(5)}, {myLoc.lng.toFixed(5)}</p>
                        <p className={`text-xs font-medium ${myLoc.syncFailed ? "text-red-600" : "text-green-700"}`}>
                          {myLoc.syncFailed
                            ? "⚠️ Not synced to server — tap Update to retry"
                            : `✓ Buyer can see your location · ${myLoc.sharedAt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`}
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs text-ink-400 mt-1">
                        Tap to share your real-time location with the buyer. Each tap updates to your latest position.
                      </p>
                    )}
                  </div>
                  <button
                    onClick={() => handleShareLocation(currentAssignment._id)}
                    disabled={locating}
                    className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all disabled:opacity-50 flex-shrink-0 ${
                      myLoc?.syncFailed ? "bg-red-600 text-white hover:bg-red-700" :
                      myLoc ? "bg-green-600 text-white hover:bg-green-700" :
                      "bg-brand-600 text-white hover:bg-brand-700"
                    }`}>
                    {locating
                      ? <><div className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" /> Getting…</>
                      : myLoc ? "📡 Update Location" : "📍 Share Location"}
                  </button>
                </div>
                {myLoc && !myLoc.syncFailed && (
                  <a href={`https://www.google.com/maps?q=${myLoc.lat},${myLoc.lng}`}
                    target="_blank" rel="noopener noreferrer"
                    className="mt-3 inline-flex items-center gap-1.5 text-xs text-brand-600 font-semibold hover:text-brand-800">
                    🗺️ Preview on Google Maps →
                  </a>
                )}
              </div>

              {/* Delivery address */}
              {order?.deliveryAddress && (
                <div className="card p-5">
                  <h3 className="font-display font-bold text-ink-900 mb-3">📍 Deliver To</h3>
                  <p className="text-sm font-semibold text-ink-800">{order.deliveryAddress.name}</p>
                  <p className="text-sm text-ink-600 mt-0.5 leading-relaxed">
                    {[order.deliveryAddress.street, order.deliveryAddress.area, order.deliveryAddress.city, order.deliveryAddress.state, order.deliveryAddress.pincode].filter(Boolean).join(", ")}
                  </p>
                  <div className="flex items-center gap-3 mt-3 flex-wrap">
                    {order.deliveryAddress.phone && (
                      <a href={`tel:${order.deliveryAddress.phone}`}
                        className="inline-flex items-center gap-1.5 text-sm text-brand-600 font-semibold hover:text-brand-800">
                        📞 {order.deliveryAddress.phone}
                      </a>
                    )}
                    {order.deliveryAddress.city && (
                      <a href={`https://www.google.com/maps/search/${encodeURIComponent(
                        [order.deliveryAddress.street, order.deliveryAddress.area, order.deliveryAddress.city].filter(Boolean).join(", ")
                      )}`} target="_blank" rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-ink-400 hover:text-brand-600 transition-colors">
                        🗺️ Open in Maps
                      </a>
                    )}
                  </div>
                </div>
              )}

              {/* Buyer contact */}
              {order?.buyerId && (
                <div className="card p-5 flex items-center gap-4">
                  <div className="w-11 h-11 rounded-xl bg-brand-100 text-brand-700 flex items-center justify-center font-bold text-lg flex-shrink-0">
                    {order.buyerId.name?.[0]?.toUpperCase() || "?"}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-ink-400 font-medium">Buyer</p>
                    <p className="font-semibold text-ink-900">{order.buyerId.name}</p>
                    {order.buyerId.phone && <p className="text-xs text-ink-500 mt-0.5">{order.buyerId.phone}</p>}
                  </div>
                  {order.buyerId.phone && (
                    <a href={`tel:${order.buyerId.phone}`}
                      className="flex-shrink-0 flex items-center gap-1.5 text-sm font-bold text-white bg-brand-600 hover:bg-brand-700 px-3 py-2 rounded-xl transition-all">
                      📞 Call
                    </a>
                  )}
                </div>
              )}

              {/* Tracking history */}
              {order?.deliveryTracking?.length > 0 && (
                <div className="card p-5">
                  <h3 className="font-display font-bold text-ink-900 mb-4">Tracking History</h3>
                  <div className="space-y-3">
                    {[...order.deliveryTracking].reverse().map((t, i) => (
                      <div key={i} className="flex items-start gap-3">
                        <div className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${i === 0 ? "bg-brand-500" : "bg-ink-300"}`} />
                        <div>
                          <p className="text-sm font-semibold text-ink-800">{t.status?.replace(/_/g," ")}</p>
                          {t.message && <p className="text-xs text-ink-500">{t.message}</p>}
                          <p className="text-xs text-ink-400 mt-0.5">
                            {t.timestamp && new Date(t.timestamp).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};