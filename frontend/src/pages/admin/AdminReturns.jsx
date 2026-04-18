import { useEffect, useState, useCallback } from "react";
import { adminAPI } from "../../services/apis/index";
import { useToastStore } from "../../store/toastStore";

const STATUS_STYLE = {
  REQUESTED: "bg-amber-50 text-amber-700 border-amber-200",
  APPROVED:  "bg-blue-50 text-blue-700 border-blue-200",
  REJECTED:  "bg-red-50 text-red-700 border-red-200",
  PICKED_UP: "bg-indigo-50 text-indigo-700 border-indigo-200",
  RECEIVED:  "bg-purple-50 text-purple-700 border-purple-200",
  REFUNDED:  "bg-green-50 text-green-700 border-green-200",
};

const STATUS_TABS = [
  { value: "",          label: "All" },
  { value: "REQUESTED", label: "Requested" },
  { value: "APPROVED",  label: "Approved" },
  { value: "PICKED_UP", label: "Picked Up" },
  { value: "RECEIVED",  label: "Received" },
  { value: "REFUNDED",  label: "Refunded" },
  { value: "REJECTED",  label: "Rejected" },
];

// ── Refund Modal ──────────────────────────────────────────────────────────────
function RefundModal({ ret, onClose, onSuccess }) {
  const showToast = useToastStore((s) => s.showToast);
  const [amount, setAmount] = useState(
    String(ret.refundAmount || ret.priceAtPurchase || "")
  );
  const [adminRemark, setAdminRemark] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    const num = Number(amount);
    if (!num || num <= 0) {
      showToast({ message: "Enter a valid refund amount", type: "error" });
      return;
    }
    setSubmitting(true);
    try {
      await adminAPI.refundReturn(ret._id, {
        refundAmount: num,
        refundMethod: "WALLET",
        adminRemark,
      });
      showToast({ message: "Refund processed — buyer's wallet credited", type: "success" });
      onSuccess();
      onClose();
    } catch (err) {
      showToast({
        message: err?.response?.data?.message || "Failed to process refund",
        type: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const buyerName  = ret.buyerId?.name  || "—";
  const productTitle = ret.productId?.title || "Product";
  const orderNum   = ret.orderId?.orderNumber || ret.orderId?._id?.slice(-8).toUpperCase() || "—";

  return (
    <div
      className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-ink-100">
          <div>
            <h2 className="text-lg font-display font-bold text-ink-900">Process Refund</h2>
            <p className="text-xs text-ink-400 mt-0.5">Return #{ret._id?.slice(-8).toUpperCase()}</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-ink-50 text-ink-400 hover:text-ink-700 transition-colors"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        <div className="p-6 space-y-4">
          {/* Context */}
          <div className="bg-sand-50 rounded-xl p-4 space-y-1.5 border border-ink-100">
            <div className="flex justify-between text-sm">
              <span className="text-ink-500">Buyer</span>
              <span className="font-semibold text-ink-900">{buyerName}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-ink-500">Product</span>
              <span className="font-semibold text-ink-900 text-right max-w-[55%] truncate">{productTitle}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-ink-500">Order</span>
              <span className="font-mono text-xs font-bold text-ink-700">#{orderNum}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-ink-500">Reason</span>
              <span className="font-medium text-ink-800 text-right max-w-[55%]">{ret.reason}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-ink-500">Qty returned</span>
              <span className="font-semibold text-ink-900">{ret.quantity}</span>
            </div>
          </div>

          {/* Buyer score warning */}
          {ret.buyerId?.buyerScore < 60 && (
            <div className="flex items-start gap-2.5 p-3 bg-orange-50 border border-orange-200 rounded-xl">
              <span className="text-base flex-shrink-0">⚠️</span>
              <p className="text-xs text-orange-700 leading-relaxed">
                Buyer score is <strong>{ret.buyerId.buyerScore}</strong> (below 60) — a{" "}
                <strong>5% deduction</strong> will be applied automatically by the system.
              </p>
            </div>
          )}

          {/* Refund amount */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-ink-500 mb-1.5">
              Refund Amount (₹) *
            </label>
            <input
              type="number"
              min="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border-2 border-ink-200 text-sm text-ink-900 focus:outline-none focus:border-brand-400"
              placeholder="Enter amount"
            />
            <p className="text-[11px] text-ink-400 mt-1">Credited to buyer's Trade Wallet</p>
          </div>

          {/* Admin remark */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-ink-500 mb-1.5">
              Admin Remark (optional)
            </label>
            <textarea
              rows={2}
              value={adminRemark}
              onChange={(e) => setAdminRemark(e.target.value)}
              placeholder="Internal note about this refund decision…"
              className="w-full px-4 py-3 rounded-xl border-2 border-ink-200 text-sm text-ink-900 resize-none focus:outline-none focus:border-brand-400"
            />
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-1">
            <button
              onClick={onClose}
              className="flex-1 py-3 rounded-xl border-2 border-ink-200 text-sm font-semibold text-ink-600 hover:border-ink-400 transition-all"
            >
              Cancel
            </button>
            <button
              onClick={handleSubmit}
              disabled={submitting}
              className="flex-1 py-3 rounded-xl text-sm font-bold text-white bg-green-600 hover:bg-green-700 transition-all disabled:opacity-50"
            >
              {submitting ? "Processing…" : "✓ Process Refund"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Detail Drawer ─────────────────────────────────────────────────────────────
function ReturnDetailDrawer({ ret, onClose, onRefund }) {
  const statusKey = ret.status;

  const Field = ({ label, value }) => (
    <div className="bg-sand-50 rounded-xl p-3">
      <p className="text-xs text-ink-400 font-medium mb-0.5">{label}</p>
      <p className="text-sm font-semibold text-ink-900 break-all">{value || "—"}</p>
    </div>
  );

  return (
    <div
      className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-40 p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 bg-white flex items-center justify-between px-6 py-4 border-b border-ink-100 z-10">
          <div>
            <h2 className="text-lg font-display font-bold text-ink-900">
              Return #{ret._id?.slice(-8).toUpperCase()}
            </h2>
            <span className={`mt-1 inline-block text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${STATUS_STYLE[statusKey] || "bg-ink-50 text-ink-500 border-ink-200"}`}>
              {statusKey?.replace(/_/g, " ")}
            </span>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-ink-50 text-ink-400 hover:text-ink-700 transition-colors">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Buyer */}
          <section>
            <p className="text-xs font-bold uppercase tracking-wider text-ink-500 mb-3">👤 Buyer</p>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Name"  value={ret.buyerId?.name} />
              <Field label="Email" value={ret.buyerId?.email} />
              <Field label="Phone" value={ret.buyerId?.phone} />
              <Field label="Buyer Score" value={ret.buyerId?.buyerScore != null ? String(ret.buyerId.buyerScore) : "—"} />
            </div>
          </section>

          {/* Order & Product */}
          <section>
            <p className="text-xs font-bold uppercase tracking-wider text-ink-500 mb-3">📦 Order & Product</p>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Order #"  value={ret.orderId?.orderNumber || ret.orderId?._id?.slice(-8).toUpperCase()} />
              <Field label="Order Amount" value={ret.orderId?.totalAmount ? `₹${ret.orderId.totalAmount.toLocaleString()}` : "—"} />
              <Field label="Product" value={ret.productId?.title} />
              <Field label="Qty Returned" value={String(ret.quantity)} />
            </div>
          </section>

          {/* Return details */}
          <section>
            <p className="text-xs font-bold uppercase tracking-wider text-ink-500 mb-3">↩️ Return Details</p>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Reason"      value={ret.reason} />
              <Field label="Requested"   value={ret.requestedAt ? new Date(ret.requestedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—"} />
              {ret.description && (
                <div className="col-span-2 bg-sand-50 rounded-xl p-3">
                  <p className="text-xs text-ink-400 font-medium mb-0.5">Description</p>
                  <p className="text-sm text-ink-800 leading-relaxed">{ret.description}</p>
                </div>
              )}
              {ret.adminRemark && <Field label="Admin Remark" value={ret.adminRemark} />}
              {ret.vendorRemark && <Field label="Vendor Remark" value={ret.vendorRemark} />}
            </div>
          </section>

          {/* Timeline */}
          <section>
            <p className="text-xs font-bold uppercase tracking-wider text-ink-500 mb-3">📋 Timeline</p>
            <div className="space-y-2">
              {[
                { label: "Requested",   date: ret.requestedAt },
                { label: "Approved",    date: ret.approvedAt },
                { label: "Picked Up",   date: ret.pickedUpAt },
                { label: "Received",    date: ret.receivedAt },
                { label: "Refunded",    date: ret.refundedAt },
                { label: "Rejected",    date: ret.rejectedAt },
              ]
                .filter((e) => e.date)
                .map((e, i) => (
                  <div key={i} className="flex items-center gap-3 bg-sand-50 rounded-xl px-4 py-2.5">
                    <div className="w-2 h-2 rounded-full bg-brand-500 flex-shrink-0" />
                    <span className="text-sm font-semibold text-ink-800 flex-1">{e.label}</span>
                    <span className="text-xs text-ink-400">
                      {new Date(e.date).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                    </span>
                  </div>
                ))}
            </div>
          </section>

          {/* Refund info if done */}
          {ret.status === "REFUNDED" && (
            <div className="bg-green-50 border border-green-200 rounded-2xl p-4">
              <p className="text-xs font-bold text-green-700 uppercase tracking-wider mb-2">✅ Refund Processed</p>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Amount Refunded" value={ret.refundAmount ? `₹${ret.refundAmount.toLocaleString()}` : "—"} />
                <Field label="Method"          value={ret.refundMethod || "WALLET"} />
              </div>
            </div>
          )}

          {/* Action */}
          {ret.status === "RECEIVED" && (
            <button
              onClick={() => { onClose(); onRefund(ret); }}
              className="w-full py-3 rounded-xl text-sm font-bold text-white bg-green-600 hover:bg-green-700 transition-all"
            >
              💰 Process Refund
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function AdminReturns() {
  const [returns, setReturns]     = useState([]);
  const [loading, setLoading]     = useState(true);
  const [statusFilter, setStatus] = useState("");
  const [page, setPage]           = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal]         = useState(0);
  const [selected, setSelected]   = useState(null); // for detail drawer
  const [refunding, setRefunding] = useState(null); // for refund modal
  const showToast = useToastStore((s) => s.showToast);

  const load = useCallback(() => {
    setLoading(true);
    const params = { page, limit: 20 };
    if (statusFilter) params.status = statusFilter;
    adminAPI.getAllReturns(params)
      .then((r) => {
        const data = r.data?.data;
        const list = Array.isArray(data) ? data : data?.returns || [];
        setReturns(list);
        setTotal(data?.total || list.length);
        setTotalPages(Math.ceil((data?.total || list.length) / 20) || 1);
      })
      .catch(() => showToast({ message: "Failed to load return requests", type: "error" }))
      .finally(() => setLoading(false));
  }, [page, statusFilter, showToast]);

  useEffect(() => { load(); }, [load]);

  const statusCounts = returns.reduce((acc, r) => {
    acc[r.status] = (acc[r.status] || 0) + 1;
    return acc;
  }, {});

  const filtered = statusFilter
    ? returns.filter((r) => r.status === statusFilter)
    : returns;

  return (
    <div className="min-h-screen bg-sand-50 p-6">
      {/* Page header */}
      <div className="mb-6">
        <p className="section-label">Admin</p>
        <h1 className="text-2xl font-display font-bold text-ink-900 mt-1">Returns Management</h1>
        <p className="text-ink-400 text-sm mt-0.5">
          {total} return request{total !== 1 ? "s" : ""} · click any row to view details
        </p>
      </div>

      {/* Summary tiles */}
      {!loading && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
          {[
            { label: "Requested", key: "REQUESTED", icon: "📥", color: "text-amber-600" },
            { label: "Approved",  key: "APPROVED",  icon: "✅", color: "text-blue-600" },
            { label: "Picked Up", key: "PICKED_UP", icon: "🚛", color: "text-indigo-600" },
            { label: "Received",  key: "RECEIVED",  icon: "🏪", color: "text-purple-600" },
            { label: "Refunded",  key: "REFUNDED",  icon: "💰", color: "text-green-600" },
            { label: "Rejected",  key: "REJECTED",  icon: "❌", color: "text-red-600" },
          ].map((s) => (
            <button
              key={s.key}
              onClick={() => setStatus(statusFilter === s.key ? "" : s.key)}
              className={`card p-3 flex items-center gap-2 text-left transition-all hover:shadow-md ${statusFilter === s.key ? "ring-2 ring-brand-400" : ""}`}
            >
              <span className="text-xl">{s.icon}</span>
              <div>
                <p className={`text-xl font-display font-bold ${s.color}`}>{statusCounts[s.key] || 0}</p>
                <p className="text-[10px] text-ink-400 font-medium">{s.label}</p>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Status filter tabs */}
      <div className="flex gap-2 mb-5 flex-wrap">
        {STATUS_TABS.map((t) => (
          <button
            key={t.value}
            onClick={() => { setStatus(t.value); setPage(1); }}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
              statusFilter === t.value
                ? "bg-ink-900 text-white"
                : "bg-white border border-ink-200 text-ink-600 hover:border-ink-400"
            }`}
          >
            {t.label}
            {t.value && statusCounts[t.value] ? (
              <span className="ml-1.5 bg-white/20 text-white px-1.5 py-0.5 rounded-full text-[10px] font-bold">
                {statusCounts[t.value]}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {/* Table */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="card p-5">
              <div className="skeleton h-12 rounded-xl" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="card p-16 text-center">
          <div className="text-5xl mb-4">↩️</div>
          <p className="font-display font-bold text-ink-900 text-lg">No return requests found</p>
          <p className="text-ink-500 text-sm mt-2">
            {statusFilter ? `No returns with status "${statusFilter.replace(/_/g, " ")}"` : "Return requests will appear here"}
          </p>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-sand-50 border-b border-ink-100">
              <tr>
                <th className="text-left px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400">Return ID</th>
                <th className="text-left px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400 hidden sm:table-cell">Buyer</th>
                <th className="text-left px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400 hidden md:table-cell">Product</th>
                <th className="text-left px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400">Status</th>
                <th className="text-left px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400 hidden lg:table-cell">Reason</th>
                <th className="text-left px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400 hidden md:table-cell">Requested</th>
                <th className="text-left px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {filtered.map((ret) => (
                <tr
                  key={ret._id}
                  onClick={() => setSelected(ret)}
                  className="hover:bg-brand-50 transition-colors cursor-pointer group"
                >
                  <td className="px-5 py-4">
                    <p className="font-mono text-xs font-bold text-ink-700 group-hover:text-brand-700 transition-colors">
                      #{ret._id?.slice(-8).toUpperCase()}
                    </p>
                    <p className="text-xs text-ink-400 mt-0.5">
                      Qty: {ret.quantity}
                    </p>
                  </td>
                  <td className="px-4 py-4 hidden sm:table-cell">
                    <p className="text-sm font-medium text-ink-800">{ret.buyerId?.name || "—"}</p>
                    <p className="text-xs text-ink-400">{ret.buyerId?.email || ""}</p>
                  </td>
                  <td className="px-4 py-4 hidden md:table-cell">
                    <p className="text-sm text-ink-700 font-medium line-clamp-1 max-w-[180px]">
                      {ret.productId?.title || "—"}
                    </p>
                    <p className="text-xs text-ink-400 mt-0.5">
                      Order #{ret.orderId?.orderNumber || ret.orderId?._id?.slice(-8).toUpperCase() || "—"}
                    </p>
                  </td>
                  <td className="px-4 py-4">
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border whitespace-nowrap ${STATUS_STYLE[ret.status] || "bg-ink-50 text-ink-600 border-ink-200"}`}>
                      {ret.status?.replace(/_/g, " ")}
                    </span>
                  </td>
                  <td className="px-4 py-4 hidden lg:table-cell">
                    <p className="text-xs text-ink-600 line-clamp-1 max-w-[160px]">{ret.reason}</p>
                  </td>
                  <td className="px-4 py-4 text-xs text-ink-400 hidden md:table-cell">
                    {ret.requestedAt
                      ? new Date(ret.requestedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
                      : "—"}
                  </td>
                  <td className="px-4 py-4" onClick={(e) => e.stopPropagation()}>
                    {ret.status === "RECEIVED" ? (
                      <button
                        onClick={() => setRefunding(ret)}
                        className="px-3 py-1.5 rounded-lg bg-green-50 border border-green-300 text-green-700 text-xs font-bold hover:bg-green-100 transition-all whitespace-nowrap"
                      >
                        💰 Refund
                      </button>
                    ) : ret.status === "REFUNDED" ? (
                      <span className="text-xs text-green-600 font-semibold">
                        ✓ ₹{ret.refundAmount?.toLocaleString() || "—"}
                      </span>
                    ) : (
                      <span className="text-xs text-ink-400">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination (for when backend adds it) */}
      {totalPages > 1 && (
        <div className="flex justify-center items-center gap-2 mt-6">
          <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="btn-outline py-2 px-4 text-sm disabled:opacity-40">
            ← Prev
          </button>
          <span className="text-sm text-ink-600 font-medium px-3">Page {page} of {totalPages}</span>
          <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="btn-outline py-2 px-4 text-sm disabled:opacity-40">
            Next →
          </button>
        </div>
      )}

      {/* Detail drawer */}
      {selected && (
        <ReturnDetailDrawer
          ret={selected}
          onClose={() => setSelected(null)}
          onRefund={(ret) => { setSelected(null); setRefunding(ret); }}
        />
      )}

      {/* Refund modal */}
      {refunding && (
        <RefundModal
          ret={refunding}
          onClose={() => setRefunding(null)}
          onSuccess={() => { setRefunding(null); load(); }}
        />
      )}
    </div>
  );
}