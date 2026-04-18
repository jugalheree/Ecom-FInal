import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuthStore } from "../../store/authStore";
import { useToastStore } from "../../store/toastStore";
import { advancedOrderAPI } from "../../services/apis/index";

const STATUS_CONFIG = {
  PENDING_APPROVAL: { label: "Pending Approval", color: "bg-yellow-100 text-yellow-700", icon: "⏳" },
  APPROVED:         { label: "Approved", color: "bg-blue-100 text-blue-700", icon: "✅" },
  SCHEDULED:        { label: "Scheduled", color: "bg-indigo-100 text-indigo-700", icon: "📅" },
  ACTIVE:           { label: "Active", color: "bg-green-100 text-green-700", icon: "🔁" },
  PROCESSING:       { label: "Processing", color: "bg-orange-100 text-orange-700", icon: "⚙️" },
  PARTIALLY_DELIVERED: { label: "Partially Delivered", color: "bg-teal-100 text-teal-700", icon: "📦" },
  COMPLETED:        { label: "Completed", color: "bg-green-200 text-green-800", icon: "🎉" },
  FAILED:           { label: "Failed", color: "bg-red-100 text-red-700", icon: "❌" },
  CANCELLED:        { label: "Cancelled", color: "bg-gray-100 text-gray-600", icon: "🚫" },
};

function StatusBadge({ status }) {
  const cfg = STATUS_CONFIG[status] || { label: status, color: "bg-gray-100 text-gray-600", icon: "•" };
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${cfg.color}`}>
      {cfg.icon} {cfg.label}
    </span>
  );
}

function formatDate(d) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export default function BuyerAdvancedOrders() {
  const user = useAuthStore((s) => s.user);
  const showToast = useToastStore((s) => s.showToast);
  const navigate = useNavigate();

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState({ orderType: "", status: "" });
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });

  const fetchOrders = async (page = 1) => {
    setLoading(true);
    try {
      const params = { page, limit: 10, ...(filter.orderType && { orderType: filter.orderType }), ...(filter.status && { status: filter.status }) };
      const res = await advancedOrderAPI.getMyAdvancedOrders(params);
      setOrders(res.data?.data?.advancedOrders || []);
      setPagination(res.data?.data?.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      showToast({ message: err?.response?.data?.message || "Failed to fetch orders", type: "error" });
    } finally { setLoading(false); }
  };

  useEffect(() => { fetchOrders(1); }, [filter]);

  if (!user) return <div className="min-h-screen flex items-center justify-center"><p className="text-ink-500">Please sign in to view your orders.</p></div>;

  return (
    <div className="min-h-screen bg-sand-50 py-10">
      <div className="container-app max-w-4xl">
        <div className="mb-8 flex items-center justify-between flex-wrap gap-4">
          <div>
            <p className="section-label">My Account</p>
            <h1 className="text-3xl font-display font-bold text-ink-900 mt-1">Advanced Orders</h1>
            <p className="text-ink-500 text-sm mt-1">Scheduled & interval deliveries</p>
          </div>
          <Link to="/advanced-checkout" className="btn-primary px-5 py-2.5 text-sm">+ New Advanced Order</Link>
        </div>

        {/* Filters */}
        <div className="card p-4 mb-6 flex flex-wrap gap-3">
          <select value={filter.orderType} onChange={(e) => setFilter((f) => ({ ...f, orderType: e.target.value }))}
            className="input-base flex-1 min-w-[140px] text-sm">
            <option value="">All Types</option>
            <option value="SCHEDULED">📅 Scheduled</option>
            <option value="INTERVAL">🔁 Interval</option>
          </select>
          <select value={filter.status} onChange={(e) => setFilter((f) => ({ ...f, status: e.target.value }))}
            className="input-base flex-1 min-w-[160px] text-sm">
            <option value="">All Statuses</option>
            {Object.entries(STATUS_CONFIG).map(([val, cfg]) => (
              <option key={val} value={val}>{cfg.icon} {cfg.label}</option>
            ))}
          </select>
          <button onClick={() => setFilter({ orderType: "", status: "" })} className="px-4 py-2 rounded-xl border-2 border-ink-200 text-sm text-ink-600 font-semibold hover:border-ink-400 transition-all">Reset</button>
        </div>

        {/* Orders list */}
        {loading ? (
          <div className="space-y-4">
            {[...Array(3)].map((_, i) => <div key={i} className="card p-6 animate-pulse h-28 bg-sand-100" />)}
          </div>
        ) : orders.length === 0 ? (
          <div className="card p-16 text-center">
            <div className="text-5xl mb-4">{filter.orderType === "INTERVAL" ? "🔁" : "📅"}</div>
            <h3 className="text-xl font-display font-bold text-ink-900 mb-2">No advanced orders found</h3>
            <p className="text-ink-500 text-sm mb-6">Place your first scheduled or interval order from the marketplace.</p>
            <Link to="/advanced-checkout" className="btn-primary px-6 py-2.5 text-sm">Place Advanced Order →</Link>
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((ao) => {
              const order = ao.orderId;
              const deliveredCount = ao.deliverySchedules?.filter((s) => s.status === "DELIVERED").length || 0;
              const totalCount = ao.maxOccurrences || 1;
              return (
                <div key={ao._id} onClick={() => navigate(`/advanced-orders/${ao._id}`)}
                  className="card p-5 cursor-pointer hover:shadow-md transition-all border-2 border-transparent hover:border-brand-200">
                  <div className="flex items-start justify-between gap-4 flex-wrap">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span className="text-sm font-bold text-ink-900">{order?.orderNumber || "—"}</span>
                        <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${ao.orderType === "INTERVAL" ? "bg-purple-100 text-purple-700" : "bg-blue-100 text-blue-700"}`}>
                          {ao.orderType === "INTERVAL" ? "🔁 Interval" : "📅 Scheduled"}
                        </span>
                        <StatusBadge status={ao.status} />
                      </div>
                      <p className="text-xs text-ink-400 mt-0.5">Placed {formatDate(ao.createdAt)}</p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="font-bold text-ink-900">₹{order?.totalAmount?.toLocaleString() || "—"}</p>
                      <p className="text-xs text-ink-400">{ao.orderType === "INTERVAL" ? `per delivery` : "total"}</p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-4 text-xs text-ink-500">
                    {ao.orderType === "SCHEDULED" && ao.scheduledDate && (
                      <span>📅 Delivery: <strong className="text-ink-700">{formatDate(ao.scheduledDate)}</strong></span>
                    )}
                    {ao.orderType === "INTERVAL" && (
                      <>
                        <span>🔁 Every <strong className="text-ink-700">{ao.recurringIntervalDays} days</strong></span>
                        <span>📦 <strong className="text-ink-700">{deliveredCount}/{totalCount}</strong> delivered</span>
                        {ao.nextExecutionDate && <span>Next: <strong className="text-ink-700">{formatDate(ao.nextExecutionDate)}</strong></span>}
                      </>
                    )}
                    <span className={`ml-auto font-semibold ${ao.vendorApprovalStatus === "APPROVED" ? "text-green-600" : ao.vendorApprovalStatus === "REJECTED" ? "text-red-500" : "text-amber-600"}`}>
                      Vendor: {ao.vendorApprovalStatus}
                    </span>
                  </div>

                  {/* Progress bar for interval orders */}
                  {ao.orderType === "INTERVAL" && totalCount > 1 && (
                    <div className="mt-3">
                      <div className="flex justify-between text-xs text-ink-400 mb-1">
                        <span>Delivery progress</span>
                        <span>{deliveredCount}/{totalCount}</span>
                      </div>
                      <div className="h-1.5 bg-ink-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-brand-500 rounded-full transition-all"
                          style={{ width: `${(deliveredCount / totalCount) * 100}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {pagination.totalPages > 1 && (
          <div className="flex justify-center gap-2 mt-8">
            <button disabled={pagination.page <= 1} onClick={() => fetchOrders(pagination.page - 1)}
              className="px-4 py-2 rounded-xl border-2 border-ink-200 text-sm font-semibold disabled:opacity-40 hover:border-ink-400 transition-all">← Prev</button>
            <span className="px-4 py-2 text-sm text-ink-600">Page {pagination.page} of {pagination.totalPages}</span>
            <button disabled={pagination.page >= pagination.totalPages} onClick={() => fetchOrders(pagination.page + 1)}
              className="px-4 py-2 rounded-xl border-2 border-ink-200 text-sm font-semibold disabled:opacity-40 hover:border-ink-400 transition-all">Next →</button>
          </div>
        )}
      </div>
    </div>
  );
}
