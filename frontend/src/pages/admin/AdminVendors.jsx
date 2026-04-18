import { useEffect, useState, useCallback } from "react";
import { adminAPI } from "../../services/apis/index";
import { useToastStore } from "../../store/toastStore";
import { ReasonModal } from "../../components/ui/ConfirmModal";

/* ── Document label badge ─────────────────────────────────────────────── */
const DOC_LABELS = {
  aadhaar:    { label: "Aadhaar Card", icon: "🪪", color: "bg-blue-50 text-blue-700 border-blue-200" },
  pan:        { label: "PAN Card",     icon: "💳", color: "bg-purple-50 text-purple-700 border-purple-200" },
  shopLicence:{ label: "Shop Licence", icon: "🏪", color: "bg-green-50 text-green-700 border-green-200" },
  other:      { label: "Document",     icon: "📄", color: "bg-ink-50 text-ink-600 border-ink-200" },
};

/* ── Pending Vendor Detail Modal ─────────────────────────────────────── */
function PendingVendorModal({ vendor, onClose, onApprove, onReject, isActing }) {
  const [lightbox, setLightbox] = useState(null); // URL of image being viewed full-screen

  const docMeta = vendor.docMeta || [];
  // Build combined list: structured docMeta preferred, fall back to flat documents array
  const documents = docMeta.length > 0
    ? docMeta
    : (vendor.documents || []).map((url) => ({ url, label: "other" }));

  return (
    <>
      {/* Lightbox */}
      {lightbox && (
        <div className="fixed inset-0 z-[60] bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}>
          <img src={lightbox} alt="Document" className="max-w-full max-h-full rounded-xl shadow-2xl" />
          <button onClick={() => setLightbox(null)}
            className="absolute top-4 right-4 text-white bg-white/20 rounded-full w-10 h-10 flex items-center justify-center text-xl hover:bg-white/30">✕</button>
        </div>
      )}

      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
        onClick={onClose}>
        <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-2xl"
          onClick={(e) => e.stopPropagation()}>

          {/* Header */}
          <div className="flex items-center justify-between px-6 py-5 border-b border-ink-100 sticky top-0 bg-white z-10">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-white flex items-center justify-center text-xl font-bold">
                {vendor.shopName?.[0]?.toUpperCase() || "V"}
              </div>
              <div>
                <h2 className="text-lg font-display font-bold text-ink-900">{vendor.shopName || "—"}</h2>
                <p className="text-sm text-ink-500">{vendor.businessType} · Applied {vendor.createdAt ? new Date(vendor.createdAt).toLocaleDateString("en-IN", { day:"numeric", month:"short", year:"numeric" }) : "—"}</p>
              </div>
            </div>
            <button onClick={onClose} className="p-2 rounded-xl hover:bg-ink-50 text-ink-400 hover:text-ink-700 transition-colors">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
              </svg>
            </button>
          </div>

          <div className="p-6 space-y-6">

            {/* Owner info */}
            <section>
              <h3 className="text-xs font-bold uppercase tracking-widest text-ink-400 mb-3">Owner Details</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {[
                  { label: "Name",  value: vendor.name  || "—" },
                  { label: "Email", value: vendor.email || "—" },
                  { label: "Phone", value: vendor.phone || "—" },
                ].map(({ label, value }) => (
                  <div key={label} className="bg-sand-50 rounded-xl p-3">
                    <p className="text-xs text-ink-400 font-medium mb-0.5">{label}</p>
                    <p className="text-sm font-semibold text-ink-900 break-all">{value}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* Business info */}
            <section>
              <h3 className="text-xs font-bold uppercase tracking-widest text-ink-400 mb-3">Business Info</h3>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: "PAN Number",     value: vendor.panNumber  || "—" },
                  { label: "GST Number",     value: vendor.gstNumber  || "—" },
                  { label: "Business Type",  value: vendor.businessType || "—" },
                  { label: "Vendor Score",   value: `${vendor.vendorScore ?? 100}/100` },
                ].map(({ label, value }) => (
                  <div key={label} className="bg-sand-50 rounded-xl p-3">
                    <p className="text-xs text-ink-400 font-medium mb-0.5">{label}</p>
                    <p className="text-sm font-semibold text-ink-900">{value}</p>
                  </div>
                ))}
              </div>

              {/* Shop location */}
              {vendor.shopLocation?.lat && (
                <div className="mt-3 flex items-center gap-2 bg-blue-50 border border-blue-200 rounded-xl px-4 py-2.5">
                  <span className="text-blue-500">📍</span>
                  <div>
                    <p className="text-xs font-bold text-blue-700">Location Pinned on Map</p>
                    <p className="text-xs text-blue-600 font-mono">
                      {vendor.shopLocation.lat.toFixed(6)}, {vendor.shopLocation.lng.toFixed(6)}
                    </p>
                  </div>
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${vendor.shopLocation.lat}&mlon=${vendor.shopLocation.lng}#map=17/${vendor.shopLocation.lat}/${vendor.shopLocation.lng}`}
                    target="_blank" rel="noopener noreferrer"
                    className="ml-auto text-xs text-blue-600 underline font-semibold hover:text-blue-800">
                    View on Map ↗
                  </a>
                </div>
              )}
            </section>

            {/* Documents */}
            <section>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold uppercase tracking-widest text-ink-400">
                  Verification Documents
                </h3>
                <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${
                  documents.length === 0 ? "bg-red-50 text-red-700 border-red-200" :
                  documents.some(d => d.label === "aadhaar") && documents.some(d => d.label === "pan")
                    ? "bg-green-50 text-green-700 border-green-200"
                    : "bg-amber-50 text-amber-700 border-amber-200"
                }`}>
                  {documents.length === 0 ? "No docs uploaded" : `${documents.length} doc${documents.length !== 1 ? "s" : ""} uploaded`}
                </span>
              </div>

              {documents.length === 0 ? (
                <div className="text-center py-8 bg-red-50 border-2 border-dashed border-red-200 rounded-2xl">
                  <div className="text-3xl mb-2">📄</div>
                  <p className="text-sm font-semibold text-red-700">No documents uploaded</p>
                  <p className="text-xs text-red-500 mt-1">The vendor has not submitted any documents yet.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {documents.map((doc, idx) => {
                    const meta = DOC_LABELS[doc.label] || DOC_LABELS.other;
                    const url = doc.url || doc;
                    // Extract a readable filename from the URL
                    const rawName = url ? url.split("/").pop()?.split("?")[0] : "";
                    const fileName = rawName
                      ? decodeURIComponent(rawName).replace(/^[a-f0-9-]{20,}_/i, "")
                      : `Document ${idx + 1}`;
                    return (
                      <div key={idx} className="flex items-center gap-3 bg-sand-50 rounded-xl px-4 py-3 border border-ink-200 hover:border-ink-400 transition-colors">
                        <span className="text-2xl flex-shrink-0">{meta.icon}</span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-ink-900">{meta.label}</p>
                          <p className="text-xs text-ink-400 truncate" title={fileName}>{fileName}</p>
                        </div>
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={e => e.stopPropagation()}
                          className="flex-shrink-0 flex items-center gap-1.5 text-xs font-semibold text-brand-600 hover:text-brand-800 bg-white border border-brand-200 hover:border-brand-400 px-3 py-1.5 rounded-lg transition-colors"
                        >
                          View ↗
                        </a>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Required docs check */}
              <div className="mt-3 flex flex-wrap gap-2">
                {["aadhaar", "pan", "shopLicence"].map((key) => {
                  const found = documents.some((d) => d.label === key);
                  const m = DOC_LABELS[key];
                  return (
                    <span key={key} className={`text-xs font-semibold px-3 py-1 rounded-full border flex items-center gap-1.5 ${
                      found ? "bg-green-50 text-green-700 border-green-200" :
                      key === "shopLicence" ? "bg-ink-50 text-ink-400 border-ink-200" :
                      "bg-red-50 text-red-700 border-red-200"
                    }`}>
                      {found ? "✓" : key === "shopLicence" ? "○" : "✗"} {m.label}
                      {key === "shopLicence" && !found && <span className="text-ink-400">(optional)</span>}
                    </span>
                  );
                })}
              </div>
            </section>

            {/* Actions */}
            <div className="flex gap-3 pt-2 border-t border-ink-100">
              <button onClick={() => onApprove(vendor.vendorId?.toString() || vendor._id?.toString())}
                disabled={!!isActing}
                className="flex-1 btn-primary py-3 text-sm">
                {isActing === "approving" ? "Approving..." : "✓ Approve Vendor"}
              </button>
              <button onClick={() => onReject(vendor.vendorId?.toString() || vendor._id?.toString())}
                disabled={!!isActing}
                className="flex-1 py-3 rounded-xl border-2 border-red-300 text-red-600 hover:bg-red-50 text-sm font-semibold transition-colors">
                {isActing === "rejecting" ? "Rejecting..." : "✗ Reject"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

/* ── All-vendor Detail Modal (existing, for All Vendors tab) ─────────── */
function VendorDetailModal({ vendorId, onClose }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [lightbox, setLightbox] = useState(null);
  const showToast = useToastStore((s) => s.showToast);

  useEffect(() => {
    adminAPI.getVendorDetails(vendorId)
      .then((r) => setData(r.data?.data))
      .catch(() => showToast({ message: "Failed to load vendor details", type: "error" }))
      .finally(() => setLoading(false));
  }, [vendorId]);

  if (loading) return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-2xl p-8 w-full max-w-2xl mx-4 space-y-3">
        {[1,2,3].map(i => <div key={i} className="skeleton h-8 rounded-xl" />)}
      </div>
    </div>
  );
  if (!data) return null;

  const { vendor, verification, products, recentOrders, stats } = data;
  const user = vendor?.userId;
  const VSTATUS = {
    PENDING:  "bg-amber-50 text-amber-700 border border-amber-200",
    VERIFIED: "bg-green-50 text-green-700 border border-green-200",
    REJECTED: "bg-red-50 text-red-700 border border-red-200",
  };

  const docMeta = verification?.docMeta || [];
  const documents = docMeta.length > 0
    ? docMeta
    : (verification?.documents || []).map((url) => ({ url, label: "other" }));

  return (
    <>
      {lightbox && (
        <div className="fixed inset-0 z-[60] bg-black/90 flex items-center justify-center p-4" onClick={() => setLightbox(null)}>
          <img src={lightbox} alt="Document" className="max-w-full max-h-full rounded-xl shadow-2xl" />
          <button onClick={() => setLightbox(null)} className="absolute top-4 right-4 text-white bg-white/20 rounded-full w-10 h-10 flex items-center justify-center text-xl hover:bg-white/30">✕</button>
        </div>
      )}
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={onClose}>
        <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl" onClick={e => e.stopPropagation()}>
          <div className="flex items-center justify-between p-6 border-b border-ink-100">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-white flex items-center justify-center text-2xl font-bold">
                {vendor.shopName?.[0]?.toUpperCase() || "V"}
              </div>
              <div>
                <h2 className="text-xl font-display font-bold text-ink-900">{vendor.shopName || "—"}</h2>
                <p className="text-sm text-ink-500">{vendor.businessType || "—"}</p>
                <div className="flex items-center gap-2 mt-1 flex-wrap">
                  {verification?.status && (
                    <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${VSTATUS[verification.status] || "bg-ink-50 text-ink-600"}`}>
                      {verification.status}
                    </span>
                  )}
                  {user?.isBlocked && <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-red-50 text-red-700">Blocked</span>}
                </div>
              </div>
            </div>
            <button onClick={onClose} className="p-2 rounded-xl hover:bg-ink-50 text-ink-400 hover:text-ink-700 transition-colors">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>

          <div className="p-6 space-y-6">
            <div>
              <h3 className="text-xs font-bold text-ink-400 uppercase tracking-widest mb-3">Owner Details</h3>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: "Name",   value: user?.name  || "—" },
                  { label: "Email",  value: user?.email || "—" },
                  { label: "Phone",  value: user?.phone || "—" },
                  { label: "Joined", value: vendor.createdAt ? new Date(vendor.createdAt).toLocaleDateString("en-IN") : "—" },
                ].map(({ label, value }) => (
                  <div key={label} className="bg-sand-50 rounded-xl p-3">
                    <p className="text-xs text-ink-400 font-medium mb-0.5">{label}</p>
                    <p className="text-sm font-semibold text-ink-900 truncate">{value}</p>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold text-ink-400 uppercase tracking-widest mb-3">Business Info</h3>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: "GST Number", value: vendor.gstNumber || "—" },
                  { label: "PAN Number", value: vendor.panNumber || "—" },
                ].map(({ label, value }) => (
                  <div key={label} className="bg-sand-50 rounded-xl p-3">
                    <p className="text-xs text-ink-400 font-medium mb-0.5">{label}</p>
                    <p className="text-sm font-semibold text-ink-900">{value}</p>
                  </div>
                ))}
              </div>
              {verification?.adminRemark && (
                <div className="mt-3 p-3 bg-amber-50 border border-amber-200 rounded-xl">
                  <p className="text-xs text-amber-700 font-semibold">Admin Remark:</p>
                  <p className="text-sm text-amber-800 mt-0.5">{verification.adminRemark}</p>
                </div>
              )}
            </div>

            {/* Documents */}
            {documents.length > 0 && (
              <div>
                <h3 className="text-xs font-bold text-ink-400 uppercase tracking-widest mb-3">Documents ({documents.length})</h3>
                <div className="space-y-2">
                  {documents.map((doc, idx) => {
                    const meta = DOC_LABELS[doc.label] || DOC_LABELS.other;
                    const url = doc.url || doc;
                    const rawName = url ? url.split("/").pop()?.split("?")[0] : "";
                    const fileName = rawName
                      ? decodeURIComponent(rawName).replace(/^[a-f0-9-]{20,}_/i, "")
                      : `Document ${idx + 1}`;
                    return (
                      <div key={idx} className="flex items-center gap-3 bg-sand-50 rounded-xl px-4 py-3 border border-ink-200 hover:border-ink-400 transition-colors">
                        <span className="text-2xl flex-shrink-0">{meta.icon}</span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-ink-900">{meta.label}</p>
                          <p className="text-xs text-ink-400 truncate" title={fileName}>{fileName}</p>
                        </div>
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-shrink-0 flex items-center gap-1.5 text-xs font-semibold text-brand-600 hover:text-brand-800 bg-white border border-brand-200 hover:border-brand-400 px-3 py-1.5 rounded-lg transition-colors"
                        >
                          View ↗
                        </a>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <h3 className="text-xs font-bold text-ink-400 uppercase tracking-widest mb-3">Performance</h3>
              <div className="grid grid-cols-3 gap-3">
                <div className="card p-4 text-center"><p className="text-2xl font-display font-bold text-ink-900">{stats?.totalProducts ?? 0}</p><p className="text-xs text-ink-400 mt-0.5">Products</p></div>
                <div className="card p-4 text-center"><p className="text-2xl font-display font-bold text-ink-900">{stats?.totalOrders ?? 0}</p><p className="text-xs text-ink-400 mt-0.5">Orders</p></div>
                <div className="card p-4 text-center"><p className="text-xl font-display font-bold text-ink-900">₹{(stats?.totalRevenue ?? 0).toLocaleString()}</p><p className="text-xs text-ink-400 mt-0.5">Revenue</p></div>
              </div>
            </div>

            {products?.length > 0 && (
              <div>
                <h3 className="text-xs font-bold text-ink-400 uppercase tracking-widest mb-3">Recent Products</h3>
                <div className="space-y-2">
                  {products.slice(0, 5).map((p) => (
                    <div key={p._id} className="flex items-center justify-between text-sm bg-sand-50 rounded-xl px-4 py-2.5">
                      <span className="text-ink-800 font-medium truncate flex-1">{p.title}</span>
                      <span className="text-ink-500 ml-3">₹{p.price?.toLocaleString()}</span>
                      <span className={`ml-3 text-xs font-semibold px-2 py-0.5 rounded-full ${
                        p.approvalStatus === "APPROVED" ? "bg-green-50 text-green-700" :
                        p.approvalStatus === "REJECTED" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700"
                      }`}>{p.approvalStatus}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

/* ── Main Component ─────────────────────────────────────────────────────── */
export default function AdminVendors() {
  const [tab, setTab] = useState("pending");
  const [pendingVendors, setPendingVendors] = useState([]);
  const [allVendors, setAllVendors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState({});
  const [rejectModal, setRejectModal] = useState(null);       // vendorId to reject
  const [pendingDetail, setPendingDetail] = useState(null);   // full pending vendor object
  const [selectedVendorId, setSelectedVendorId] = useState(null); // for All tab
  const [search, setSearch] = useState("");
  const [allPage, setAllPage] = useState(1);
  const [allTotalPages, setAllTotalPages] = useState(1);
  const [allTotal, setAllTotal] = useState(0);
  const showToast = useToastStore((s) => s.showToast);

  const loadPending = useCallback(() => {
    setLoading(true);
    adminAPI.getPendingVendors()
      .then((r) => {
        const d = r.data?.data;
        setPendingVendors(Array.isArray(d) ? d : d?.vendors || []);
      })
      .catch(() => showToast({ message: "Failed to load vendors", type: "error" }))
      .finally(() => setLoading(false));
  }, []);

  const loadAll = useCallback(() => {
    setLoading(true);
    const params = { page: allPage, limit: 20 };
    if (search) params.search = search;
    adminAPI.getAllVendors(params)
      .then((r) => {
        setAllVendors(r.data?.data?.vendors || []);
        setAllTotalPages(r.data?.data?.pagination?.totalPages || 1);
        setAllTotal(r.data?.data?.pagination?.total || 0);
      })
      .catch(() => showToast({ message: "Failed to load vendors", type: "error" }))
      .finally(() => setLoading(false));
  }, [allPage, search]);

  useEffect(() => {
    if (tab === "pending") loadPending();
    else loadAll();
  }, [tab, loadPending, loadAll]);

  const approve = async (vendorId) => {
    setActing((s) => ({ ...s, [vendorId]: "approving" }));
    try {
      await adminAPI.approveVendor(vendorId);
      setPendingVendors((v) => v.filter((x) => x.vendorId?.toString() !== vendorId && x._id?.toString() !== vendorId));
      setPendingDetail(null);
      showToast({ message: "Vendor approved! ✓", type: "success" });
    } catch (err) {
      showToast({ message: err?.message || "Failed to approve vendor", type: "error" });
    } finally { setActing((s) => ({ ...s, [vendorId]: null })); }
  };

  const reject = async (vendorId, adminRemark) => {
    setRejectModal(null);
    setActing((s) => ({ ...s, [vendorId]: "rejecting" }));
    try {
      await adminAPI.rejectVendor(vendorId, { adminRemark });
      setPendingVendors((v) => v.filter((x) => x.vendorId?.toString() !== vendorId && x._id?.toString() !== vendorId));
      setPendingDetail(null);
      showToast({ message: "Vendor rejected", type: "info" });
    } catch (err) {
      showToast({ message: err?.message || "Failed to reject vendor", type: "error" });
    } finally { setActing((s) => ({ ...s, [vendorId]: null })); }
  };

  return (
    <div className="min-h-screen bg-sand-50 p-6">
      <ReasonModal
        open={!!rejectModal}
        title="Reject Vendor"
        subtitle="Please provide a reason. The vendor will be notified."
        placeholder="e.g. Incomplete documents, invalid GST number, policy violation..."
        onConfirm={(reason) => reject(rejectModal, reason)}
        onCancel={() => setRejectModal(null)}
      />

      {/* Pending vendor detail — full-featured modal */}
      {pendingDetail && (
        <PendingVendorModal
          vendor={pendingDetail}
          onClose={() => setPendingDetail(null)}
          onApprove={(id) => approve(id)}
          onReject={(id) => { setPendingDetail(null); setRejectModal(id); }}
          isActing={acting[pendingDetail.vendorId?.toString() || pendingDetail._id?.toString()]}
        />
      )}

      {/* All vendor detail modal */}
      {selectedVendorId && (
        <VendorDetailModal vendorId={selectedVendorId} onClose={() => setSelectedVendorId(null)} />
      )}

      <div className="mb-6">
        <p className="section-label">Admin</p>
        <h1 className="text-2xl font-display font-bold text-ink-900 mt-1">Vendors</h1>
        <p className="text-ink-400 text-sm mt-0.5">
          {tab === "pending" ? `${pendingVendors.length} awaiting approval` : `${allTotal} vendors total`}
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-5">
        {[["pending", "Pending Approval"], ["all", "All Vendors"]].map(([t, label]) => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
              tab === t ? "bg-ink-900 text-white" : "bg-white border border-ink-200 text-ink-600 hover:border-ink-400"
            }`}>
            {label}
            {t === "pending" && pendingVendors.length > 0 && (
              <span className="ml-2 bg-red-500 text-white text-xs px-1.5 py-0.5 rounded-full">{pendingVendors.length}</span>
            )}
          </button>
        ))}
      </div>

      {tab === "all" && (
        <div className="flex gap-3 mb-5">
          <input value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => e.key === "Enter" && loadAll()}
            placeholder="Search shop name..." className="flex-1 px-4 py-2 rounded-xl border-2 border-ink-200 bg-white text-sm text-ink-900 focus:outline-none focus:border-brand-400" />
          <button onClick={loadAll} className="btn-primary px-4 py-2 text-sm">Search</button>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="card p-5"><div className="skeleton h-12 rounded-xl" /></div>)}</div>
      ) : tab === "pending" ? (
        pendingVendors.length === 0 ? (
          <div className="card p-16 text-center">
            <div className="text-5xl mb-4">✅</div>
            <h3 className="font-display font-bold text-ink-900 text-lg">All caught up!</h3>
            <p className="text-ink-500 text-sm mt-2">No vendors pending approval.</p>
          </div>
        ) : (
          <div className="card overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-sand-50 border-b border-ink-100">
                <tr>
                  <th className="text-left px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400">Shop / Business</th>
                  <th className="text-left px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400 hidden sm:table-cell">Owner</th>
                  <th className="text-left px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400 hidden md:table-cell">Docs</th>
                  <th className="text-left px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400 hidden lg:table-cell">Applied</th>
                  <th className="px-4 py-3.5"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {pendingVendors.map((v) => {
                  const actionId = v.vendorId?.toString() || v._id?.toString();
                  const isActing = acting[actionId];
                  const docCount = (v.docMeta || v.documents || []).length;
                  const hasAadhaar = (v.docMeta || []).some(d => d.label === "aadhaar");
                  const hasPan = (v.docMeta || []).some(d => d.label === "pan");
                  return (
                    <tr key={v._id} onClick={() => setPendingDetail(v)}
                      className="hover:bg-brand-50 transition-colors cursor-pointer group">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-white flex items-center justify-center font-bold text-sm flex-shrink-0">
                            {v.shopName?.[0]?.toUpperCase() || "V"}
                          </div>
                          <div>
                            <p className="font-semibold text-ink-900 group-hover:text-brand-700 transition-colors">{v.shopName || "—"}</p>
                            <p className="text-xs text-ink-400 mt-0.5">{v.businessType || "—"}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4 hidden sm:table-cell">
                        <p className="text-ink-700 font-medium">{v.name || "—"}</p>
                        <p className="text-xs text-ink-400">{v.email || v.phone || "—"}</p>
                      </td>
                      <td className="px-4 py-4 hidden md:table-cell">
                        <div className="flex flex-col gap-1">
                          <span className={`text-xs font-semibold px-2 py-0.5 rounded-full w-fit ${
                            docCount === 0 ? "bg-red-50 text-red-600" :
                            hasAadhaar && hasPan ? "bg-green-50 text-green-700" :
                            "bg-amber-50 text-amber-700"
                          }`}>
                            {docCount === 0 ? "⚠ No docs" : hasAadhaar && hasPan ? `✓ ${docCount} docs` : `⚠ ${docCount} doc${docCount !== 1?"s":""}`}
                          </span>
                          {docCount > 0 && !(hasAadhaar && hasPan) && (
                            <span className="text-[10px] text-amber-600">Missing required docs</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-4 text-ink-400 hidden lg:table-cell text-xs">
                        {v.createdAt ? new Date(v.createdAt).toLocaleDateString("en-IN") : "—"}
                      </td>
                      <td className="px-4 py-4" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center gap-2 justify-end">
                          <button onClick={(e) => { e.stopPropagation(); approve(actionId); }} disabled={!!isActing}
                            className="btn-primary text-xs py-1.5 px-3">
                            {isActing === "approving" ? "Approving..." : "Approve"}
                          </button>
                          <button onClick={(e) => { e.stopPropagation(); setRejectModal(actionId); }} disabled={!!isActing}
                            className="text-xs py-1.5 px-3 rounded-lg border-2 border-red-200 text-red-600 hover:bg-red-50 font-semibold transition-colors">
                            {isActing === "rejecting" ? "Rejecting..." : "Reject"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <>
          {allVendors.length === 0 ? (
            <div className="card p-16 text-center">
              <div className="text-5xl mb-4">🏪</div>
              <p className="font-display font-bold text-ink-900 text-lg">No vendors found</p>
            </div>
          ) : (
            <div className="card overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-sand-50 border-b border-ink-100">
                  <tr>
                    <th className="text-left px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400">Shop</th>
                    <th className="text-left px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400 hidden sm:table-cell">Owner</th>
                    <th className="text-left px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400 hidden md:table-cell">Status</th>
                    <th className="text-left px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400 hidden lg:table-cell">Vendor Score</th>
                    <th className="text-left px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400 hidden lg:table-cell">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {allVendors.map((v) => {
                    const vendorScore = v.vendorScore ?? 100;
                    const vColor = vendorScore >= 80 ? "#10b981" : vendorScore >= 60 ? "#f59e0b" : "#ef4444";
                    return (
                      <tr key={v._id} onClick={() => setSelectedVendorId(v._id?.toString())}
                        className="hover:bg-brand-50 transition-colors cursor-pointer group">
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-white flex items-center justify-center font-bold text-sm flex-shrink-0">
                              {v.shopName?.[0]?.toUpperCase() || "V"}
                            </div>
                            <div>
                              <p className="font-semibold text-ink-900 group-hover:text-brand-700 transition-colors">{v.shopName || "—"}</p>
                              <p className="text-xs text-ink-400">{v.businessType || "—"}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-4 hidden sm:table-cell">
                          <p className="text-ink-700 font-medium">{v.userId?.name || "—"}</p>
                          <p className="text-xs text-ink-400">{v.userId?.email || v.userId?.phone || "—"}</p>
                        </td>
                        <td className="px-4 py-4 hidden md:table-cell">
                          <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${v.userId?.isBlocked ? "bg-red-50 text-red-700" : "bg-green-50 text-green-700"}`}>
                            {v.userId?.isBlocked ? "Blocked" : "Active"}
                          </span>
                        </td>
                        <td className="px-4 py-4 hidden lg:table-cell">
                          <div className="space-y-1 min-w-[100px]">
                            <div className="flex justify-between items-center">
                              <span className="text-sm font-bold" style={{ color: vColor }}>{vendorScore}</span>
                            </div>
                            <div className="h-1.5 rounded-full bg-ink-100 overflow-hidden">
                              <div className="h-full rounded-full transition-all" style={{ width: `${vendorScore}%`, background: vColor }} />
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-4 text-ink-400 hidden lg:table-cell">
                          {v.createdAt ? new Date(v.createdAt).toLocaleDateString("en-IN") : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {allTotalPages > 1 && (
            <div className="flex justify-center items-center gap-2 mt-6">
              <button disabled={allPage <= 1} onClick={() => setAllPage(p => p - 1)} className="btn-outline py-2 px-4 text-sm disabled:opacity-40">← Prev</button>
              <span className="text-sm text-ink-600 font-medium px-3">Page {allPage} of {allTotalPages}</span>
              <button disabled={allPage >= allTotalPages} onClick={() => setAllPage(p => p + 1)} className="btn-outline py-2 px-4 text-sm disabled:opacity-40">Next →</button>
            </div>
          )}
        </>
      )}
    </div>
  );
};