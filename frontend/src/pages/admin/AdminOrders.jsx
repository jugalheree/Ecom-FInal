import { useEffect, useState, useCallback } from "react";
import { adminAPI } from "../../services/apis/index";
import { useToastStore } from "../../store/toastStore";
import api from "../../services/api";

const STATUS_STYLE = {
  PENDING_PAYMENT:  "bg-amber-50 text-amber-700 border-amber-200",
  CONFIRMED:        "bg-blue-50 text-blue-700 border-blue-200",
  PROCESSING:       "bg-indigo-50 text-indigo-700 border-indigo-200",
  PACKED:           "bg-violet-50 text-violet-700 border-violet-200",
  SHIPPED:          "bg-purple-50 text-purple-700 border-purple-200",
  OUT_FOR_DELIVERY: "bg-orange-50 text-orange-700 border-orange-200",
  DELIVERED:        "bg-green-50 text-green-700 border-green-200",
  COMPLETED:        "bg-green-50 text-green-700 border-green-200",
  CANCELLED:        "bg-red-50 text-red-700 border-red-200",
  RETURN_REQUESTED: "bg-rose-50 text-rose-700 border-rose-200",
  RETURNED:         "bg-orange-50 text-orange-700 border-orange-200",
  REFUNDED:         "bg-teal-50 text-teal-700 border-teal-200",
};

// ── Order Detail Modal (Full Details) ─────────────────────────────────────
function OrderDetailModal({ orderId, onClose }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const showToast = useToastStore((s) => s.showToast);

  useEffect(() => {
    adminAPI.getOrderDetail(orderId)
      .then((r) => setDetail(r.data?.data))
      .catch(() => showToast({ message: "Failed to load order details", type: "error" }))
      .finally(() => setLoading(false));
  }, [orderId]);

  if (loading) return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-2xl p-8 w-full max-w-3xl mx-4">
        <div className="space-y-3">{[1,2,3,4,5].map(i => <div key={i} className="skeleton h-8 rounded-xl" />)}</div>
      </div>
    </div>
  );
  if (!detail) return null;

  const order = detail.order;
  const da = detail.deliveryAssignment;
  const txn = detail.walletTransaction;
  const buyer = order.buyerId || {};
  const addr = order.deliveryAddress || {};

  const InfoGrid = ({ items }) => (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
      {items.map(({ label, value }) => (
        <div key={label} className="bg-sand-50 rounded-xl p-3">
          <p className="text-xs text-ink-400 font-medium mb-0.5">{label}</p>
          <p className="text-sm font-semibold text-ink-900 break-all">{value || "—"}</p>
        </div>
      ))}
    </div>
  );

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto shadow-2xl" onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-ink-100 sticky top-0 bg-white z-10">
          <div>
            <h2 className="text-xl font-display font-bold text-ink-900">Order #{order.orderNumber || order._id?.slice(-10)}</h2>
            <p className="text-sm text-ink-500 mt-0.5">{order.createdAt ? new Date(order.createdAt).toLocaleString("en-IN") : ""}</p>
          </div>
          <div className="flex items-center gap-3">
            <span className={`text-xs font-semibold px-3 py-1 rounded-full border ${STATUS_STYLE[order.orderStatus] || "bg-ink-50 text-ink-600 border-ink-200"}`}>
              {(order.orderStatus || "").replace(/_/g, " ")}
            </span>
            <button onClick={onClose} className="p-2 rounded-xl hover:bg-ink-50 text-ink-400 hover:text-ink-700 transition-colors">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>
        </div>

        <div className="p-6 space-y-7">

          {/* ── Order Summary ── */}
          <div>
            <h3 className="text-sm font-bold text-ink-700 uppercase tracking-wider mb-3">Order Summary</h3>
            <InfoGrid items={[
              { label: "Order Number",    value: order.orderNumber },
              { label: "Payment Method",  value: order.paymentMethod?.replace(/_/g, " ") },
              { label: "Payment Status",  value: order.paymentStatus },
              { label: "Total Amount",    value: `₹${order.totalAmount?.toLocaleString()}` },
              { label: "Discount",        value: order.discountAmount ? `₹${order.discountAmount.toLocaleString()}` : "None" },
              { label: "Coupon",          value: order.couponCode || "None" },
              { label: "Order Status",    value: (order.orderStatus || "").replace(/_/g, " ") },
              { label: "Placed On",       value: order.createdAt ? new Date(order.createdAt).toLocaleDateString("en-IN") : "" },
              { label: "Est. Delivery",   value: order.estimatedDeliveryDate ? new Date(order.estimatedDeliveryDate).toLocaleDateString("en-IN") : "—" },
            ]} />
          </div>

          {/* ── Payment Transaction ── */}
          {txn ? (
            <div>
              <h3 className="text-sm font-bold text-ink-700 uppercase tracking-wider mb-3">💳 Payment Transaction</h3>
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-emerald-700 uppercase tracking-wider">Transaction ID</span>
                  <span className="ml-auto text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200">
                    {txn.status}
                  </span>
                </div>
                <p className="font-mono text-sm font-bold text-ink-900 break-all bg-white rounded-xl px-3 py-2 border border-emerald-200 select-all">
                  {String(txn.transactionId)}
                </p>
                <InfoGrid items={[
                  { label: "Type",        value: txn.type },
                  { label: "Amount",      value: `₹${txn.amount?.toLocaleString()}` },
                  { label: "Description", value: txn.description },
                  { label: "Processed At", value: txn.createdAt ? new Date(txn.createdAt).toLocaleString("en-IN") : "—" },
                ]} />
              </div>
            </div>
          ) : (
            <div>
              <h3 className="text-sm font-bold text-ink-700 uppercase tracking-wider mb-3">💳 Payment Transaction</h3>
              <div className="bg-sand-50 border border-ink-100 rounded-2xl p-4 text-sm text-ink-400 text-center">
                No wallet transaction found — order may be COD or payment pending.
              </div>
            </div>
          )}

          {/* ── Buyer Details ── */}
          <div>
            <h3 className="text-sm font-bold text-ink-700 uppercase tracking-wider mb-3">👤 Buyer Details</h3>
            <div className="rounded-2xl border border-ink-200 overflow-hidden">
              <div className="bg-blue-50 px-5 py-3 border-b border-ink-100 flex items-center gap-2">
                <span className="text-base">🛒</span>
                <span className="font-bold text-ink-900">{buyer.name || "—"}</span>
                <span className="text-xs text-ink-500 ml-1">({buyer.role || "BUYER"})</span>
              </div>
              <div className="p-4">
                <InfoGrid items={[
                  { label: "Name",   value: buyer.name },
                  { label: "Email",  value: buyer.email },
                  { label: "Phone",  value: buyer.phone },
                  { label: "Status", value: buyer.isBlocked ? "🚫 Blocked" : "✅ Active" },
                ]} />
              </div>
            </div>
          </div>

          {/* ── Delivery Address ── */}
          {Object.keys(addr).length > 0 && (
            <div>
              <h3 className="text-sm font-bold text-ink-700 uppercase tracking-wider mb-3">📍 Delivery Address</h3>
              <div className="bg-sand-50 rounded-2xl p-4 space-y-1">
                {addr.name && <p className="text-sm font-bold text-ink-900">{addr.name}</p>}
                {addr.phone && <p className="text-sm text-ink-600">📞 {addr.phone}</p>}
                <p className="text-sm text-ink-700">
                  {[addr.buildingNameOrNumber, addr.street, addr.area, addr.city, addr.state, addr.pincode]
                    .filter(Boolean).join(", ")}
                </p>
                {addr.lat && addr.lng && (
                  <p className="text-xs text-green-600 mt-1">📌 GPS: {addr.lat?.toFixed(5)}, {addr.lng?.toFixed(5)}</p>
                )}
              </div>
            </div>
          )}

          {/* ── Order Items with Vendor + Images ── */}
          {order.items?.length > 0 && (
            <div>
              <h3 className="text-sm font-bold text-ink-700 uppercase tracking-wider mb-3">📦 Order Items ({order.items.length})</h3>
              <div className="space-y-4">
                {order.items.map((item, i) => {
                  const product = item.productId || {};
                  const vendor = item.vendorId || {};
                  const vendorUser = vendor.userId || {};
                  const imgs = item.productImages || [];
                  const primaryImg = imgs.find(x => x.isPrimary) || imgs[0];
                  return (
                    <div key={i} className="rounded-2xl border border-ink-200 overflow-hidden">
                      {/* Product row */}
                      <div className="flex items-center gap-4 p-4 bg-sand-50 border-b border-ink-100">
                        <div className="w-16 h-16 rounded-xl overflow-hidden bg-ink-100 flex items-center justify-center flex-shrink-0 border border-ink-200">
                          {primaryImg ? (
                            <img src={primaryImg.imageUrl} alt="" className="w-full h-full object-cover"
                              onError={e => { e.target.style.display="none"; }} />
                          ) : (
                            <span className="text-2xl">📦</span>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-bold text-ink-900 truncate">{product.title || "Product"}</p>
                          <p className="text-xs text-ink-500">{product.categoryId?.name || ""}</p>
                          <div className="flex items-center gap-4 mt-1">
                            <span className="text-sm font-semibold text-ink-800">₹{(item.priceAtPurchase || item.price)?.toLocaleString()} × {item.quantity}</span>
                            <span className="text-sm font-bold text-brand-700">= ₹{((item.priceAtPurchase || item.price) * item.quantity)?.toLocaleString()}</span>
                          </div>
                        </div>
                        <div>
                          <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${STATUS_STYLE[item.status] || "bg-ink-50 text-ink-600 border-ink-200"}`}>
                            {(item.status || "").replace(/_/g, " ")}
                          </span>
                        </div>
                      </div>
                      {/* Extra product images */}
                      {imgs.length > 1 && (
                        <div className="flex gap-2 p-3 border-b border-ink-100 overflow-x-auto">
                          {imgs.map((img, j) => (
                            <img key={j} src={img.imageUrl} alt="" className="w-12 h-12 rounded-lg object-cover border border-ink-200 flex-shrink-0" />
                          ))}
                        </div>
                      )}
                      {/* Vendor info */}
                      <div className="p-4">
                        <p className="text-xs font-bold text-ink-500 uppercase tracking-wider mb-2">🏪 Vendor</p>
                        <InfoGrid items={[
                          { label: "Shop Name",     value: vendor.shopName },
                          { label: "Business Type", value: vendor.businessType },
                          { label: "Owner Name",    value: vendorUser.name || "—" },
                          { label: "Email",         value: vendorUser.email || "—" },
                          { label: "Phone",         value: vendorUser.phone || "—" },
                          { label: "GST",           value: vendor.gstNumber || "Not registered" },
                        ]} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── Delivery Boy Details ── */}
          <div>
            <h3 className="text-sm font-bold text-ink-700 uppercase tracking-wider mb-3">🚴 Delivery Person</h3>
            {da ? (
              <div className="rounded-2xl border border-ink-200 overflow-hidden">
                <div className="bg-orange-50 px-5 py-3 border-b border-ink-100 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-base">🚴</span>
                    <span className="font-bold text-ink-900">{da.deliveryPersonId?.name || "—"}</span>
                  </div>
                  <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                    da.status === "DELIVERED" ? "bg-green-50 text-green-700 border-green-200" :
                    da.status === "FAILED" ? "bg-red-50 text-red-700 border-red-200" :
                    "bg-orange-50 text-orange-700 border-orange-200"
                  }`}>{(da.status || "").replace(/_/g, " ")}</span>
                </div>
                <div className="p-4">
                  <InfoGrid items={[
                    { label: "Name",          value: da.deliveryPersonId?.name },
                    { label: "Email",         value: da.deliveryPersonId?.email },
                    { label: "Phone",         value: da.deliveryPersonId?.phone },
                    { label: "Assigned By",   value: da.assignedBy?.name || "—" },
                    { label: "Attempts",      value: da.attemptCount ?? "0" },
                    { label: "Picked Up At",  value: da.pickedUpAt ? new Date(da.pickedUpAt).toLocaleString("en-IN") : "—" },
                    { label: "Delivered At",  value: da.deliveredAt ? new Date(da.deliveredAt).toLocaleString("en-IN") : "—" },
                    { label: "Fail Reason",   value: da.failReason || "—" },
                  ]} />
                  {da.deliveryLocation?.lat && (
                    <p className="text-xs text-green-600 mt-3">📌 Last Location: {da.deliveryLocation.lat?.toFixed(5)}, {da.deliveryLocation.lng?.toFixed(5)}</p>
                  )}
                </div>
              </div>
            ) : (
              <div className="bg-sand-50 rounded-2xl p-5 text-center text-sm text-ink-500 border border-ink-100">
                No delivery person has been assigned to this order yet.
              </div>
            )}
          </div>

          {/* ── Delivery OTP ── */}
          {order.deliveryOtp?.code && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-center gap-3">
              <span className="text-2xl">🔐</span>
              <div>
                <p className="text-xs font-bold text-amber-700 uppercase tracking-wider">Delivery OTP</p>
                <p className="text-2xl font-mono font-bold text-amber-900 tracking-widest">{order.deliveryOtp.code}</p>
                <p className="text-xs text-amber-600 mt-0.5">
                  {order.deliveryOtp.verified
                    ? `✅ Verified at ${order.deliveryOtp.verifiedAt ? new Date(order.deliveryOtp.verifiedAt).toLocaleString("en-IN") : ""}`
                    : "⏳ Not yet verified"}
                </p>
              </div>
            </div>
          )}

          {/* ── Tracking Timeline ── */}
          {order.deliveryTracking?.length > 0 && (
            <div>
              <h3 className="text-sm font-bold text-ink-700 uppercase tracking-wider mb-3">📋 Tracking History</h3>
              <div className="space-y-2">
                {[...order.deliveryTracking].reverse().map((t, i) => (
                  <div key={i} className="flex items-start gap-3 bg-sand-50 rounded-xl px-4 py-3">
                    <div className="w-2 h-2 rounded-full bg-brand-500 mt-1.5 flex-shrink-0" />
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-ink-800">{(t.status || "").replace(/_/g, " ")}</p>
                      {t.message && <p className="text-xs text-ink-500 mt-0.5">{t.message}</p>}
                      {t.location && <p className="text-xs text-ink-400">📍 {t.location}</p>}
                    </div>
                    <p className="text-xs text-ink-400 flex-shrink-0">{t.timestamp ? new Date(t.timestamp).toLocaleString("en-IN") : ""}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}

// ── Main Component ──────────────────────────────────────────────────────────
export default function AdminOrders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const showToast = useToastStore((s) => s.showToast);

  const load = useCallback(() => {
    setLoading(true);
    const params = { page, limit: 20 };
    if (status) params.status = status;
    if (search) params.search = search;
    adminAPI.getAllOrders(params)
      .then((r) => {
        setOrders(r.data?.data?.orders || []);
        setTotalPages(r.data?.data?.pagination?.totalPages || 1);
        setTotal(r.data?.data?.pagination?.total || 0);
      })
      .catch(() => showToast({ message: "Failed to load orders", type: "error" }))
      .finally(() => setLoading(false));
  }, [page, status, search]);

  useEffect(() => { load(); }, [load]);

  const handleSearch = () => { setPage(1); load(); };

  const STATUSES = ["","PENDING_PAYMENT","CONFIRMED","PROCESSING","PACKED","SHIPPED","OUT_FOR_DELIVERY","DELIVERED","CANCELLED","RETURN_REQUESTED","RETURNED","REFUNDED"];

  return (
    <div className="min-h-screen bg-sand-50 p-6">
      <div className="mb-6">
        <p className="section-label">Admin</p>
        <h1 className="text-2xl font-display font-bold text-ink-900 mt-1">All Orders</h1>
        <p className="text-ink-400 text-sm mt-0.5">{total.toLocaleString()} orders found · click any row to view details</p>
      </div>

      {/* Filters */}
      <div className="flex gap-3 mb-5 flex-wrap">
        <input value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => e.key === "Enter" && handleSearch()}
          placeholder="Search order number..."
          className="flex-1 min-w-[200px] px-4 py-2 rounded-xl border-2 border-ink-200 bg-white text-sm focus:outline-none focus:border-brand-400" />
        <select value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}
          className="px-4 py-2 rounded-xl border-2 border-ink-200 bg-white text-sm focus:outline-none focus:border-brand-400">
          {STATUSES.map(s => <option key={s} value={s}>{s === "" ? "All Statuses" : s.replace(/_/g," ")}</option>)}
        </select>
        <button onClick={handleSearch} className="btn-primary px-4 py-2 text-sm">Search</button>
      </div>

      {loading ? (
        <div className="space-y-3">{[1,2,3,4].map(i => <div key={i} className="card p-5"><div className="skeleton h-12 rounded-xl" /></div>)}</div>
      ) : orders.length === 0 ? (
        <div className="card p-16 text-center">
          <div className="text-5xl mb-4">📦</div>
          <p className="font-display font-bold text-ink-900 text-lg">No orders found</p>
        </div>
      ) : (
        <>
          <div className="card overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-sand-50 border-b border-ink-100">
                <tr>
                  <th className="text-left px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400">Order</th>
                  <th className="text-left px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400 hidden sm:table-cell">Buyer</th>
                  <th className="text-left px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400">Status</th>
                  <th className="text-left px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400">Amount</th>
                  <th className="text-left px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400 hidden md:table-cell">Date</th>
                  <th className="text-left px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400 hidden md:table-cell">Items</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {orders.map((o) => (
                  <tr key={o._id}
                    onClick={() => setSelectedOrderId(o._id)}
                    className="hover:bg-brand-50 transition-colors cursor-pointer group">
                    <td className="px-5 py-4">
                      <p className="font-mono text-xs font-bold text-ink-700 group-hover:text-brand-700 transition-colors">{o.orderNumber || o._id?.slice(-10)}</p>
                      <p className="text-xs text-ink-400 mt-0.5">{o.paymentMethod}</p>
                    </td>
                    <td className="px-4 py-4 hidden sm:table-cell">
                      <p className="text-sm font-medium text-ink-800">{o.buyerId?.name || "—"}</p>
                      <p className="text-xs text-ink-400">{o.buyerId?.email || o.buyerId?.phone || ""}</p>
                    </td>
                    <td className="px-4 py-4">
                      <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${STATUS_STYLE[o.orderStatus] || "bg-ink-50 text-ink-600 border-ink-200"}`}>
                        {(o.orderStatus || "").replace(/_/g," ")}
                      </span>
                    </td>
                    <td className="px-4 py-4 font-bold text-ink-900">₹{o.totalAmount?.toLocaleString()}</td>
                    <td className="px-4 py-4 text-ink-400 hidden md:table-cell text-xs">
                      {o.createdAt ? new Date(o.createdAt).toLocaleDateString("en-IN") : "—"}
                    </td>
                    <td className="px-4 py-4 text-ink-500 hidden md:table-cell">{o.items?.length || 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex justify-center items-center gap-2 mt-6">
              <button disabled={page <= 1} onClick={() => setPage(p => p - 1)} className="btn-outline py-2 px-4 text-sm disabled:opacity-40">← Prev</button>
              <span className="text-sm text-ink-600 font-medium px-3">Page {page} of {totalPages}</span>
              <button disabled={page >= totalPages} onClick={() => setPage(p => p + 1)} className="btn-outline py-2 px-4 text-sm disabled:opacity-40">Next →</button>
            </div>
          )}
        </>
      )}

      {selectedOrderId && (
        <OrderDetailModal orderId={selectedOrderId} onClose={() => setSelectedOrderId(null)} />
      )}
    </div>
  );
};