import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuthStore } from "../../store/authStore";
import { useToastStore } from "../../store/toastStore";
import { advancedOrderAPI } from "../../services/apis/index";

function formatDate(d) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

const SCHEDULE_STATUS_CONFIG = {
  PENDING:    { label: "Pending", color: "bg-gray-100 text-gray-600", icon: "⏳" },
  PROCESSING: { label: "Processing", color: "bg-orange-100 text-orange-700", icon: "⚙️" },
  DELIVERED:  { label: "Delivered", color: "bg-green-100 text-green-700", icon: "✅" },
  FAILED:     { label: "Failed", color: "bg-red-100 text-red-700", icon: "❌" },
  SKIPPED:    { label: "Skipped", color: "bg-gray-100 text-gray-500", icon: "⏭️" },
};

const STATUS_CONFIG = {
  PENDING_APPROVAL:    { label: "Pending Approval", color: "text-yellow-700 bg-yellow-50 border-yellow-200" },
  APPROVED:            { label: "Approved", color: "text-blue-700 bg-blue-50 border-blue-200" },
  SCHEDULED:           { label: "Scheduled", color: "text-indigo-700 bg-indigo-50 border-indigo-200" },
  ACTIVE:              { label: "Active", color: "text-green-700 bg-green-50 border-green-200" },
  PARTIALLY_DELIVERED: { label: "Partially Delivered", color: "text-teal-700 bg-teal-50 border-teal-200" },
  COMPLETED:           { label: "Completed", color: "text-emerald-700 bg-emerald-50 border-emerald-200" },
  CANCELLED:           { label: "Cancelled", color: "text-gray-600 bg-gray-50 border-gray-200" },
  FAILED:              { label: "Failed", color: "text-red-700 bg-red-50 border-red-200" },
};

export default function BuyerAdvancedOrderDetail() {
  const { advancedOrderId } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const showToast = useToastStore((s) => s.showToast);

  const [ao, setAo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [showCancelDialog, setShowCancelDialog] = useState(false);

  const fetchDetail = async () => {
    setLoading(true);
    try {
      const res = await advancedOrderAPI.getAdvancedOrderDetail(advancedOrderId);
      setAo(res.data?.data);
    } catch (err) {
      showToast({ message: err?.response?.data?.message || "Failed to load order", type: "error" });
    } finally { setLoading(false); }
  };

  useEffect(() => { fetchDetail(); }, [advancedOrderId]);

  const handleCancel = async () => {
    if (!cancelReason.trim()) { showToast({ message: "Please provide a cancellation reason", type: "error" }); return; }
    setCancelling(true);
    try {
      await advancedOrderAPI.cancelAdvancedOrder(advancedOrderId, { reason: cancelReason });
      showToast({ message: "Advanced order cancelled. Refund will be processed.", type: "success" });
      fetchDetail();
      setShowCancelDialog(false);
    } catch (err) {
      showToast({ message: err?.response?.data?.message || "Failed to cancel", type: "error" });
    } finally { setCancelling(false); }
  };

  if (loading) return (
    <div className="min-h-screen bg-sand-50 py-10">
      <div className="container-app max-w-3xl space-y-4">
        {[...Array(4)].map((_, i) => <div key={i} className="card p-6 animate-pulse h-24 bg-sand-100" />)}
      </div>
    </div>
  );

  if (!ao) return (
    <div className="min-h-screen bg-sand-50 flex items-center justify-center">
      <div className="text-center">
        <div className="text-5xl mb-4">📋</div>
        <p className="text-ink-500">Order not found.</p>
        <button onClick={() => navigate("/advanced-orders")} className="btn-primary mt-4 px-6 py-2">← Back to Orders</button>
      </div>
    </div>
  );

  const order = ao.orderId;
  const statusCfg = STATUS_CONFIG[ao.status] || { label: ao.status, color: "text-gray-600 bg-gray-50 border-gray-200" };
  const deliveredCount = ao.deliverySchedules?.filter((s) => s.status === "DELIVERED").length || 0;
  const totalCount = ao.maxOccurrences || 1;
  const canCancel = !["COMPLETED", "CANCELLED"].includes(ao.status) && ao.status !== "PARTIALLY_DELIVERED";

  return (
    <div className="min-h-screen bg-sand-50 py-10">
      <div className="container-app max-w-3xl">
        {/* Back */}
        <button onClick={() => navigate("/advanced-orders")} className="text-sm text-ink-400 hover:text-ink-700 font-semibold mb-6 flex items-center gap-1">
          ← My Advanced Orders
        </button>

        {/* Header */}
        <div className="card p-6 mb-6">
          <div className="flex items-start justify-between flex-wrap gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <h1 className="text-xl font-display font-bold text-ink-900">{order?.orderNumber}</h1>
                <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${ao.orderType === "INTERVAL" ? "bg-purple-100 text-purple-700" : "bg-blue-100 text-blue-700"}`}>
                  {ao.orderType === "INTERVAL" ? "🔁 Interval" : "📅 Scheduled"}
                </span>
              </div>
              <p className="text-xs text-ink-400">Placed {formatDate(ao.createdAt)}</p>
            </div>
            <span className={`inline-flex items-center px-3 py-1.5 rounded-xl text-sm font-bold border ${statusCfg.color}`}>
              {statusCfg.label}
            </span>
          </div>

          {/* Vendor Approval Banner */}
          <div className={`mt-4 flex items-center gap-3 px-4 py-3 rounded-xl border ${ao.vendorApprovalStatus === "APPROVED" ? "bg-green-50 border-green-200" : ao.vendorApprovalStatus === "REJECTED" ? "bg-red-50 border-red-200" : "bg-amber-50 border-amber-200"}`}>
            <span className="text-xl">
              {ao.vendorApprovalStatus === "APPROVED" ? "✅" : ao.vendorApprovalStatus === "REJECTED" ? "❌" : "⏳"}
            </span>
            <div>
              <p className="text-sm font-bold text-ink-800">
                Vendor {ao.vendorApprovalStatus === "PENDING" ? "Review Pending" : ao.vendorApprovalStatus === "APPROVED" ? "Approved" : "Rejected"}
              </p>
              {ao.vendorRejectionReason && <p className="text-xs text-red-600 mt-0.5">Reason: {ao.vendorRejectionReason}</p>}
              {ao.vendorApprovalStatus === "PENDING" && <p className="text-xs text-ink-500 mt-0.5">Waiting for vendor to approve your order</p>}
            </div>
          </div>

          {/* Key metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
            {[
              { label: "Per Delivery", value: `₹${order?.totalAmount?.toLocaleString() || 0}` },
              { label: "Occurrences", value: `${deliveredCount}/${totalCount}` },
              ao.orderType === "INTERVAL"
                ? { label: "Interval", value: `Every ${ao.recurringIntervalDays}d` }
                : { label: "Delivery Date", value: formatDate(ao.scheduledDate) },
              { label: "Min Delivery Days", value: `${ao.minVendorDeliveryDays}d` },
            ].map((m, i) => (
              <div key={i} className="bg-sand-50 rounded-xl p-3 text-center">
                <p className="text-sm font-bold text-ink-900">{m.value}</p>
                <p className="text-xs text-ink-400 mt-0.5">{m.label}</p>
              </div>
            ))}
          </div>

          {/* Progress for interval */}
          {ao.orderType === "INTERVAL" && totalCount > 1 && (
            <div className="mt-4">
              <div className="flex justify-between text-xs text-ink-500 mb-1.5">
                <span>Delivery progress</span>
                <span>{Math.round((deliveredCount / totalCount) * 100)}%</span>
              </div>
              <div className="h-2 bg-ink-100 rounded-full overflow-hidden">
                <div className="h-full bg-brand-500 rounded-full transition-all" style={{ width: `${(deliveredCount / totalCount) * 100}%` }} />
              </div>
            </div>
          )}
        </div>

        {/* Delivery Schedules */}
        <div className="card p-6 mb-6">
          <h2 className="font-display font-bold text-ink-900 mb-4">Delivery Schedule</h2>
          <div className="space-y-3 max-h-96 overflow-y-auto">
            {(ao.deliverySchedules || []).map((s, i) => {
              const cfg = SCHEDULE_STATUS_CONFIG[s.status] || SCHEDULE_STATUS_CONFIG.PENDING;
              const isPast = new Date(s.scheduledDate) < new Date() && s.status === "PENDING";
              return (
                <div key={s._id || i} className={`flex items-center gap-3 p-3 rounded-xl border ${s.status === "DELIVERED" ? "bg-green-50 border-green-200" : isPast ? "bg-red-50 border-red-200" : "bg-white border-ink-100"}`}>
                  <span className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${s.status === "DELIVERED" ? "bg-green-200 text-green-800" : "bg-ink-100 text-ink-600"}`}>
                    {s.occurrenceNumber}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-ink-800">{formatDate(s.scheduledDate)}</p>
                    {s.deliveredAt && <p className="text-xs text-green-600">Delivered {formatDate(s.deliveredAt)}</p>}
                    {s.notes && <p className="text-xs text-ink-400">{s.notes}</p>}
                    {isPast && <p className="text-xs text-red-500">Overdue</p>}
                  </div>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold flex-shrink-0 ${cfg.color}`}>
                    {cfg.icon} {cfg.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Order Items */}
        {order?.items?.length > 0 && (
          <div className="card p-6 mb-6">
            <h2 className="font-display font-bold text-ink-900 mb-4">Items</h2>
            <div className="space-y-3">
              {order.items.map((item, i) => (
                <div key={i} className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-sand-100 flex items-center justify-center flex-shrink-0">🛍️</div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-ink-800">{item.productId?.title || "Product"}</p>
                    <p className="text-xs text-ink-400">Qty {item.quantity} × ₹{item.priceAtPurchase}</p>
                  </div>
                  <span className="font-bold text-ink-900">₹{(item.quantity * item.priceAtPurchase).toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Delivery Address */}
        {order?.deliveryAddress && (
          <div className="card p-6 mb-6">
            <h2 className="font-display font-bold text-ink-900 mb-3">Delivery Address</h2>
            <p className="text-sm text-ink-700 font-medium">{order.deliveryAddress.name}</p>
            <p className="text-sm text-ink-500">{order.deliveryAddress.street}, {order.deliveryAddress.area}</p>
            <p className="text-sm text-ink-500">{order.deliveryAddress.city}, {order.deliveryAddress.state} — {order.deliveryAddress.pincode}</p>
          </div>
        )}

        {/* Cancel */}
        {canCancel && (
          <div className="card p-6 border-red-100">
            <h2 className="font-display font-bold text-red-700 mb-2">Cancel Order</h2>
            <p className="text-sm text-ink-500 mb-4">
              {ao.status === "PENDING_APPROVAL"
                ? "You can cancel this order before vendor approval for a full refund."
                : "Cancelling after vendor approval may result in a partial refund based on deliveries completed."}
            </p>
            {!showCancelDialog ? (
              <button onClick={() => setShowCancelDialog(true)} className="px-5 py-2.5 rounded-xl border-2 border-red-300 text-red-600 font-semibold text-sm hover:bg-red-50 transition-all">
                Cancel This Order
              </button>
            ) : (
              <div className="space-y-3">
                <textarea
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Please provide a reason for cancellation..."
                  rows={3}
                  className="input-base w-full text-sm"
                />
                <div className="flex gap-3">
                  <button onClick={handleCancel} disabled={cancelling} className="px-5 py-2.5 rounded-xl bg-red-500 text-white font-semibold text-sm hover:bg-red-600 disabled:opacity-50 transition-all">
                    {cancelling ? "Cancelling..." : "Confirm Cancel"}
                  </button>
                  <button onClick={() => { setShowCancelDialog(false); setCancelReason(""); }} className="px-5 py-2.5 rounded-xl border-2 border-ink-200 text-sm font-semibold text-ink-600 hover:border-ink-400 transition-all">
                    Keep Order
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
