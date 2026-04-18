import { useEffect, useState, useCallback } from "react";
import { vendorAPI, deliveryRequestAPI } from "../../services/apis/index";
import { useToastStore } from "../../store/toastStore";
import { SimpleConfirmModal } from "../../components/ui/ConfirmModal";
import Pagination from "../../components/ui/Pagination";

// Vendor can only pack — all downstream steps are handled by the delivery boy
const VENDOR_ACTIONS = {
  CONFIRMED:  { action: "PACK", label: "Mark as Packed", icon: "📦", color: "bg-indigo-600" },
  PROCESSING: { action: "PACK", label: "Mark as Packed", icon: "📦", color: "bg-indigo-600" },
};
function getVendorAction(itemStatus) {
  return VENDOR_ACTIONS[itemStatus] || null;
}

const STATUS_BADGE = {
  PENDING:          "bg-amber-50 text-amber-700 border-amber-200",
  CONFIRMED:        "bg-blue-50 text-blue-700 border-blue-200",
  PROCESSING:       "bg-indigo-50 text-indigo-700 border-indigo-200",
  PACKED:           "bg-indigo-50 text-indigo-700 border-indigo-200",
  PICKED_UP:        "bg-blue-50 text-blue-700 border-blue-200",
  SHIPPED:          "bg-purple-50 text-purple-700 border-purple-200",
  OUT_FOR_DELIVERY: "bg-orange-50 text-orange-700 border-orange-200",
  DELIVERED:        "bg-green-50 text-green-700 border-green-200",
  CANCELLED:        "bg-red-50 text-red-700 border-red-200",
};

// ── Assign Modal ─────────────────────────────────────────────────────────────
function AssignModal({ order, staff, onAssign, onClose }) {
  const [selected, setSelected] = useState("");
  const [saving, setSaving] = useState(false);
  const showToast = useToastStore(s => s.showToast);
  // Only show staff that have a linked user account (joined via request flow)
  const activeStaff = staff.filter(s => s.isActive && s.userId);

  const handleAssign = async () => {
    if (!selected) { showToast({ message: "Select a staff member", type: "error" }); return; }
    setSaving(true);
    try { await onAssign(order._id, selected); onClose(); }
    catch { /* parent shows error */ }
    finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-ink-100">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-display font-bold text-ink-900">Assign Delivery Staff</h3>
              {order.isDealOrder && (
                <span className="text-[10px] font-bold bg-orange-100 text-orange-700 border border-orange-200 px-2 py-0.5 rounded-full">B2B Deal</span>
              )}
            </div>
            <p className="text-xs text-ink-500 mt-0.5">Order #{order.orderNumber || order._id?.slice(-8).toUpperCase()} · ₹{order.totalAmount?.toLocaleString()}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-ink-50 text-ink-400 text-lg">✕</button>
        </div>

        {order.deliveryAddress?.city && (
          <div className="mx-5 mt-4 p-3 bg-sand-50 rounded-xl border border-ink-100 flex items-start gap-2">
            <span className="text-sm">📍</span>
            <div>
              <p className="text-xs font-semibold text-ink-700">{order.deliveryAddress.name}</p>
              <p className="text-xs text-ink-500">{[order.deliveryAddress.street, order.deliveryAddress.area, order.deliveryAddress.city, order.deliveryAddress.pincode].filter(Boolean).join(", ")}</p>
              {order.deliveryAddress.phone && <p className="text-xs text-ink-500 mt-0.5">📞 {order.deliveryAddress.phone}</p>}
            </div>
          </div>
        )}

        <div className="p-5 space-y-2 max-h-60 overflow-y-auto">
          {activeStaff.length === 0 ? (
            <div className="text-center py-6">
              <div className="text-3xl mb-2">🚴</div>
              <p className="text-sm font-semibold text-ink-700">No active delivery staff</p>
              <p className="text-xs text-ink-400 mt-1">
                Accept pending requests from delivery boys in the <strong>Requests</strong> tab.
              </p>
            </div>
          ) : activeStaff.map(s => (
            <label key={s._id}
              className={`flex items-center gap-3 p-3.5 rounded-xl border-2 cursor-pointer transition-all ${selected === s._id ? "border-brand-500 bg-brand-50" : "border-ink-200 hover:border-ink-300"}`}>
              <input type="radio" name="staff" value={s._id} checked={selected === s._id} onChange={() => setSelected(s._id)} className="sr-only" />
              <div className="w-9 h-9 rounded-xl bg-brand-100 text-brand-700 flex items-center justify-center font-bold flex-shrink-0">{s.name?.[0]?.toUpperCase()}</div>
              <div className="flex-1">
                <p className="text-sm font-semibold text-ink-900">{s.name}</p>
                <p className="text-xs text-ink-400">{s.phone}</p>
              </div>
              <span className={`text-xs px-2 py-0.5 rounded-full font-semibold flex-shrink-0 ${(s.activeDeliveries || 0) === 0 ? "bg-green-50 text-green-700" : (s.activeDeliveries || 0) < 3 ? "bg-amber-50 text-amber-700" : "bg-red-50 text-red-600"}`}>
                {s.activeDeliveries || 0} active
              </span>
            </label>
          ))}
        </div>

        <div className="flex gap-3 p-5 border-t border-ink-100">
          <button onClick={onClose} className="flex-1 py-3 rounded-xl border-2 border-ink-200 text-sm font-semibold text-ink-600 hover:border-ink-400">Cancel</button>
          <button onClick={handleAssign} disabled={saving || !selected || activeStaff.length === 0} className="flex-1 btn-primary py-3 text-sm disabled:opacity-50">
            {saving ? "Assigning…" : "Assign →"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Order Card ────────────────────────────────────────────────────────────────
function OrderCard({ order, staff, assignedStaffMap, onAssign, onAction, actionLoading }) {
  const [expanded, setExpanded] = useState(false);
  const assignedStaff = assignedStaffMap[order._id];
  const isDeal = order.isDealOrder;

  return (
    <div className={`card overflow-hidden ${isDeal ? "border-2 border-orange-300 shadow-orange-100 shadow-md" : ""}`}>
      {isDeal && (
        <div className="flex items-center gap-2 px-5 py-2 bg-gradient-to-r from-orange-50 to-amber-50 border-b border-orange-200">
          <span className="text-sm">🤝</span>
          <span className="text-xs font-bold text-orange-700 uppercase tracking-wide">Vendor–Vendor Deal Order</span>
          <span className="ml-auto text-[10px] text-orange-500 font-semibold bg-orange-100 px-2 py-0.5 rounded-full">B2B</span>
        </div>
      )}
      <div className={`flex items-center justify-between px-5 py-4 cursor-pointer transition-colors gap-3 ${isDeal ? "hover:bg-orange-50" : "hover:bg-sand-50"}`} onClick={() => setExpanded(e => !e)}>
        <div className="flex items-center gap-4 min-w-0 flex-1">
          <div className="flex-shrink-0">
            <p className="text-[10px] text-ink-400 font-medium uppercase tracking-wide">Order</p>
            <p className="text-sm font-bold text-ink-900 font-mono">#{order.orderNumber || order._id?.slice(-8).toUpperCase()}</p>
          </div>
          <div className="hidden sm:block w-px h-8 bg-ink-100 flex-shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-ink-800 truncate">{order.buyerName || "Customer"}</p>
            {order.deliveryAddress?.city && (
              <p className="text-xs text-ink-400 truncate">📍 {[order.deliveryAddress.area, order.deliveryAddress.city].filter(Boolean).join(", ")}</p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0 flex-wrap justify-end">
          <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${STATUS_BADGE[order.orderStatus] || "bg-ink-50 text-ink-600 border-ink-200"}`}>
            {order.orderStatus?.replace(/_/g, " ")}
          </span>
          <span className="font-bold text-ink-900 text-sm">₹{order.totalAmount?.toLocaleString()}</span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={`text-ink-400 transition-transform duration-200 ${expanded ? "rotate-180" : ""}`}>
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-ink-100">
          {order.deliveryAddress?.city && (
            <div className="px-5 py-3 bg-sand-50 border-b border-ink-100 flex items-start gap-2">
              <span className="text-sm flex-shrink-0">📍</span>
              <div>
                <p className="text-xs font-semibold text-ink-700">{order.deliveryAddress.name}</p>
                <p className="text-xs text-ink-500">{[order.deliveryAddress.street, order.deliveryAddress.area, order.deliveryAddress.city, order.deliveryAddress.state, order.deliveryAddress.pincode].filter(Boolean).join(", ")}</p>
                {order.deliveryAddress.phone && <p className="text-xs text-ink-500 mt-0.5">📞 {order.deliveryAddress.phone}</p>}
              </div>
            </div>
          )}

          <div className="px-5 py-3 border-b border-ink-100 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm">👤</span>
              {assignedStaff ? (
                <span className="text-sm text-ink-700 font-medium">
                  Assigned to <strong>{assignedStaff.name}</strong>
                  {assignedStaff.phone && <span className="text-ink-400 font-normal"> · {assignedStaff.phone}</span>}
                  {assignedStaff.assignmentStatus && (
                    <span className={`ml-2 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      assignedStaff.assignmentStatus === "DELIVERED"        ? "bg-green-100 text-green-700" :
                      assignedStaff.assignmentStatus === "OUT_FOR_DELIVERY" ? "bg-orange-100 text-orange-700" :
                      assignedStaff.assignmentStatus === "PICKED_UP"        ? "bg-blue-100 text-blue-700" :
                      "bg-amber-100 text-amber-700"
                    }`}>{assignedStaff.assignmentStatus.replace(/_/g, " ")}</span>
                  )}
                </span>
              ) : (
                <span className="text-sm text-ink-400">No staff assigned yet</span>
              )}
            </div>
            {order.orderStatus !== "DELIVERED" && (
              <button
                onClick={(e) => { e.stopPropagation(); onAssign(order); }}
                className={`text-xs font-semibold px-3 py-1.5 rounded-lg border transition-all flex-shrink-0 ${assignedStaff ? "border-ink-200 text-ink-600 hover:border-ink-400 bg-white" : "border-brand-400 text-brand-700 bg-brand-50 hover:bg-brand-100"}`}>
                {assignedStaff ? "Reassign" : "Assign Staff"}
              </button>
            )}
            {order.orderStatus === "DELIVERED" && assignedStaff && (
              <span className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-green-50 text-green-700 border border-green-200 flex-shrink-0">
                ✅ Delivered
              </span>
            )}
          </div>

          {order.items?.map((item, i) => {
            const productId = item.productId?._id || item.productId;
            const title = item.productId?.title || `Item ${i + 1}`;
            const key = `${order._id}-${productId}`;
            const next = getVendorAction(item.status || "CONFIRMED");

            return (
              <div key={i} className="px-5 py-4 border-b border-ink-100 last:border-0">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-sand-100 flex items-center justify-center flex-shrink-0 text-xl overflow-hidden">
                      {item.productId?.primaryImage ? <img src={item.productId.primaryImage} alt="" className="w-full h-full object-cover rounded-xl" /> : "📦"}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink-900 truncate">{title}</p>
                      <p className="text-xs text-ink-400">Qty: {item.quantity}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0 flex-wrap">
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${STATUS_BADGE[item.status] || "bg-ink-50 text-ink-600 border-ink-200"}`}>
                      {(item.status || "PENDING").replace(/_/g, " ")}
                    </span>
                    {next && (
                      <button
                        onClick={(e) => { e.stopPropagation(); onAction(order._id, productId, next.action); }}
                        disabled={!!actionLoading[key]}
                        className={`text-xs font-bold px-3 py-1.5 rounded-lg text-white transition-all disabled:opacity-50 ${next.color}`}>
                        {actionLoading[key] ? "…" : `${next.icon} ${next.label}`}
                      </button>
                    )}
                    {!next && item.status === "PACKED" && (
                      <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-1 rounded-lg">📦 Awaiting Pickup</span>
                    )}
                    {!next && ["PICKED_UP","SHIPPED","OUT_FOR_DELIVERY"].includes(item.status) && (
                      <span className="text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-1 rounded-lg">🚚 With Delivery Boy</span>
                    )}
                    {item.status === "DELIVERED" && (
                      <span className="text-xs font-semibold text-green-700 bg-green-50 border border-green-200 px-2 py-1 rounded-lg">✅ Done</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function VendorDelivery() {
  const showToast = useToastStore(s => s.showToast);
  const [tab, setTab] = useState("active");
  const [staff, setStaff] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [assignModal, setAssignModal] = useState(null);
  const [staffRemoveConfirm, setStaffRemoveConfirm] = useState(null);
  const [actionLoading, setActionLoading] = useState({});
  const [assignedStaffMap, setAssignedStaffMap] = useState({});
  const [requests, setRequests] = useState([]);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [page, setPage] = useState(1);

  const loadStaff = useCallback(() =>
    vendorAPI.getDeliveryStaff().then(r => setStaff(r.data?.data || [])).catch(() => {}), []);

  const loadOrders = useCallback(async () => {
    try {
      const res = await vendorAPI.getOrders({ limit: 100 });
      const all = res.data?.data?.orders || [];
      setOrders(all.filter(o => !["CANCELLED", "REFUNDED"].includes(o.orderStatus)));
    } catch { /* silent */ }
  }, []);

  const loadAssignments = useCallback(async () => {
    try {
      const res = await vendorAPI.getDeliveryAssignments();
      const assignments = res.data?.data || [];
      const map = {};
      assignments.forEach(a => {
        if (a.orderId?._id && a.status !== "REASSIGNED") {
          const orderId = a.orderId._id || a.orderId;
          map[orderId] = {
            staffId: a.deliveryPersonId?._id || a.deliveryPersonId,
            name: a.deliveryPersonId?.name || a.vendorStaffSnapshot?.name,
            phone: a.deliveryPersonId?.phone || a.vendorStaffSnapshot?.phone,
            assignmentStatus: a.status,
          };
        }
      });
      setAssignedStaffMap(map);
    } catch { /* silent */ }
  }, []);

  const loadRequests = useCallback(async () => {
    setRequestsLoading(true);
    try {
      const res = await deliveryRequestAPI.getPendingRequests();
      setRequests(res.data?.data || []);
    } catch { /* silent */ }
    finally { setRequestsLoading(false); }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    await Promise.allSettled([loadStaff(), loadOrders(), loadAssignments()]);
    setLoading(false);
  }, [loadStaff, loadOrders, loadAssignments]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadRequests(); }, [loadRequests]);

  const handleRequestResponse = async (requestId, action) => {
    try {
      await deliveryRequestAPI.respondToRequest(requestId, action);
      showToast({
        message: action === "ACCEPT" ? "Approved! Request sent to admin for final approval." : "Request declined",
        type: action === "ACCEPT" ? "success" : "info",
      });
      loadRequests();
      if (action === "ACCEPT") loadStaff();
    } catch (err) {
      showToast({ message: err?.response?.data?.message || "Failed", type: "error" });
    }
  };

  const handleAction = async (orderId, productId, action) => {
    const key = `${orderId}-${productId}`;
    setActionLoading(prev => ({ ...prev, [key]: true }));
    try {
      await vendorAPI.shipOrder(orderId, { productId, action });
      showToast({ message: "Status updated!", type: "success" });
      await loadOrders();
    } catch (err) {
      showToast({ message: err?.response?.data?.message || "Failed to update status", type: "error" });
    } finally {
      setActionLoading(prev => ({ ...prev, [key]: false }));
    }
  };

  const handleAssign = async (orderId, staffId) => {
    try {
      await vendorAPI.assignDelivery({ orderId, staffId });
      const person = staff.find(s => s._id === staffId);
      setAssignedStaffMap(prev => ({ ...prev, [orderId]: { staffId, name: person?.name, phone: person?.phone } }));
      showToast({ message: `Assigned to ${person?.name || "staff"}!`, type: "success" });
      loadAssignments();
    } catch (err) {
      showToast({ message: err?.response?.data?.message || "Assignment failed", type: "error" });
      throw err;
    }
  };

  const pendingRequests = requests.filter(r => r.status === "PENDING"); // pending vendor action
  // Only count staff with linked user accounts
  const linkedStaff = staff.filter(s => s.userId);
  const activeOrders = orders.filter(o =>
    ["CONFIRMED","PROCESSING","PACKED","PICKED_UP","SHIPPED","OUT_FOR_DELIVERY"].includes(o.orderStatus)
  );
  const needsAssignment = activeOrders.filter(o =>
    !assignedStaffMap[o._id] && ["CONFIRMED","PROCESSING","PACKED"].includes(o.orderStatus)
  );
  const inTransit = activeOrders.filter(o => ["SHIPPED","OUT_FOR_DELIVERY"].includes(o.orderStatus));
  const deliveredOrders = orders.filter(o => o.orderStatus === "DELIVERED");
  const tabOrders = tab === "active" ? activeOrders : deliveredOrders;
  const paginatedOrders = tabOrders.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const paginatedRequests = requests.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const paginatedStaff = linkedStaff.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="min-h-screen bg-sand-50 p-6">
      <div className="mb-6">
        <p className="section-label">Vendor</p>
        <h1 className="text-2xl font-display font-bold text-ink-900 mt-1">Delivery Management</h1>
        <p className="text-ink-400 text-sm mt-0.5">Manage your delivery team and track order fulfillment</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
        {[
          { label: "Delivery Staff",    value: linkedStaff.filter(s => s.isActive).length, icon: "👤", color: "text-brand-600" },
          { label: "Needs Assignment",  value: needsAssignment.length,  icon: "⚠️", color: "text-red-600" },
          { label: "In Transit",        value: inTransit.length,        icon: "🚚", color: "text-blue-600" },
          { label: "Delivered",         value: deliveredOrders.length,  icon: "✅", color: "text-green-600" },
        ].map((s, i) => (
          <div key={i} className="card p-4 flex items-center gap-3">
            <span className="text-2xl">{s.icon}</span>
            <div>
              <p className={`text-2xl font-display font-bold ${s.color}`}>{s.value}</p>
              <p className="text-xs text-ink-400 font-medium">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Tab bar — no Add Staff button */}
      <div className="flex gap-2 mb-5 flex-wrap">
        {[
          ["active",    "Active Orders",  activeOrders.length,    null],
          ["delivered", "Delivered",      deliveredOrders.length, null],
          ["staff",     "Delivery Staff", linkedStaff.length,     null],
          ["requests",  "Requests",       requests.length,        pendingRequests.length > 0 ? "red" : null],
        ].map(([t, label, count, badge]) => (
          <button key={t} onClick={() => { setTab(t); setPage(1); }}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all flex items-center gap-1.5 ${tab === t ? "bg-ink-900 text-white" : "bg-white border border-ink-200 text-ink-600 hover:border-ink-400"}`}>
            {label}
            {count > 0 && (
              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                badge === "red" ? "bg-red-500 text-white" :
                tab === t ? "bg-white/20 text-white" : "bg-ink-100 text-ink-600"
              }`}>{count}</span>
            )}
            {t === "active" && needsAssignment.length > 0 && tab !== "active" && <span className="w-2 h-2 rounded-full bg-red-500 inline-block" />}
          </button>
        ))}
      </div>

      {/* ── Content ── */}
      {loading ? (
        <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="card p-5"><div className="skeleton h-16 rounded-xl" /></div>)}</div>

      ) : tab === "requests" ? (
        /* Pending Requests */
        <div>
          {requestsLoading ? (
            <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="skeleton h-20 rounded-xl" />)}</div>
          ) : requests.length === 0 ? (
            <div className="card p-16 text-center">
              <div className="text-5xl mb-4">📭</div>
              <p className="font-display font-bold text-ink-900 text-lg">No requests yet</p>
              <p className="text-ink-500 text-sm mt-2 max-w-sm mx-auto">
                When a delivery boy registers and selects your store, their request will appear here for you to accept or decline.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {paginatedRequests.map(r => (
                <div key={r._id} className={`card p-5 flex items-center justify-between gap-4 flex-wrap ${r.status === "VENDOR_APPROVED" ? "border-green-200 bg-green-50/30" : r.status === "VENDOR_DECLINED" ? "opacity-60" : ""}`}>
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-brand-100 text-brand-700 flex items-center justify-center font-bold text-lg flex-shrink-0">
                      {r.applicantSnapshot?.name?.[0]?.toUpperCase() || "?"}
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-ink-900">{r.applicantSnapshot?.name || "Delivery Person"}</p>
                      <p className="text-xs text-ink-400 mt-0.5">
                        {r.applicantSnapshot?.phone && `📞 ${r.applicantSnapshot.phone}`}
                        {r.applicantSnapshot?.email && ` · ${r.applicantSnapshot.email}`}
                      </p>
                      <p className="text-xs text-ink-300 mt-0.5">
                        Applied {new Date(r.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    {r.status === "PENDING" ? (
                      <>
                        <button
                          onClick={() => handleRequestResponse(r._id, "DECLINE")}
                          className="px-3 py-1.5 rounded-lg border border-red-200 text-red-600 text-xs font-semibold hover:bg-red-50 transition-all">
                          Decline
                        </button>
                        <button
                          onClick={() => handleRequestResponse(r._id, "ACCEPT")}
                          className="px-3 py-1.5 rounded-lg bg-green-600 text-white text-xs font-bold hover:bg-green-700 transition-all">
                          ✓ Accept → Send to Admin
                        </button>
                      </>
                    ) : r.status === "VENDOR_APPROVED" ? (
                      <div className="text-right">
                        <span className="text-xs font-bold px-3 py-1.5 rounded-lg bg-blue-100 text-blue-700 block mb-1">
                          ✓ You Approved
                        </span>
                        <span className={`text-xs px-2 py-0.5 rounded-full border block text-center ${
                          r.adminStatus === "APPROVED" ? "bg-green-50 text-green-700 border-green-200" :
                          r.adminStatus === "REJECTED" ? "bg-red-50 text-red-700 border-red-200" :
                          "bg-amber-50 text-amber-700 border-amber-200"
                        }`}>
                          Admin: {r.adminStatus === "APPROVED" ? "✅ Approved" : r.adminStatus === "REJECTED" ? "❌ Rejected" : "⏳ Pending"}
                        </span>
                      </div>
                    ) : (
                      <span className="text-xs font-bold px-3 py-1.5 rounded-lg bg-ink-100 text-ink-500">
                        ❌ Declined
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

      ) : tab === "staff" ? (
        /* Delivery Staff */
        <div>
          <div className="mb-4 p-4 bg-brand-50 border border-brand-200 rounded-xl flex items-start gap-3">
            <span className="text-lg mt-0.5">ℹ️</span>
            <div>
              <p className="text-sm font-semibold text-brand-900">How delivery staff works</p>
              <p className="text-xs text-brand-700 mt-0.5">
                Delivery boys register their own account and select your store. Go to the{" "}
                <button onClick={() => setTab("requests")} className="underline font-semibold">Requests tab</button>{" "}
                to accept them. Once accepted, they appear here and you can assign orders to them. They can see and manage assigned orders from their own dashboard.
              </p>
            </div>
          </div>

          {linkedStaff.length === 0 ? (
            <div className="card p-16 text-center">
              <div className="text-5xl mb-4">🚴</div>
              <p className="font-display font-bold text-ink-900 text-lg">No delivery staff yet</p>
              <p className="text-ink-500 text-sm mt-2 mb-4">
                Once you accept a delivery boy's request, they'll appear here ready for assignments.
              </p>
              {pendingRequests.length > 0 && (
                <button onClick={() => setTab("requests")} className="btn-primary px-6 py-3 text-sm">
                  View {pendingRequests.length} Pending Request{pendingRequests.length !== 1 ? "s" : ""} →
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {paginatedStaff.map(s => (
                <div key={s._id} className={`card p-5 ${!s.isActive ? "opacity-60" : ""}`}>
                  <div className="flex items-center gap-4">
                    <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-brand-400 to-brand-600 text-white flex items-center justify-center font-bold text-lg flex-shrink-0">
                      {s.name?.[0]?.toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-semibold text-ink-900">{s.name}</p>
                        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${s.isActive ? "bg-green-50 text-green-700" : "bg-ink-100 text-ink-500"}`}>
                          {s.isActive ? "Active" : "Inactive"}
                        </span>
                        {(s.activeDeliveries || 0) > 0 && (
                          <span className="text-xs bg-amber-50 text-amber-700 px-2 py-0.5 rounded-full font-medium">{s.activeDeliveries} active</span>
                        )}
                      </div>
                      <p className="text-sm text-ink-500 mt-0.5">{s.phone}</p>
                      <p className="text-xs text-ink-400">{s.totalDeliveries || 0} total deliveries</p>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <button onClick={async () => {
                        try {
                          await vendorAPI.updateDeliveryStaff(s._id, { isActive: !s.isActive });
                          setStaff(prev => prev.map(m => m._id === s._id ? { ...m, isActive: !s.isActive } : m));
                          showToast({ message: `Staff ${!s.isActive ? "activated" : "deactivated"}`, type: "info" });
                        } catch { showToast({ message: "Failed to update", type: "error" }); }
                      }} className={`text-xs font-semibold px-3 py-1.5 rounded-lg border transition-all ${s.isActive ? "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100" : "bg-green-50 text-green-700 border-green-200 hover:bg-green-100"}`}>
                        {s.isActive ? "Deactivate" : "Activate"}
                      </button>
                      <button onClick={() => setStaffRemoveConfirm({ id: s._id, name: s.name })}
                        className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-red-50 text-red-600 border border-red-200 hover:bg-red-100 transition-all">
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

      ) : tabOrders.length === 0 ? (
        <div className="card p-16 text-center">
          <div className="text-5xl mb-4">{tab === "active" ? "🎉" : "📦"}</div>
          <p className="font-display font-bold text-ink-900 text-lg">{tab === "active" ? "No active orders" : "No delivered orders yet"}</p>
          <p className="text-ink-500 text-sm mt-2">{tab === "active" ? "Orders appear here once confirmed and paid." : "Completed deliveries show up here."}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {needsAssignment.length > 0 && tab === "active" && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2 text-sm">
              <span>⚠️</span>
              <span className="text-red-700 font-semibold">{needsAssignment.length} order{needsAssignment.length !== 1 ? "s" : ""} need{needsAssignment.length === 1 ? "s" : ""} a staff assignment.</span>
            </div>
          )}
          {paginatedOrders.map(order => (
            <OrderCard key={order._id} order={order} staff={staff} assignedStaffMap={assignedStaffMap}
              onAssign={o => setAssignModal(o)} onAction={handleAction} actionLoading={actionLoading} />
          ))}
        </div>
      )}

      {!loading && tab === "requests" && requests.length > 0 && (
        <Pagination
          page={page}
          totalPages={Math.max(1, Math.ceil(requests.length / PAGE_SIZE))}
          total={requests.length}
          onPageChange={setPage}
        />
      )}
      {!loading && tab === "staff" && linkedStaff.length > 0 && (
        <Pagination
          page={page}
          totalPages={Math.max(1, Math.ceil(linkedStaff.length / PAGE_SIZE))}
          total={linkedStaff.length}
          onPageChange={setPage}
        />
      )}
      {!loading && (tab === "active" || tab === "delivered") && tabOrders.length > 0 && (
        <Pagination
          page={page}
          totalPages={Math.max(1, Math.ceil(tabOrders.length / PAGE_SIZE))}
          total={tabOrders.length}
          onPageChange={setPage}
        />
      )}

      {assignModal && <AssignModal order={assignModal} staff={staff} onAssign={handleAssign} onClose={() => setAssignModal(null)} />}

      <SimpleConfirmModal
        open={!!staffRemoveConfirm}
        title="Remove Staff Member"
        message={`Are you sure you want to remove "${staffRemoveConfirm?.name}" from your delivery team? They will need to send a new request to rejoin.`}
        confirmLabel="Remove"
        danger
        onConfirm={async () => {
          const { id } = staffRemoveConfirm;
          setStaffRemoveConfirm(null);
          try {
            await vendorAPI.deleteDeliveryStaff(id);
            setStaff(prev => prev.filter(m => m._id !== id));
            showToast({ message: "Staff member removed", type: "info" });
          } catch { showToast({ message: "Failed to remove staff", type: "error" }); }
        }}
        onCancel={() => setStaffRemoveConfirm(null)}
      />
    </div>
  );
};
const PAGE_SIZE = 10;
