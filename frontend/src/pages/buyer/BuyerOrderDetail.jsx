import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useOrderStore } from "../../store/orderStore";
import { useToastStore } from "../../store/toastStore";
import { assignmentAPI } from "../../services/apis/index";

const TERMINAL = ["CANCELLED", "DELIVERED", "COMPLETED", "REFUNDED", "RETURNED"];

const STATUS_COLORS = {
  PENDING_PAYMENT: "text-amber-700 bg-amber-50 border-amber-200",
  CONFIRMED:       "text-blue-700 bg-blue-50 border-blue-200",
  PROCESSING:      "text-indigo-700 bg-indigo-50 border-indigo-200",
  SHIPPED:         "text-purple-700 bg-purple-50 border-purple-200",
  DELIVERED:       "text-emerald-700 bg-emerald-50 border-emerald-200",
  CANCELLED:       "text-red-700 bg-red-50 border-red-200",
  RETURNED:        "text-orange-700 bg-orange-50 border-orange-200",
  REFUNDED:        "text-teal-700 bg-teal-50 border-teal-200",
};

const ITEM_STATUS_COLORS = {
  PENDING:          "text-amber-700 bg-amber-50",
  CONFIRMED:        "text-blue-700 bg-blue-50",
  SHIPPED:          "text-purple-700 bg-purple-50",
  DELIVERED:        "text-emerald-700 bg-emerald-50",
  CANCELLED:        "text-red-700 bg-red-50",
  RETURN_REQUESTED: "text-orange-700 bg-orange-50",
  RETURNED:         "text-orange-700 bg-orange-50",
  REFUNDED:         "text-teal-700 bg-teal-50",
};

const PAYMENT_COLORS = {
  PENDING:  "text-amber-700 bg-amber-50 border-amber-200",
  PAID:     "text-emerald-700 bg-emerald-50 border-emerald-200",
  FAILED:   "text-red-700 bg-red-50 border-red-200",
  REFUNDED: "text-teal-700 bg-teal-50 border-teal-200",
};

const TIMELINE_ICONS = {
  ORDER_PLACED:      "🛒",
  PAYMENT_CONFIRMED: "✅",
  ITEM_SHIPPED:      "🚚",
  DELIVERED:         "📦",
  RETURN_REQUESTED:  "↩️",
  RETURN_APPROVED:   "✅",
  RETURN_PICKED_UP:  "🚛",
  RETURN_RECEIVED:   "🏠",
  REFUND_COMPLETED:  "💰",
};

const RETURN_REASONS = [
  "Defective / Damaged product",
  "Wrong item received",
  "Item not as described",
  "Changed my mind",
  "Duplicate order",
  "Other",
];

export default function BuyerOrderDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const {
    currentOrder, timeline, loading,
    payOrder, fetchOrderDetails, fetchOrderTimeline,
    confirmDelivery, cancelOrder, requestReturn,
  } = useOrderStore();
  const showToast = useToastStore((s) => s.showToast);

  const [cancelModal, setCancelModal] = useState(false);
  const [returnModal, setReturnModal] = useState(null); // item
  const [returnForm, setReturnForm] = useState({ reason: "", description: "", quantity: 1, images: [] });
  const [actionLoading, setActionLoading] = useState(false);
  const [deliveryLocation, setDeliveryLocation] = useState(null);

  // Terminal order statuses where a "delivery partner on the way" card makes no sense
  const TERMINAL_ORDER_STATUSES = ["DELIVERED", "CANCELLED", "REFUNDED", "RETURNED", "RETURN_PICKED_UP"];

  const fetchDeliveryLocation = async (orderId) => {
    try {
      const res = await assignmentAPI.getOrderLocation(orderId);
      // Backend only returns data when assignment is in-transit; null means cleared/done
      setDeliveryLocation(res.data?.data || null);
    } catch { /* silent */ }
  };

  useEffect(() => {
    fetchOrderDetails(id).then((res) => {
      if (!res.success) {
        const msg = res.message || "";
        // Suppress auth errors — handled by global interceptor
        if (!msg.includes("unauthorized") && !msg.includes("401") && !msg.includes("token")) {
          showToast({ message: msg || "Failed to load order", type: "error" });
        }
      }
    });
    fetchOrderTimeline(id);
    fetchDeliveryLocation(id);
  }, [id]);

  // Clear stale location data whenever the order reaches a terminal state
  useEffect(() => {
    if (currentOrder?.order?.orderStatus && TERMINAL_ORDER_STATUSES.includes(currentOrder.order.orderStatus)) {
      setDeliveryLocation(null);
    }
  }, [currentOrder?.order?.orderStatus]);

  const handlePay = async () => {
    const orderId = currentOrder?.order?.orderId || id;
    const result = await payOrder(orderId);
    if (result.success) {
      showToast({ message: "Payment successful!", type: "success" });
      fetchOrderDetails(id);
      fetchOrderTimeline(id);
    } else {
      showToast({ message: result.message || "Payment failed", type: "error" });
    }
  };

  const handleCancel = async () => {
    setActionLoading(true);
    const result = await cancelOrder(currentOrder?.order?.orderId || id);
    setActionLoading(false);
    setCancelModal(false);
    if (result.success) {
      showToast({ message: "Order cancelled", type: "success" });
      fetchOrderTimeline(id);
    }
    else showToast({ message: result.message || "Could not cancel order", type: "error" });
  };

  const handleConfirmDelivery = async (productId) => {
    setActionLoading(true);
    const result = await confirmDelivery(currentOrder?.order?.orderId || id, productId);
    setActionLoading(false);
    if (result.success) {
      showToast({ message: "Delivery confirmed!", type: "success" });
      fetchOrderTimeline(id);
    }
    else showToast({ message: result.message || "Failed to confirm delivery", type: "error" });
  };

  const handleRequestReturn = async () => {
    if (!returnForm.reason) {
      showToast({ message: "Please select a return reason", type: "error" });
      return;
    }
    const productId = typeof returnModal.productId === "object"
      ? returnModal.productId._id
      : returnModal.productId;

    const fd = new FormData();
    fd.append("productId", productId);
    fd.append("reason", returnForm.reason);
    fd.append("description", returnForm.description);
    fd.append("quantity", returnForm.quantity);
    returnForm.images.forEach((f) => fd.append("images", f));

    setActionLoading(true);
    const result = await requestReturn(currentOrder?.order?.orderId || id, fd);
    setActionLoading(false);
    if (result.success) {
      showToast({ message: "Return request submitted!", type: "success" });
      setReturnModal(null);
      setReturnForm({ reason: "", description: "", quantity: 1, images: [] });
      fetchOrderTimeline(id);
    } else {
      showToast({ message: result.message || "Failed to submit return", type: "error" });
    }
  };

  if (loading && !currentOrder) {
    return (
      <div className="min-h-screen bg-ink-50 mt-[72px] flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-ink-200 border-t-brand-500 rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs font-display font-semibold uppercase tracking-widest text-ink-400">Loading order</p>
        </div>
      </div>
    );
  }

  if (!currentOrder) return null;

  const { order, advancedOrder } = currentOrder;
  const returnWindowActive = order.returnWindowEndsAt && new Date(order.returnWindowEndsAt) > new Date();
  const canCancel = !TERMINAL.includes(order.orderStatus) &&
    !order.items?.some((i) => ["SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED"].includes(i.status));

  return (
    <div className="min-h-screen bg-ink-50 mt-[72px]">
      {/* Header */}
      <div className="bg-white border-b border-ink-100">
        <div className="container-app py-8">
          <button onClick={() => navigate("/orders")} className="text-xs text-ink-400 hover:text-ink-700 flex items-center gap-1 mb-4 transition-colors">
            ← Back to orders
          </button>
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <p className="text-xs font-display font-bold uppercase tracking-widest text-brand-600 mb-2">Order Detail</p>
              <h1 className="text-3xl font-display font-bold text-ink-900">
                Order #{order.orderNumber || order.orderId?.toString().slice(-8).toUpperCase()}
              </h1>
              <p className="text-ink-400 text-sm mt-1">
                {order.createdAt && new Date(order.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })}
              </p>
            </div>
            {canCancel && (
              <button
                onClick={() => setCancelModal(true)}
                className="text-sm font-display font-semibold text-red-600 border border-red-200 bg-red-50 px-4 py-2 rounded-xl hover:bg-red-100 transition active:scale-[0.97]"
              >
                Cancel Order
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="container-app py-8">
        <div className="grid lg:grid-cols-3 gap-6">
          {/* Items */}
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-white rounded-2xl border border-ink-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-ink-100">
                <h2 className="font-display font-bold text-ink-900">Order Items</h2>
              </div>
              <div className="divide-y divide-ink-100">
                {order.items?.map((item, i) => {
                  const product = item.productId;
                  const productId = typeof product === "object" ? product._id : product;
                  const title = typeof product === "object" ? product.title : "Product";
                  const vendor = item.vendorId;
                  const shopName = typeof vendor === "object" ? vendor.shopName : null;
                  const primaryImg = item.productImages?.find((img) => img.isPrimary) || item.productImages?.[0];
                  const itemStatus = item.status || "PENDING";
                  const canConfirm = itemStatus === "SHIPPED" || itemStatus === "OUT_FOR_DELIVERY";
                  const canReturn = order.orderStatus === "DELIVERED" && itemStatus === "DELIVERED" && returnWindowActive;

                  return (
                    <div key={i} className="p-6">
                      <div className="flex gap-4 items-center">
                        <div className="w-16 h-16 rounded-xl bg-ink-100 flex items-center justify-center text-2xl flex-shrink-0 overflow-hidden">
                          {primaryImg?.imageUrl
                            ? <img src={primaryImg.imageUrl} alt={title} className="w-full h-full object-cover" />
                            : "📦"}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-display font-semibold text-ink-900 truncate">{title}</p>
                          {shopName && <p className="text-xs text-ink-400 mt-0.5">by {shopName}</p>}
                          <p className="text-xs text-ink-400 mt-1">Qty: {item.quantity}</p>
                          <span className={`mt-1 inline-block text-[10px] font-bold px-2 py-0.5 rounded-lg ${ITEM_STATUS_COLORS[itemStatus] || "text-ink-500 bg-ink-50"}`}>
                            {itemStatus.replace(/_/g, " ")}
                          </span>
                        </div>
                        <div className="text-right flex-shrink-0">
                          <p className="font-display font-bold text-ink-900">
                            Rs.{(item.priceAtPurchase * item.quantity).toLocaleString()}
                          </p>
                          <p className="text-xs text-ink-400 mt-0.5">Rs.{item.priceAtPurchase} each</p>
                        </div>
                      </div>
                      {(canConfirm || canReturn) && (
                        <div className="flex gap-2 mt-3 pt-3 border-t border-ink-100">
                          {canConfirm && (
                            <button
                              onClick={() => handleConfirmDelivery(productId)}
                              disabled={actionLoading}
                              className="text-xs font-display font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-1.5 rounded-lg hover:bg-emerald-100 transition disabled:opacity-50 active:scale-[0.97]"
                            >
                              Confirm Delivery
                            </button>
                          )}
                          {canReturn && (
                            <button
                              onClick={() => { setReturnModal(item); setReturnForm({ reason: "", description: "", quantity: item.quantity, images: [] }); }}
                              className="text-xs font-display font-semibold bg-orange-50 text-orange-700 border border-orange-200 px-3 py-1.5 rounded-lg hover:bg-orange-100 transition active:scale-[0.97]"
                            >
                              Request Return
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Advanced Order Info */}
            {advancedOrder && (
              <div className="bg-white rounded-2xl border border-ink-200 p-6">
                <h2 className="font-display font-bold text-ink-900 mb-4">Schedule</h2>
                <div className="space-y-2 text-sm">
                  {advancedOrder.scheduledDate && (
                    <div className="flex justify-between">
                      <span className="text-ink-500">Scheduled for</span>
                      <span className="font-medium text-ink-900">{new Date(advancedOrder.scheduledDate).toLocaleString()}</span>
                    </div>
                  )}
                  {advancedOrder.isRecurring && (
                    <div className="flex justify-between">
                      <span className="text-ink-500">Recurring every</span>
                      <span className="font-medium text-ink-900">{advancedOrder.recurringIntervalDays} days</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ── Amazon-style Delivery Tracking ── */}
            {(() => {
              // Use timeline from fetchOrderTimeline API — this is the live, server-side
              // source of truth that includes all vendor/delivery status updates.
              const tracking = timeline || [];
              const TRACK_STEPS = [
                { status: "ORDER_PLACED",      label: "Order Placed",       icon: "🛒", desc: "We received your order" },
                { status: "PAYMENT_CONFIRMED", label: "Payment Confirmed",  icon: "💳", desc: "Payment verified" },
                { status: "PROCESSING",        label: "Processing",         icon: "⚙️", desc: "Vendor preparing your order" },
                { status: "PACKED",            label: "Packed",             icon: "📦", desc: "Order packed & ready" },
                { status: "PICKED_UP",         label: "Picked Up",          icon: "🚛", desc: "Picked up by delivery partner" },
                { status: "IN_TRANSIT",        label: "In Transit",         icon: "🚚", desc: "On the way to your location" },
                { status: "OUT_FOR_DELIVERY",  label: "Out for Delivery",   icon: "📍", desc: "Arriving today!" },
                { status: "DELIVERED",         label: "Delivered",          icon: "✅", desc: "Order delivered" },
              ];

              const completedStatuses = new Set(tracking.map((t) => t.status));
              // Find current step index
              let currentIdx = -1;
              for (let i = TRACK_STEPS.length - 1; i >= 0; i--) {
                if (completedStatuses.has(TRACK_STEPS[i].status)) { currentIdx = i; break; }
              }

              return (
                <div className="bg-white rounded-2xl border border-ink-200 p-6">
                  <div className="flex items-center justify-between mb-6">
                    <h2 className="font-display font-bold text-ink-900">Delivery Tracking</h2>
                    {order.estimatedDeliveryDate && (
                      <div className="text-right">
                        <p className="text-xs text-ink-400">Estimated Delivery</p>
                        <p className="text-sm font-bold text-brand-600">
                          {new Date(order.estimatedDeliveryDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Delivery address */}
                  {order.deliveryAddress?.city && (
                    <div className="mb-6 p-3 bg-sand-50 rounded-xl border border-ink-100 flex items-start gap-2.5">
                      <span className="text-base mt-0.5">📍</span>
                      <div>
                        <p className="text-xs font-semibold text-ink-700">{order.deliveryAddress.name}</p>
                        <p className="text-xs text-ink-500">
                          {[order.deliveryAddress.street, order.deliveryAddress.area, order.deliveryAddress.city, order.deliveryAddress.state, order.deliveryAddress.pincode].filter(Boolean).join(", ")}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Delivery boy live location — only show while order is still in transit */}
                  {deliveryLocation &&
                    ["OUT_FOR_DELIVERY", "PICKED_UP", "ACCEPTED"].includes(deliveryLocation.status) &&
                    !["DELIVERED", "CANCELLED", "REFUNDED", "RETURNED", "RETURN_PICKED_UP"].includes(order.orderStatus) && (
                    <div className="mb-6 rounded-xl border-2 border-brand-200 bg-brand-50 overflow-hidden">
                      <div className="px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span className="text-lg">🚴</span>
                          <div>
                            <p className="text-sm font-bold text-brand-800">Delivery Partner is On the Way</p>
                            <p className="text-xs text-brand-600 mt-0.5">
                              {deliveryLocation.deliveryPersonName}
                              {deliveryLocation.updatedAt && (
                                <> · Last updated {new Date(deliveryLocation.updatedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</>
                              )}
                            </p>
                          </div>
                        </div>
                        <a
                          href={`https://www.google.com/maps?q=${deliveryLocation.lat},${deliveryLocation.lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-lg bg-brand-600 text-white hover:bg-brand-700 transition-all flex-shrink-0"
                        >
                          📍 View on Map
                        </a>
                      </div>
                      <div className="px-4 py-2 border-t border-brand-100 bg-white">
                        <p className="text-xs text-ink-500">
                          Coordinates: <span className="font-mono text-ink-700">{deliveryLocation.lat.toFixed(5)}, {deliveryLocation.lng.toFixed(5)}</span>
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Step tracker */}
                  <div className="space-y-0">
                    {TRACK_STEPS.map((step, i) => {
                      const isDone = i <= currentIdx;
                      const isCurrent = i === currentIdx;
                      const matchedEvent = tracking.find((t) => t.status === step.status);
                      const isLast = i === TRACK_STEPS.length - 1;

                      return (
                        <div key={step.status} className="flex gap-4">
                          {/* Line + dot */}
                          <div className="flex flex-col items-center">
                            <div className={`w-9 h-9 rounded-full flex items-center justify-center text-base flex-shrink-0 transition-all duration-300 ${
                              isDone
                                ? isCurrent
                                  ? "bg-brand-500 shadow-lg shadow-brand-200 scale-110"
                                  : "bg-green-500"
                                : "bg-ink-100 grayscale opacity-40"
                            }`}>
                              {step.icon}
                            </div>
                            {!isLast && (
                              <div className={`w-0.5 flex-1 min-h-[24px] my-1 rounded-full transition-all duration-300 ${isDone && i < currentIdx ? "bg-green-400" : "bg-ink-200"}`} />
                            )}
                          </div>

                          {/* Content */}
                          <div className={`pb-4 flex-1 ${isLast ? "" : "min-h-[52px]"}`}>
                            <div className="flex items-center gap-2">
                              <p className={`text-sm font-semibold transition-colors ${isDone ? isCurrent ? "text-brand-700" : "text-green-700" : "text-ink-400"}`}>
                                {step.label}
                              </p>
                              {isCurrent && (
                                <span className="text-[10px] font-bold bg-brand-100 text-brand-700 px-2 py-0.5 rounded-full animate-pulse">CURRENT</span>
                              )}
                            </div>
                            <p className={`text-xs mt-0.5 ${isDone ? "text-ink-500" : "text-ink-300"}`}>
                              {matchedEvent?.message || step.desc}
                            </p>
                            {matchedEvent?.timestamp && (
                              <p className="text-[10px] text-ink-400 mt-0.5">
                                {new Date(matchedEvent.timestamp).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Cancelled state */}
                  {order.orderStatus === "CANCELLED" && (
                    <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-xl flex items-center gap-3">
                      <span className="text-xl">❌</span>
                      <div>
                        <p className="text-sm font-bold text-red-700">Order Cancelled</p>
                        {order.cancelledAt && (
                          <p className="text-xs text-red-500 mt-0.5">{new Date(order.cancelledAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* ── Return Lifecycle Timeline ── */}
            {order.items?.some(item => ["RETURN_REQUESTED","RETURNED","REFUNDED"].includes(item.status)) && (() => {
              const RETURN_STEPS = [
                { status: "RETURN_REQUESTED", label: "Return Requested",   icon: "↩️",  desc: "Your return request has been submitted" },
                { status: "RETURN_APPROVED",  label: "Return Approved",    icon: "✅",  desc: "Vendor has approved your return request" },
                { status: "RETURN_PICKED_UP", label: "Picked Up",          icon: "🚛",  desc: "Item picked up from your address" },
                { status: "RETURN_RECEIVED",  label: "Received by Vendor", icon: "🏪",  desc: "Vendor has received the returned item" },
                { status: "REFUND_COMPLETED", label: "Refund Processed",   icon: "💰",  desc: "Refund has been credited to your wallet" },
              ];

              // Use timeline (from getOrderTimeline) which has all return statuses
              const timelineStatuses = new Set((timeline || []).map(t => t.status));
              const timelineMap = {};
              (timeline || []).forEach(t => { timelineMap[t.status] = t; });

              // Find the furthest completed return step
              let currentReturnIdx = -1;
              RETURN_STEPS.forEach((step, i) => {
                if (timelineStatuses.has(step.status)) currentReturnIdx = i;
              });
              // Fallback: if no timeline data yet, at least show RETURN_REQUESTED if item has it
              if (currentReturnIdx === -1 && order.items?.some(i => i.status === "RETURN_REQUESTED")) {
                currentReturnIdx = 0;
              }

              const returnItems = order.items?.filter(item =>
                ["RETURN_REQUESTED","RETURNED","REFUNDED"].includes(item.status)
              );

              const latestStep = RETURN_STEPS[currentReturnIdx];

              return (
                <div className="bg-white rounded-2xl border border-orange-200 p-6 mt-4">
                  <div className="flex items-center gap-2 mb-5">
                    <span className="text-xl">↩️</span>
                    <h2 className="font-display font-bold text-ink-900">Return Progress</h2>
                    <span className="text-[10px] font-bold bg-orange-100 text-orange-700 px-2 py-0.5 rounded-full ml-auto">
                      {latestStep?.label || "Return Requested"}
                    </span>
                  </div>

                  {/* Returning items */}
                  {returnItems?.map((item, i) => {
                    const product = item.productId;
                    const title = typeof product === "object" ? product.title : "Product";
                    return (
                      <div key={i} className="mb-4 p-3 bg-orange-50 rounded-xl border border-orange-100 flex items-center gap-3">
                        <span className="text-lg">📦</span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-ink-900 truncate">{title}</p>
                          <p className="text-xs text-ink-500">Qty: {item.quantity}</p>
                        </div>
                        <span className="text-[10px] font-bold bg-orange-100 text-orange-700 px-2 py-0.5 rounded-lg">
                          {item.status?.replace(/_/g, " ")}
                        </span>
                      </div>
                    );
                  })}

                  {/* Step tracker */}
                  <div className="space-y-0 mt-4">
                    {RETURN_STEPS.map((step, i) => {
                      const isDone = i <= currentReturnIdx;
                      const isCurrent = i === currentReturnIdx;
                      const isLast = i === RETURN_STEPS.length - 1;
                      const event = timelineMap[step.status];

                      return (
                        <div key={step.status} className="flex gap-4">
                          <div className="flex flex-col items-center">
                            <div className={`w-9 h-9 rounded-full flex items-center justify-center text-base flex-shrink-0 transition-all duration-300 ${
                              isDone
                                ? isCurrent
                                  ? "bg-orange-500 shadow-lg shadow-orange-200 scale-110"
                                  : "bg-orange-400"
                                : "bg-ink-100 grayscale opacity-40"
                            }`}>
                              {step.icon}
                            </div>
                            {!isLast && (
                              <div className={`w-0.5 flex-1 min-h-[24px] my-1 rounded-full ${isDone && i < currentReturnIdx ? "bg-orange-400" : "bg-ink-200"}`} />
                            )}
                          </div>
                          <div className={`pb-4 flex-1 ${isLast ? "" : "min-h-[52px]"}`}>
                            <div className="flex items-center gap-2">
                              <p className={`text-sm font-semibold ${isDone ? isCurrent ? "text-orange-700" : "text-orange-600" : "text-ink-400"}`}>
                                {step.label}
                              </p>
                              {isCurrent && (
                                <span className="text-[10px] font-bold bg-orange-100 text-orange-700 px-2 py-0.5 rounded-full animate-pulse">CURRENT</span>
                              )}
                            </div>
                            <p className={`text-xs mt-0.5 ${isDone ? "text-ink-500" : "text-ink-300"}`}>
                              {event?.message || step.desc}
                            </p>
                            {event?.timestamp && (
                              <p className="text-[10px] text-ink-400 mt-0.5">
                                {new Date(event.timestamp).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Summary */}
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-ink-200 p-6">
              <h2 className="font-display font-bold text-ink-900 mb-4">Summary</h2>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-ink-500">Order status</span>
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-lg border ${STATUS_COLORS[order.orderStatus] || "text-ink-600 bg-ink-100 border-ink-200"}`}>
                    {order.orderStatus?.replace(/_/g, " ")}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-500">Payment</span>
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-lg border ${PAYMENT_COLORS[order.paymentStatus] || "text-ink-600 bg-ink-100 border-ink-200"}`}>
                    {order.paymentStatus}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-500">Method</span>
                  <span className="font-medium text-ink-900">{order.paymentMethod}</span>
                </div>
                {order.returnWindowEndsAt && (
                  <div className="flex justify-between">
                    <span className="text-ink-500">Return window</span>
                    <span className={`font-medium text-sm ${returnWindowActive ? "text-emerald-700" : "text-red-500"}`}>
                      {returnWindowActive
                        ? `Until ${new Date(order.returnWindowEndsAt).toLocaleDateString()}`
                        : "Expired"}
                    </span>
                  </div>
                )}
              </div>
              <div className="border-t border-ink-100 my-4" />
              <div className="flex justify-between font-display font-bold text-ink-900 text-lg">
                <span>Total</span>
                <span>Rs.{order.totalAmount?.toLocaleString()}</span>
              </div>

              {order.orderStatus === "PENDING_PAYMENT" && order.paymentStatus === "PENDING" && (
                <button
                  onClick={handlePay}
                  className="w-full mt-5 bg-ink-900 text-white font-display font-semibold py-3 rounded-xl hover:bg-ink-800 transition-all active:scale-[0.98]"
                >
                  Pay Now →
                </button>
              )}
            </div>

            {/* 🔐 Delivery OTP Card */}
            {order.deliveryOtp?.code && !["CANCELLED", "REFUNDED", "RETURNED", "PENDING_PAYMENT"].includes(order.orderStatus) && !order.deliveryOtp.verified && (
              <div className="bg-white rounded-2xl border-2 border-amber-300 p-6 shadow-sm">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xl">🔐</span>
                  <h2 className="font-display font-bold text-ink-900">Delivery OTP</h2>
                </div>
                <p className="text-xs text-ink-500 mb-4">
                  Share this code with the delivery person when they arrive at your door.
                </p>
                {/* Big digit boxes */}
                <div className="flex gap-2 justify-center mb-3">
                  {order.deliveryOtp.code.split("").map((digit, i) => (
                    <div
                      key={i}
                      className="w-14 h-16 bg-amber-50 border-2 border-amber-300 rounded-xl flex items-center justify-center text-3xl font-display font-bold text-amber-700 select-all"
                    >
                      {digit}
                    </div>
                  ))}
                </div>
                <p className="text-[10px] text-ink-400 text-center flex items-center justify-center gap-1">
                  <span>🔒</span> Do not share with anyone other than your delivery person
                </p>
              </div>
            )}

            {/* OTP Verified Badge */}
            {order.deliveryOtp?.verified && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-center gap-3">
                <div className="w-10 h-10 bg-emerald-100 rounded-xl flex items-center justify-center flex-shrink-0">
                  <span className="text-xl">✅</span>
                </div>
                <div>
                  <p className="text-sm font-bold text-emerald-700">OTP Verified</p>
                  <p className="text-xs text-emerald-600 mt-0.5">
                    Delivery confirmed
                    {order.deliveryOtp.verifiedAt && (
                      <> · {new Date(order.deliveryOtp.verifiedAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</>
                    )}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Cancel Confirm Modal */}
      {cancelModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 px-4">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-2xl border border-ink-100">
            <h3 className="font-display font-bold text-ink-900 text-lg mb-2">Cancel Order?</h3>
            <p className="text-ink-500 text-sm mb-6">This action cannot be undone. Stock will be restored.</p>
            <div className="flex gap-3">
              <button onClick={() => setCancelModal(false)}
                className="flex-1 border border-ink-200 py-2.5 rounded-xl font-display font-semibold text-sm text-ink-700 hover:bg-ink-50 transition active:scale-[0.97]">
                Keep Order
              </button>
              <button onClick={handleCancel} disabled={actionLoading}
                className="flex-1 bg-red-600 text-white py-2.5 rounded-xl font-display font-semibold text-sm hover:bg-red-700 transition disabled:opacity-50 active:scale-[0.97]">
                {actionLoading ? "Cancelling..." : "Yes, Cancel"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Return Modal */}
      {returnModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 px-4 py-6 overflow-y-auto">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl border border-ink-100 my-auto">
            <h3 className="font-display font-bold text-ink-900 text-lg mb-1">Request Return</h3>
            <p className="text-ink-500 text-sm mb-5">
              {typeof returnModal.productId === "object" ? returnModal.productId.title : "Item"}
            </p>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-display font-bold uppercase tracking-widest text-ink-500 mb-1.5">Reason *</label>
                <select value={returnForm.reason} onChange={(e) => setReturnForm({ ...returnForm, reason: e.target.value })}
                  className="w-full px-4 py-3 border-2 border-ink-200 rounded-xl text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 bg-white">
                  <option value="">Select a reason</option>
                  {RETURN_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-display font-bold uppercase tracking-widest text-ink-500 mb-1.5">Quantity</label>
                <input
                  type="number" min="1" max={returnModal.quantity} value={returnForm.quantity}
                  onChange={(e) => setReturnForm({ ...returnForm, quantity: Number(e.target.value) })}
                  className="w-full px-4 py-3 border-2 border-ink-200 rounded-xl text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10"
                />
              </div>
              <div>
                <label className="block text-xs font-display font-bold uppercase tracking-widest text-ink-500 mb-1.5">Description (optional)</label>
                <textarea
                  rows="3" value={returnForm.description}
                  onChange={(e) => setReturnForm({ ...returnForm, description: e.target.value })}
                  placeholder="Describe the issue in detail..."
                  className="w-full px-4 py-3 border-2 border-ink-200 rounded-xl text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 resize-none"
                />
              </div>
              <div>
                <label className="block text-xs font-display font-bold uppercase tracking-widest text-ink-500 mb-1.5">Photos (optional)</label>
                <input
                  type="file" accept="image/*" multiple
                  onChange={(e) => setReturnForm({ ...returnForm, images: Array.from(e.target.files) })}
                  className="w-full text-sm text-ink-600 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-ink-100 file:text-ink-700 hover:file:bg-ink-200 cursor-pointer"
                />
              </div>
            </div>
            <div className="flex gap-3 mt-6">
              <button onClick={() => setReturnModal(null)}
                className="flex-1 border border-ink-200 py-2.5 rounded-xl font-display font-semibold text-sm text-ink-700 hover:bg-ink-50 transition active:scale-[0.97]">
                Cancel
              </button>
              <button onClick={handleRequestReturn} disabled={actionLoading}
                className="flex-1 bg-orange-600 text-white py-2.5 rounded-xl font-display font-semibold text-sm hover:bg-orange-700 transition disabled:opacity-50 active:scale-[0.97]">
                {actionLoading ? "Submitting..." : "Submit Return"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};