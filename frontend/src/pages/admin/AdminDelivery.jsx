import { useEffect, useState, useCallback } from "react";
import { assignmentAPI } from "../../services/apis/index";
import { useToastStore } from "../../store/toastStore";
import api from "../../services/api";
import Pagination from "../../components/ui/Pagination";

const PAGE_SIZE = 10;

const STATUS_STYLE = {
  ASSIGNED:         "bg-amber-50 text-amber-700 border-amber-200",
  ACCEPTED:         "bg-blue-50 text-blue-700 border-blue-200",
  PICKED_UP:        "bg-indigo-50 text-indigo-700 border-indigo-200",
  OUT_FOR_DELIVERY: "bg-orange-50 text-orange-700 border-orange-200",
  DELIVERED:        "bg-green-50 text-green-700 border-green-200",
  FAILED:           "bg-red-50 text-red-700 border-red-200",
  REASSIGNED:       "bg-ink-50 text-ink-400 border-ink-200",
};

const ADMIN_STATUS_STYLE = {
  PENDING:  "bg-amber-50 text-amber-700 border-amber-200",
  APPROVED: "bg-green-50 text-green-700 border-green-200",
  REJECTED: "bg-red-50 text-red-700 border-red-200",
};

export default function AdminDelivery() {
  const showToast = useToastStore(s => s.showToast);

  const [activeTab, setActiveTab] = useState("approvals"); // "approvals" | "assignments"

  // ── Delivery Staff Approval state ─────────────────────────────────────
  const [requests, setRequests]       = useState([]);
  const [reqLoading, setReqLoading]   = useState(true);
  const [reqFilter, setReqFilter]     = useState("pending"); // "pending" | "all"
  const [actionLoading, setActionLoading] = useState(null); // requestId being actioned
  const [rejectModal, setRejectModal] = useState(null); // { requestId, shopName, name }
  const [rejectNote, setRejectNote]   = useState("");

  // ── Assignments state ─────────────────────────────────────────────────
  const [assignments, setAssignments] = useState([]);
  const [assignLoading, setAssignLoading] = useState(true);
  const [reqPage, setReqPage] = useState(1);
  const [assignPage, setAssignPage] = useState(1);

  // ── Load delivery staff requests ──────────────────────────────────────
  const loadRequests = useCallback(async (filter = reqFilter) => {
    setReqLoading(true);
    try {
      const params = filter === "all" ? { filter: "all" } : {};
      const res = await api.get("/api/delivery-requests/admin/all", { params });
      setRequests(res.data?.data || []);
    } catch {
      showToast({ message: "Failed to load delivery staff requests", type: "error" });
    } finally { setReqLoading(false); }
  }, [reqFilter]);

  // ── Load assignments ──────────────────────────────────────────────────
  const loadAssignments = useCallback(() => {
    setAssignLoading(true);
    assignmentAPI.getAll({ limit: 100 })
      .then(r => setAssignments(r.data?.data?.assignments || []))
      .catch(() => showToast({ message: "Failed to load assignments", type: "error" }))
      .finally(() => setAssignLoading(false));
  }, []);

  useEffect(() => { loadRequests(); }, []);
  useEffect(() => { if (activeTab === "assignments") loadAssignments(); }, [activeTab]);

  const handleApprove = async (requestId) => {
    setActionLoading(requestId);
    try {
      await api.patch(`/api/delivery-requests/admin/${requestId}/approve`);
      showToast({ message: "Delivery staff approved and activated!", type: "success" });
      loadRequests(reqFilter);
    } catch (err) {
      showToast({ message: err.response?.data?.message || "Failed to approve", type: "error" });
    } finally { setActionLoading(null); }
  };

  const handleReject = async () => {
    if (!rejectModal) return;
    setActionLoading(rejectModal.requestId);
    try {
      await api.patch(`/api/delivery-requests/admin/${rejectModal.requestId}/reject`, { note: rejectNote });
      showToast({ message: "Request rejected.", type: "success" });
      setRejectModal(null);
      setRejectNote("");
      loadRequests(reqFilter);
    } catch (err) {
      showToast({ message: err.response?.data?.message || "Failed to reject", type: "error" });
    } finally { setActionLoading(null); }
  };

  const pendingCount = requests.filter(r => r.status === "VENDOR_APPROVED" && r.adminStatus === "PENDING").length;

  const assignSummary = {
    assigned:  assignments.filter(a => a.status === "ASSIGNED").length,
    inTransit: assignments.filter(a => ["ACCEPTED","PICKED_UP","OUT_FOR_DELIVERY"].includes(a.status)).length,
    delivered: assignments.filter(a => a.status === "DELIVERED").length,
    failed:    assignments.filter(a => a.status === "FAILED").length,
  };

  return (
    <div className="min-h-screen bg-sand-50 p-6">
      <div className="mb-6">
        <p className="section-label">Admin</p>
        <h1 className="text-2xl font-display font-bold text-ink-900 mt-1">Delivery Management</h1>
        <p className="text-ink-400 text-sm mt-0.5">Approve delivery staff and monitor live assignments</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 p-1 bg-ink-100 rounded-xl w-fit mb-6">
        <button
          onClick={() => setActiveTab("approvals")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all flex items-center gap-2 ${activeTab === "approvals" ? "bg-white text-ink-900 shadow-sm" : "text-ink-500 hover:text-ink-700"}`}
        >
          Staff Approvals
          {pendingCount > 0 && (
            <span className="bg-amber-500 text-white text-xs font-bold px-1.5 py-0.5 rounded-full min-w-[20px] text-center">
              {pendingCount}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab("assignments")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${activeTab === "assignments" ? "bg-white text-ink-900 shadow-sm" : "text-ink-500 hover:text-ink-700"}`}
        >
          Live Assignments
        </button>
      </div>

      {/* ── Tab: Staff Approvals ─────────────────────────────────────────── */}
      {activeTab === "approvals" && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-ink-800">Delivery Staff Requests</h2>
              <p className="text-xs text-ink-400 mt-0.5">These have been approved by vendors and now require your final sign-off.</p>
            </div>
            <div className="flex gap-2">
              {["pending", "all"].map(f => (
                <button key={f} onClick={() => { setReqFilter(f); loadRequests(f); }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all capitalize ${reqFilter === f ? "bg-black text-white" : "bg-white text-ink-600 border border-ink-200 hover:border-ink-400"}`}>
                  {f === "pending" ? "Pending Admin Approval" : "All Requests"}
                </button>
              ))}
            </div>
          </div>

          {reqLoading ? (
            <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="card p-5"><div className="skeleton h-20 rounded-xl" /></div>)}</div>
          ) : requests.length === 0 ? (
            <div className="card p-16 text-center">
              <div className="text-5xl mb-4">✅</div>
              <p className="font-display font-bold text-ink-900 text-lg">
                {reqFilter === "pending" ? "No pending approvals" : "No requests yet"}
              </p>
              <p className="text-ink-500 text-sm mt-2">
                {reqFilter === "pending" ? "All vendor-approved requests have been reviewed." : "Delivery staff requests will appear here once submitted."}
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-3">
                {requests.slice((reqPage - 1) * PAGE_SIZE, reqPage * PAGE_SIZE).map(r => {
                  const isPendingAdmin = r.status === "VENDOR_APPROVED" && r.adminStatus === "PENDING";
                  const applicant = r.applicantSnapshot || {};
                  const user = r.userId || {};
                  const vendor = r.vendorId || {};

                  return (
                    <div key={r._id} className={`card p-5 border-l-4 ${isPendingAdmin ? "border-l-amber-400" : r.adminStatus === "APPROVED" ? "border-l-green-400" : "border-l-red-400"}`}>
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap mb-1">
                            <p className="font-semibold text-ink-900">{applicant.name || user.name || "—"}</p>
                            <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${
                              r.status === "PENDING" ? "bg-ink-50 text-ink-500 border-ink-200" :
                              r.status === "VENDOR_APPROVED" ? "bg-blue-50 text-blue-700 border-blue-200" :
                              "bg-red-50 text-red-700 border-red-200"
                            }`}>
                              {r.status === "VENDOR_APPROVED" ? "✓ Vendor Approved" : r.status === "VENDOR_DECLINED" ? "✗ Vendor Declined" : "⏳ Vendor Pending"}
                            </span>
                            <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${ADMIN_STATUS_STYLE[r.adminStatus] || ""}`}>
                              {r.adminStatus === "PENDING" ? "⏳ Admin Pending" : r.adminStatus === "APPROVED" ? "✓ Admin Approved" : "✗ Admin Rejected"}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-ink-500">
                            {(applicant.email || user.email) && <span>📧 {applicant.email || user.email}</span>}
                            {(applicant.phone || user.phone) && <span>📱 {applicant.phone || user.phone}</span>}
                            <span>🏪 {vendor.shopName || "—"} <span className="text-ink-400">({vendor.businessType || "—"})</span></span>
                            <span>📅 {new Date(r.createdAt).toLocaleDateString("en-IN")}</span>
                          </div>
                          {r.vendorNote && <p className="text-xs text-ink-400 mt-1 italic">Vendor note: {r.vendorNote}</p>}
                          {r.adminNote  && <p className="text-xs text-ink-400 mt-0.5 italic">Admin note: {r.adminNote}</p>}

                          {/* KYC Documents */}
                          {(r.aadhaarUrl || r.panUrl) && (
                            <div className="flex gap-3 mt-3 flex-wrap">
                              {r.aadhaarUrl && (
                                <div>
                                  <p className="text-[10px] font-bold text-ink-400 uppercase tracking-wide mb-1">Aadhaar Card</p>
                                  <a href={r.aadhaarUrl} target="_blank" rel="noreferrer" className="block group relative">
                                    <img
                                      src={r.aadhaarUrl}
                                      alt="Aadhaar"
                                      className="h-20 w-32 object-cover rounded-xl border border-ink-200 group-hover:border-brand-400 transition-colors"
                                    />
                                    <span className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 bg-black/30 rounded-xl transition-opacity text-white text-xs font-semibold">
                                      View full ↗
                                    </span>
                                  </a>
                                </div>
                              )}
                              {r.panUrl && (
                                <div>
                                  <p className="text-[10px] font-bold text-ink-400 uppercase tracking-wide mb-1">PAN Card</p>
                                  <a href={r.panUrl} target="_blank" rel="noreferrer" className="block group relative">
                                    <img
                                      src={r.panUrl}
                                      alt="PAN"
                                      className="h-20 w-32 object-cover rounded-xl border border-ink-200 group-hover:border-brand-400 transition-colors"
                                    />
                                    <span className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 bg-black/30 rounded-xl transition-opacity text-white text-xs font-semibold">
                                      View full ↗
                                    </span>
                                  </a>
                                </div>
                              )}
                            </div>
                          )}
                          {!r.aadhaarUrl && !r.panUrl && (
                            <p className="text-xs text-amber-600 mt-2 flex items-center gap-1">
                              ⚠️ No KYC documents uploaded (legacy request)
                            </p>
                          )}
                        </div>

                        {isPendingAdmin && (
                          <div className="flex gap-2 flex-shrink-0">
                            <button
                              onClick={() => handleApprove(r._id)}
                              disabled={actionLoading === r._id}
                              className="px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white text-xs font-semibold rounded-lg transition-colors disabled:opacity-50"
                            >
                              {actionLoading === r._id ? "..." : "✓ Approve"}
                            </button>
                            <button
                              onClick={() => { setRejectModal({ requestId: r._id, shopName: vendor.shopName, name: applicant.name || user.name }); setRejectNote(""); }}
                              disabled={actionLoading === r._id}
                              className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-semibold rounded-lg transition-colors disabled:opacity-50"
                            >
                              ✗ Reject
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              <Pagination page={reqPage} totalPages={Math.ceil(requests.length / PAGE_SIZE)} total={requests.length} onPageChange={setReqPage} />
            </>
          )}
        </div>
      )}

      {/* ── Tab: Live Assignments ─────────────────────────────────────────── */}
      {activeTab === "assignments" && (
        <div>
          <div className="p-4 bg-blue-50 border border-blue-200 rounded-2xl mb-5 flex items-start gap-3">
            <span className="text-xl flex-shrink-0">🚚</span>
            <p className="text-xs text-blue-700 leading-relaxed">
              <strong className="text-blue-800">Vendor-Managed Delivery.</strong> Vendors assign their approved delivery staff to orders directly. This is a platform-wide read-only view.
            </p>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            {[
              { label: "Assigned",   value: assignSummary.assigned,   icon: "📋", color: "text-amber-600" },
              { label: "In Transit", value: assignSummary.inTransit,  icon: "🚚", color: "text-blue-600" },
              { label: "Delivered",  value: assignSummary.delivered,  icon: "✅", color: "text-green-600" },
              { label: "Failed",     value: assignSummary.failed,     icon: "❌", color: "text-red-600" },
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

          {assignLoading ? (
            <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="card p-5"><div className="skeleton h-16 rounded-xl" /></div>)}</div>
          ) : assignments.length === 0 ? (
            <div className="card p-16 text-center">
              <div className="text-5xl mb-4">📋</div>
              <p className="font-display font-bold text-ink-900 text-lg">No assignments yet</p>
              <p className="text-ink-500 text-sm mt-2">Vendor delivery assignments will appear here.</p>
            </div>
          ) : (
            <div className="card overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-sand-50 border-b border-ink-100">
                  <tr>
                    <th className="text-left px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400">Order</th>
                    <th className="text-left px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400 hidden sm:table-cell">Delivery Person</th>
                    <th className="text-left px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400">Status</th>
                    <th className="text-left px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400 hidden md:table-cell">Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {assignments.slice((assignPage - 1) * PAGE_SIZE, assignPage * PAGE_SIZE).map(a => (
                    <tr key={a._id} className="hover:bg-sand-50 transition-colors">
                      <td className="px-5 py-4">
                        <p className="font-mono text-sm font-bold text-ink-700">
                          #{a.orderId?.orderNumber || a.orderId?._id?.slice(-8).toUpperCase()}
                        </p>
                        {a.orderId?.totalAmount && <p className="text-xs text-ink-400 mt-0.5">₹{a.orderId.totalAmount?.toLocaleString()}</p>}
                      </td>
                      <td className="px-4 py-4 hidden sm:table-cell">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-lg bg-brand-100 text-brand-700 flex items-center justify-center text-xs font-bold flex-shrink-0">
                            {(a.deliveryPersonId?.name || "?")[0]?.toUpperCase()}
                          </div>
                          <div>
                            <p className="text-sm font-medium text-ink-800">{a.deliveryPersonId?.name || "—"}</p>
                            {a.deliveryPersonId?.phone && <p className="text-xs text-ink-400">{a.deliveryPersonId.phone}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${STATUS_STYLE[a.status] || "bg-ink-50 text-ink-600 border-ink-200"}`}>
                          {a.status?.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-ink-400 text-xs hidden md:table-cell">
                        {a.updatedAt ? new Date(a.updatedAt).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" }) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pagination page={assignPage} totalPages={Math.ceil(assignments.length / PAGE_SIZE)} total={assignments.length} onPageChange={setAssignPage} />
            </div>
          )}
        </div>
      )}

      {/* ── Reject Modal ────────────────────────────────────────────────── */}
      {rejectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="card w-full max-w-md p-6 shadow-2xl">
            <h3 className="text-lg font-display font-bold text-ink-900 mb-1">Reject Request</h3>
            <p className="text-sm text-ink-500 mb-4">
              Rejecting <strong>{rejectModal.name}</strong>'s request to join <strong>{rejectModal.shopName}</strong>. They will need to re-apply.
            </p>
            <label className="block text-xs font-semibold text-ink-600 mb-1.5">Reason (optional)</label>
            <textarea
              rows={3}
              value={rejectNote}
              onChange={e => setRejectNote(e.target.value)}
              placeholder="e.g. Incomplete documentation, background check failed..."
              className="input-base w-full resize-none mb-4"
            />
            <div className="flex gap-3">
              <button
                onClick={() => { setRejectModal(null); setRejectNote(""); }}
                className="flex-1 px-4 py-2 rounded-xl border border-ink-200 text-sm font-semibold text-ink-600 hover:bg-ink-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleReject}
                disabled={actionLoading === rejectModal.requestId}
                className="flex-1 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition-colors disabled:opacity-50"
              >
                {actionLoading === rejectModal.requestId ? "Rejecting..." : "Confirm Reject"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};