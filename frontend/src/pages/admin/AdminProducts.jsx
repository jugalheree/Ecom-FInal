import { useEffect, useState } from "react";
import { adminAPI } from "../../services/apis/index";
import { useToastStore } from "../../store/toastStore";
import { ReasonModal } from "../../components/ui/ConfirmModal";
import Pagination from "../../components/ui/Pagination";

const PAGE_SIZE = 15;

// ── Product Detail Modal ───────────────────────────────────────────────────
function ProductDetailModal({ productId, onClose }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeImg, setActiveImg] = useState(0);
  const showToast = useToastStore((s) => s.showToast);

  useEffect(() => {
    adminAPI.getProductDetails(productId)
      .then((r) => setData(r.data?.data?.product))
      .catch(() => showToast({ message: "Failed to load product details", type: "error" }))
      .finally(() => setLoading(false));
  }, [productId]);

  if (loading) return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-2xl p-8 w-full max-w-3xl mx-4">
        <div className="space-y-3">{[1,2,3,4].map(i => <div key={i} className="skeleton h-8 rounded-xl" />)}</div>
      </div>
    </div>
  );
  if (!data) return null;

  const p = data;
  const images = p.images || [];
  const vendor = p.vendorId || {};
  const vendorUser = vendor.userId || {};

  const statusColor =
    p.approvalStatus === "APPROVED" ? "bg-green-50 text-green-700 border-green-200" :
    p.approvalStatus === "REJECTED" ? "bg-red-50 text-red-700 border-red-200" :
    "bg-amber-50 text-amber-700 border-amber-200";

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto shadow-2xl" onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-ink-100 sticky top-0 bg-white z-10">
          <div>
            <h2 className="text-xl font-display font-bold text-ink-900">{p.title || p.name || "—"}</h2>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-xs text-ink-500">{p.categoryId?.name || "—"}</span>
              <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${statusColor}`}>{p.approvalStatus}</span>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-ink-50 text-ink-400 hover:text-ink-700 transition-colors">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>

        <div className="p-6 space-y-7">

          {/* ── Product Images ── */}
          {images.length > 0 ? (
            <div>
              <h3 className="text-sm font-bold text-ink-700 uppercase tracking-wider mb-3">Product Images ({images.length})</h3>
              <div className="rounded-2xl overflow-hidden bg-sand-50 border border-ink-100 mb-3" style={{ height: 260 }}>
                <img
                  src={images[activeImg]?.imageUrl}
                  alt={`Product image ${activeImg + 1}`}
                  className="w-full h-full object-contain"
                  onError={e => { e.target.src = ""; e.target.style.display = "none"; }}
                />
              </div>
              {images.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {images.map((img, i) => (
                    <button
                      key={i}
                      onClick={() => setActiveImg(i)}
                      className={`w-16 h-16 rounded-xl overflow-hidden flex-shrink-0 border-2 transition-colors ${i === activeImg ? "border-brand-500" : "border-ink-200 hover:border-ink-400"}`}
                    >
                      <img src={img.imageUrl} alt="" className="w-full h-full object-cover"
                        onError={e => { e.target.src = ""; }} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl bg-sand-50 border border-ink-100 flex items-center justify-center h-36">
              <p className="text-ink-400 text-sm">No images uploaded for this product</p>
            </div>
          )}

          {/* ── Core Details ── */}
          <div>
            <h3 className="text-sm font-bold text-ink-700 uppercase tracking-wider mb-3">Product Details</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {[
                { label: "Price",          value: `₹${p.price?.toLocaleString() || "—"}` },
                { label: "Stock",          value: p.stock ?? "—" },
                { label: "SKU",            value: p.sku || "—" },
                { label: "Sale Type",      value: p.saleType || "—" },
                { label: "Min Order Qty",  value: p.minOrderQty ?? "1" },
                { label: "GST Required",   value: p.gstRequired ? "Yes" : "No" },
                { label: "Delivery (Days)",value: p.minDeliveryDays && p.maxDeliveryDays ? `${p.minDeliveryDays}–${p.maxDeliveryDays}` : "—" },
                { label: "AI Score",       value: p.aiScore ? `${p.aiScore}/5` : "—" },
                { label: "Created",        value: p.createdAt ? new Date(p.createdAt).toLocaleDateString("en-IN") : "—" },
              ].map(({ label, value }) => (
                <div key={label} className="bg-sand-50 rounded-xl p-3">
                  <p className="text-xs text-ink-400 font-medium mb-0.5">{label}</p>
                  <p className="text-sm font-semibold text-ink-900">{value}</p>
                </div>
              ))}
            </div>
          </div>

          {/* ── Description ── */}
          {p.description && (
            <div>
              <h3 className="text-sm font-bold text-ink-700 uppercase tracking-wider mb-2">Description</h3>
              <p className="text-sm text-ink-600 bg-sand-50 rounded-xl p-4 leading-relaxed">{p.description}</p>
            </div>
          )}

          {/* ── Admin Remark ── */}
          {p.adminRemark && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-xl">
              <p className="text-xs text-red-700 font-bold mb-1">Admin Remark</p>
              <p className="text-sm text-red-800">{p.adminRemark}</p>
            </div>
          )}

          {/* ── Attributes ── */}
          {p.attributes?.length > 0 && (
            <div>
              <h3 className="text-sm font-bold text-ink-700 uppercase tracking-wider mb-3">Attributes</h3>
              <div className="flex flex-wrap gap-2">
                {p.attributes.map((attr, i) => (
                  <div key={i} className="flex items-center gap-1.5 bg-white border border-ink-200 rounded-xl px-3 py-1.5">
                    <span className="text-xs font-semibold text-ink-700">{attr.code || attr.label}:</span>
                    <span className="text-xs text-ink-500">{attr.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── Vendor Details ── */}
          <div>
            <h3 className="text-sm font-bold text-ink-700 uppercase tracking-wider mb-3">Vendor Details</h3>
            <div className="rounded-2xl border border-ink-200 overflow-hidden">
              <div className="bg-sand-50 px-5 py-4 flex items-center gap-3 border-b border-ink-100">
                <div className="w-10 h-10 rounded-xl bg-brand-100 flex items-center justify-center text-xl flex-shrink-0">🏪</div>
                <div>
                  <p className="font-bold text-ink-900">{vendor.shopName || "—"}</p>
                  <p className="text-xs text-ink-500">{vendor.businessType || "—"} · {vendor.vendorType || "—"}</p>
                </div>
                {vendor.approvalStatus && (
                  <span className={`ml-auto text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                    vendor.approvalStatus === "APPROVED" ? "bg-green-50 text-green-700 border-green-200" :
                    vendor.approvalStatus === "REJECTED" ? "bg-red-50 text-red-700 border-red-200" :
                    "bg-amber-50 text-amber-700 border-amber-200"
                  }`}>{vendor.approvalStatus}</span>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-4">
                {[
                  { label: "Owner Name",  value: vendorUser.name || vendor.orgOwnerName || "—" },
                  { label: "Email",       value: vendorUser.email || "—" },
                  { label: "Phone",       value: vendorUser.phone || vendor.orgOwnerPhone || "—" },
                  { label: "PAN",         value: vendor.panNumber || "—" },
                  { label: "GST",         value: vendor.gstNumber || "Not registered" },
                ].map(({ label, value }) => (
                  <div key={label} className="bg-sand-50 rounded-xl p-3">
                    <p className="text-xs text-ink-400 font-medium mb-0.5">{label}</p>
                    <p className="text-sm font-semibold text-ink-900 break-all">{value}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}

// ── Main Component ──────────────────────────────────────────────────────────
export default function AdminProducts() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState({});
  const [rejectModal, setRejectModal] = useState(null);
  const [selectedProductId, setSelectedProductId] = useState(null);
  const [page, setPage] = useState(1);
  const showToast = useToastStore((s) => s.showToast);

  const load = () => {
    setLoading(true);
    adminAPI.getPendingProducts()
      .then((r) => setProducts(r.data?.data?.products || []))
      .catch(() => showToast({ message: "Failed to load products", type: "error" }))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const approve = async (id) => {
    setActing((s) => ({ ...s, [id]: "approving" }));
    try {
      await adminAPI.approveProduct(id);
      setProducts((p) => p.filter((x) => x._id !== id));
      showToast({ message: "Product approved!", type: "success" });
    } catch (err) {
      showToast({ message: err?.message || "Failed to approve", type: "error" });
    } finally { setActing((s) => ({ ...s, [id]: null })); }
  };

  const reject = async (id, adminRemark) => {
    setRejectModal(null);
    setActing((s) => ({ ...s, [id]: "rejecting" }));
    try {
      await adminAPI.rejectProduct(id, { adminRemark });
      setProducts((p) => p.filter((x) => x._id !== id));
      showToast({ message: "Product rejected", type: "info" });
    } catch (err) {
      showToast({ message: err?.message || "Failed to reject", type: "error" });
    } finally { setActing((s) => ({ ...s, [id]: null })); }
  };

  return (
    <div className="min-h-screen bg-sand-50 p-6">
      <ReasonModal
        open={!!rejectModal}
        title="Reject Product"
        subtitle="Please provide a reason for rejection. The vendor will be notified."
        placeholder="e.g. Missing product images, incorrect category, prohibited item..."
        onConfirm={(reason) => reject(rejectModal, reason)}
        onCancel={() => setRejectModal(null)}
      />
      <div className="mb-6">
        <p className="section-label">Admin</p>
        <h1 className="text-2xl font-display font-bold text-ink-900 mt-1">Pending Products</h1>
        <p className="text-ink-400 text-sm mt-0.5">{products.length} product{products.length !== 1 ? "s" : ""} awaiting review · click any row to view details</p>
      </div>

      {loading ? (
        <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="card p-5"><div className="skeleton h-12 rounded-xl" /></div>)}</div>
      ) : products.length === 0 ? (
        <div className="card p-16 text-center">
          <div className="text-5xl mb-4">✅</div>
          <h3 className="font-display font-bold text-ink-900 text-lg">No pending products</h3>
          <p className="text-ink-500 text-sm mt-2">All products have been reviewed.</p>
        </div>
      ) : (
        <>
          <div className="card overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-sand-50 border-b border-ink-100">
                <tr>
                  <th className="text-left px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400">Product</th>
                  <th className="text-left px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400 hidden sm:table-cell">Vendor</th>
                  <th className="text-left px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400 hidden md:table-cell">Category</th>
                  <th className="text-left px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400">Price</th>
                  <th className="text-left px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400 hidden lg:table-cell">AI Score</th>
                  <th className="text-left px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-ink-400 hidden md:table-cell">Stock</th>
                  <th className="px-4 py-3.5"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {products.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((p) => {
                  const isActing = acting[p._id];
                  const aiScore = p.aiScore || 0;
                  const ratingScore = p.ratingScore || 0;
                  const totalScore = aiScore + ratingScore;
                  const scoreColor = totalScore >= 4 ? "#10b981" : totalScore >= 2.5 ? "#f59e0b" : "#ef4444";
                  return (
                    <tr key={p._id} onClick={() => setSelectedProductId(p._id)}
                      className="hover:bg-sand-50 transition-colors cursor-pointer">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-sand-100 flex items-center justify-center text-lg flex-shrink-0">📦</div>
                          <div>
                            <p className="font-semibold text-ink-900 line-clamp-1">{p.title || p.name || "—"}</p>
                            {p.adminRemark && <p className="text-xs text-danger-500 mt-0.5">Remark: {p.adminRemark}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4 text-ink-500 hidden sm:table-cell">{p.vendorId?.shopName || "—"}</td>
                      <td className="px-4 py-4 text-ink-500 hidden md:table-cell">{p.categoryId?.name || "—"}</td>
                      <td className="px-4 py-4 font-bold text-ink-900">₹{p.price?.toLocaleString()}</td>
                      <td className="px-4 py-4 hidden lg:table-cell">
                        <div className="space-y-1 min-w-[120px]">
                          <div className="flex justify-between text-[10px] text-ink-400">
                            <span>Total</span>
                            <span className="font-bold" style={{ color: scoreColor }}>{totalScore.toFixed(1)}/5</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-ink-100 overflow-hidden">
                            <div className="h-full rounded-full" style={{ width: `${(totalScore / 5) * 100}%`, background: scoreColor }} />
                          </div>
                          <div className="flex gap-1 text-[9px]">
                            <span className="text-purple-600">🤖 {aiScore.toFixed(1)}</span>
                            <span className="text-ink-300">+</span>
                            <span className="text-amber-600">⭐ {ratingScore.toFixed(1)}</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4 text-ink-500 hidden md:table-cell">{p.stock ?? "—"}</td>
                      <td className="px-4 py-4" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center gap-2 justify-end">
                          <button onClick={() => approve(p._id)} disabled={!!isActing} className="btn-primary text-xs py-1.5 px-3">
                            {isActing === "approving" ? "Approving..." : "Approve"}
                          </button>
                          <button onClick={() => setRejectModal(p._id)} disabled={!!isActing}
                            className="btn-outline border-danger-200 text-danger-600 hover:bg-red-50 text-xs py-1.5 px-3">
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
          <Pagination page={page} totalPages={Math.ceil(products.length / PAGE_SIZE)} total={products.length} onPageChange={setPage} />
        </>
      )}

      {selectedProductId && (
        <ProductDetailModal productId={selectedProductId} onClose={() => setSelectedProductId(null)} />
      )}
    </div>
  );
};