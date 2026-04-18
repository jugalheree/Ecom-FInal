import { useState, useEffect } from "react";
import { useAuthStore } from "../../store/authStore";
import { useToastStore } from "../../store/toastStore";
import { advancedOrderAPI } from "../../services/apis/index";

function formatDate(d) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

const STATUS_CONFIG = {
  PENDING_APPROVAL:    { label: "Pending Approval", color: "bg-yellow-100 text-yellow-700", icon: "⏳" },
  APPROVED:            { label: "Approved", color: "bg-blue-100 text-blue-700", icon: "✅" },
  SCHEDULED:           { label: "Scheduled", color: "bg-indigo-100 text-indigo-700", icon: "📅" },
  ACTIVE:              { label: "Active", color: "bg-green-100 text-green-700", icon: "🔁" },
  PARTIALLY_DELIVERED: { label: "Partially Delivered", color: "bg-teal-100 text-teal-700", icon: "📦" },
  COMPLETED:           { label: "Completed", color: "bg-emerald-100 text-emerald-700", icon: "🎉" },
  CANCELLED:           { label: "Cancelled", color: "bg-gray-100 text-gray-500", icon: "🚫" },
  FAILED:              { label: "Failed", color: "bg-red-100 text-red-700", icon: "❌" },
};

const SCHEDULE_STATUSES = ["PROCESSING", "DELIVERED", "FAILED", "SKIPPED"];

function StatusBadge({ status }) {
  const cfg = STATUS_CONFIG[status] || { label: status, color: "bg-gray-100 text-gray-600", icon: "•" };
  return <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${cfg.color}`}>{cfg.icon} {cfg.label}</span>;
}

// ── Review Modal ────────────────────────────────────────────────────────────
function ReviewModal({ ao, onClose, onDone }) {
  const showToast = useToastStore((s) => s.showToast);
  const [rejectionReason, setRejectionReason] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (action) => {
    if (action === "REJECT" && !rejectionReason.trim()) {
      showToast({ message: "Please provide a rejection reason", type: "error" }); return;
    }
    setLoading(true);
    try {
      await advancedOrderAPI.reviewAdvancedOrder(ao._id, { action, rejectionReason });
      showToast({ message: `Order ${action === "APPROVE" ? "approved" : "rejected"} successfully`, type: "success" });
      onDone();
    } catch (err) {
      showToast({ message: err?.response?.data?.message || "Action failed", type: "error" });
    } finally { setLoading(false); }
  };

  const order = ao.orderId;
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="card p-6 max-w-md w-full max-h-screen overflow-y-auto">
        <h3 className="font-display font-bold text-ink-900 text-lg mb-4">Review Advanced Order</h3>

        <div className="bg-sand-50 rounded-xl p-4 mb-4 space-y-2">
          <p className="text-sm font-bold text-ink-800">{order?.orderNumber}</p>
          <p className="text-xs text-ink-500">Buyer: <strong>{order?.buyerId?.name || "—"}</strong></p>
          <p className="text-xs text-ink-500">Type: <strong>{ao.orderType === "INTERVAL" ? `Interval — every ${ao.recurringIntervalDays} days × ${ao.maxOccurrences}` : `Scheduled — ${formatDate(ao.scheduledDate)}`}</strong></p>
          <p className="text-xs text-ink-500">Amount: <strong>₹{order?.totalAmount?.toLocaleString() || 0} {ao.orderType === "INTERVAL" ? "× per delivery" : ""}</strong></p>
          {ao.orderType === "INTERVAL" && (
            <p className="text-xs text-amber-700 bg-amber-50 rounded-lg px-3 py-2">
              ⚠️ Approving will commit you to <strong>{ao.maxOccurrences} deliveries</strong> over <strong>{ao.recurringIntervalDays * ao.maxOccurrences} days</strong>. Stock has been reserved.
            </p>
          )}
        </div>

        <div className="mb-4">
          <label className="block text-sm font-semibold text-ink-700 mb-1.5">Rejection Reason (if rejecting)</label>
          <textarea value={rejectionReason} onChange={(e) => setRejectionReason(e.target.value)} rows={3}
            placeholder="Explain why you're rejecting this order..." className="input-base w-full text-sm" />
        </div>

        <div className="flex gap-3">
          <button onClick={() => submit("APPROVE")} disabled={loading}
            className="flex-1 py-2.5 rounded-xl bg-green-600 text-white font-semibold text-sm hover:bg-green-700 disabled:opacity-50 transition-all">
            {loading ? "..." : "✅ Approve"}
          </button>
          <button onClick={() => submit("REJECT")} disabled={loading || !rejectionReason.trim()}
            className="flex-1 py-2.5 rounded-xl bg-red-500 text-white font-semibold text-sm hover:bg-red-600 disabled:opacity-50 transition-all">
            {loading ? "..." : "❌ Reject"}
          </button>
          <button onClick={onClose} disabled={loading} className="px-4 py-2.5 rounded-xl border-2 border-ink-200 text-sm font-semibold text-ink-600 hover:border-ink-400 transition-all">
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Schedule Update Modal ────────────────────────────────────────────────────
function ScheduleModal({ ao, onClose, onDone }) {
  const showToast = useToastStore((s) => s.showToast);
  const [selectedScheduleId, setSelectedScheduleId] = useState("");
  const [scheduleStatus, setScheduleStatus] = useState("DELIVERED");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);

  const pendingSchedules = (ao.deliverySchedules || []).filter((s) => ["PENDING", "PROCESSING"].includes(s.status));

  const submit = async () => {
    if (!selectedScheduleId) { showToast({ message: "Select a delivery slot", type: "error" }); return; }
    setLoading(true);
    try {
      await advancedOrderAPI.updateScheduleStatus(ao._id, selectedScheduleId, { status: scheduleStatus, notes });
      showToast({ message: "Delivery schedule updated!", type: "success" });
      onDone();
    } catch (err) {
      showToast({ message: err?.response?.data?.message || "Update failed", type: "error" });
    } finally { setLoading(false); }
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="card p-6 max-w-md w-full">
        <h3 className="font-display font-bold text-ink-900 text-lg mb-4">Update Delivery Schedule</h3>

        <div className="mb-4">
          <label className="block text-sm font-semibold text-ink-700 mb-1.5">Select Delivery Slot</label>
          <select value={selectedScheduleId} onChange={(e) => setSelectedScheduleId(e.target.value)} className="input-base w-full text-sm">
            <option value="">— Choose a slot —</option>
            {pendingSchedules.map((s) => (
              <option key={s._id} value={s._id}>
                #{s.occurrenceNumber} — {formatDate(s.scheduledDate)} ({s.status})
              </option>
            ))}
          </select>
          {pendingSchedules.length === 0 && <p className="text-xs text-ink-400 mt-1">No pending delivery slots.</p>}
        </div>

        <div className="mb-4">
          <label className="block text-sm font-semibold text-ink-700 mb-1.5">Update Status</label>
          <select value={scheduleStatus} onChange={(e) => setScheduleStatus(e.target.value)} className="input-base w-full text-sm">
            {SCHEDULE_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>

        <div className="mb-4">
          <label className="block text-sm font-semibold text-ink-700 mb-1.5">Notes (optional)</label>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Delivery notes..." className="input-base w-full text-sm" />
        </div>

        <div className="flex gap-3">
          <button onClick={submit} disabled={loading || !selectedScheduleId}
            className="flex-1 py-2.5 rounded-xl bg-brand-600 text-white font-semibold text-sm hover:bg-brand-700 disabled:opacity-50 transition-all">
            {loading ? "Saving..." : "Update Schedule"}
          </button>
          <button onClick={onClose} disabled={loading} className="px-4 py-2.5 rounded-xl border-2 border-ink-200 text-sm font-semibold text-ink-600 hover:border-ink-400 transition-all">
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main Page ────────────────────────────────────────────────────────────────
export default function VendorAdvancedOrders() {
  const user = useAuthStore((s) => s.user);
  const showToast = useToastStore((s) => s.showToast);

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState({ status: "", approvalStatus: "" });
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [reviewModal, setReviewModal] = useState(null);
  const [scheduleModal, setScheduleModal] = useState(null);
  const [expandedId, setExpandedId] = useState(null);

  const fetchOrders = async (page = 1) => {
    setLoading(true);
    try {
      const params = { page, limit: 10, ...(filter.status && { status: filter.status }), ...(filter.approvalStatus && { approvalStatus: filter.approvalStatus }) };
      const res = await advancedOrderAPI.getVendorAdvancedOrders(params);
      setOrders(res.data?.data?.advancedOrders || []);
      setPagination(res.data?.data?.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      showToast({ message: err?.response?.data?.message || "Failed to fetch", type: "error" });
    } finally { setLoading(false); }
  };

  useEffect(() => { fetchOrders(1); }, [filter]);

  const handleModalDone = () => {
    setReviewModal(null);
    setScheduleModal(null);
    fetchOrders(pagination.page);
  };

  return (
    <div className="min-h-screen bg-sand-50 py-10">
      <div className="container-app max-w-4xl">
        <div className="mb-8">
          <p className="section-label">Vendor Dashboard</p>
          <h1 className="text-3xl font-display font-bold text-ink-900 mt-1">Advanced Orders</h1>
          <p className="text-ink-500 text-sm mt-1">Manage scheduled and interval delivery orders from buyers</p>
        </div>

        {/* Filters */}
        <div className="card p-4 mb-6 flex flex-wrap gap-3">
          <select value={filter.approvalStatus} onChange={(e) => setFilter((f) => ({ ...f, approvalStatus: e.target.value }))}
            className="input-base flex-1 min-w-[160px] text-sm">
            <option value="">All Approval Statuses</option>
            <option value="PENDING">⏳ Pending Review</option>
            <option value="APPROVED">✅ Approved</option>
            <option value="REJECTED">❌ Rejected</option>
          </select>
          <select value={filter.status} onChange={(e) => setFilter((f) => ({ ...f, status: e.target.value }))}
            className="input-base flex-1 min-w-[160px] text-sm">
            <option value="">All Statuses</option>
            {Object.entries(STATUS_CONFIG).map(([val, cfg]) => (
              <option key={val} value={val}>{cfg.icon} {cfg.label}</option>
            ))}
          </select>
          <button onClick={() => setFilter({ status: "", approvalStatus: "" })}
            className="px-4 py-2 rounded-xl border-2 border-ink-200 text-sm text-ink-600 font-semibold hover:border-ink-400 transition-all">Reset</button>
        </div>

        {/* List */}
        {loading ? (
          <div className="space-y-4">{[...Array(3)].map((_, i) => <div key={i} className="card p-6 h-28 animate-pulse bg-sand-100" />)}</div>
        ) : orders.length === 0 ? (
          <div className="card p-16 text-center">
            <div className="text-5xl mb-4">📦</div>
            <h3 className="text-xl font-display font-bold text-ink-900 mb-2">No advanced orders</h3>
            <p className="text-ink-500 text-sm">Advanced orders from buyers will appear here for your approval.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((ao) => {
              const order = ao.orderId;
              const deliveredCount = ao.deliverySchedules?.filter((s) => s.status === "DELIVERED").length || 0;
              const totalCount = ao.maxOccurrences || 1;
              const isExpanded = expandedId === ao._id;
              const isPendingApproval = ao.vendorApprovalStatus === "PENDING";
              const canUpdateSchedule = ao.vendorApprovalStatus === "APPROVED" && !["COMPLETED", "CANCELLED"].includes(ao.status);

              return (
                <div key={ao._id} className={`card border-2 transition-all ${isPendingApproval ? "border-amber-300" : "border-transparent"}`}>
                  <div className="p-5">
                    <div className="flex items-start justify-between flex-wrap gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <span className="text-sm font-bold text-ink-900">{order?.orderNumber || "—"}</span>
                          <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${ao.orderType === "INTERVAL" ? "bg-purple-100 text-purple-700" : "bg-blue-100 text-blue-700"}`}>
                            {ao.orderType === "INTERVAL" ? "🔁 Interval" : "📅 Scheduled"}
                          </span>
                          <StatusBadge status={ao.status} />
                        </div>
                        <p className="text-xs text-ink-400">
                          Buyer: <strong>{order?.buyerId?.name || "—"}</strong> • {formatDate(ao.createdAt)}
                        </p>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <p className="font-bold text-ink-900">₹{order?.totalAmount?.toLocaleString() || 0}</p>
                        <p className="text-xs text-ink-400">{ao.orderType === "INTERVAL" ? "per delivery" : "total"}</p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-4 text-xs text-ink-500">
                      {ao.orderType === "SCHEDULED" && <span>📅 Delivery: <strong className="text-ink-700">{formatDate(ao.scheduledDate)}</strong></span>}
                      {ao.orderType === "INTERVAL" && (
                        <>
                          <span>🔁 Every <strong className="text-ink-700">{ao.recurringIntervalDays}d</strong></span>
                          <span>📦 <strong className="text-ink-700">{deliveredCount}/{totalCount}</strong> delivered</span>
                        </>
                      )}
                    </div>

                    {/* Progress */}
                    {ao.orderType === "INTERVAL" && totalCount > 1 && (
                      <div className="mt-3">
                        <div className="h-1.5 bg-ink-100 rounded-full overflow-hidden">
                          <div className="h-full bg-brand-500 rounded-full" style={{ width: `${(deliveredCount / totalCount) * 100}%` }} />
                        </div>
                      </div>
                    )}

                    {/* Actions */}
                    <div className="mt-4 flex flex-wrap gap-2">
                      {isPendingApproval && (
                        <button onClick={() => setReviewModal(ao)}
                          className="px-4 py-2 rounded-xl bg-amber-500 text-white text-xs font-bold hover:bg-amber-600 transition-all">
                          ⏳ Review Order
                        </button>
                      )}
                      {canUpdateSchedule && (
                        <button onClick={() => setScheduleModal(ao)}
                          className="px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-bold hover:bg-brand-700 transition-all">
                          📦 Update Delivery
                        </button>
                      )}
                      <button onClick={() => setExpandedId(isExpanded ? null : ao._id)}
                        className="px-4 py-2 rounded-xl border-2 border-ink-200 text-xs font-semibold text-ink-600 hover:border-ink-400 transition-all">
                        {isExpanded ? "Hide Schedules ▲" : "View Schedules ▼"}
                      </button>
                    </div>
                  </div>

                  {/* Expanded schedules */}
                  {isExpanded && (
                    <div className="border-t border-ink-100 p-5">
                      <p className="text-xs font-bold text-ink-600 mb-3">Delivery Schedule ({(ao.deliverySchedules || []).length} slots)</p>
                      <div className="space-y-2 max-h-64 overflow-y-auto">
                        {(ao.deliverySchedules || []).map((s, i) => (
                          <div key={s._id || i} className={`flex items-center gap-3 p-2.5 rounded-lg text-xs ${s.status === "DELIVERED" ? "bg-green-50" : "bg-sand-50"}`}>
                            <span className="w-6 h-6 rounded-full bg-ink-100 flex items-center justify-center font-bold text-ink-600 flex-shrink-0 text-xs">{s.occurrenceNumber}</span>
                            <span className="text-ink-700 font-medium flex-1">{formatDate(s.scheduledDate)}</span>
                            {s.deliveredAt && <span className="text-green-600">✓ {formatDate(s.deliveredAt)}</span>}
                            <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${s.status === "DELIVERED" ? "bg-green-100 text-green-700" : s.status === "PENDING" ? "bg-gray-100 text-gray-600" : "bg-orange-100 text-orange-700"}`}>
                              {s.status}
                            </span>
                          </div>
                        ))}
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
              className="px-4 py-2 rounded-xl border-2 border-ink-200 text-sm font-semibold disabled:opacity-40">← Prev</button>
            <span className="px-4 py-2 text-sm text-ink-600">Page {pagination.page} of {pagination.totalPages}</span>
            <button disabled={pagination.page >= pagination.totalPages} onClick={() => fetchOrders(pagination.page + 1)}
              className="px-4 py-2 rounded-xl border-2 border-ink-200 text-sm font-semibold disabled:opacity-40">Next →</button>
          </div>
        )}
      </div>

      {/* Modals */}
      {reviewModal && <ReviewModal ao={reviewModal} onClose={() => setReviewModal(null)} onDone={handleModalDone} />}
      {scheduleModal && <ScheduleModal ao={scheduleModal} onClose={() => setScheduleModal(null)} onDone={handleModalDone} />}
    </div>
  );
}
