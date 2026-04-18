import { useEffect, useState, useCallback } from "react";
import api from "../../services/api";
import { adminAPI } from "../../services/apis/index";
import { useToastStore } from "../../store/toastStore";
import { SimpleConfirmModal } from "../../components/ui/ConfirmModal";

const ROLE_STYLE = {
  ADMIN:    "bg-amber-50 text-amber-700 border border-amber-200",
  VENDOR:   "bg-brand-50 text-brand-700 border border-brand-200",
  BUYER:    "bg-blue-50 text-blue-700 border border-blue-200",
  EMPLOYEE: "bg-purple-50 text-purple-700 border border-purple-200",
};

const STATUS_STYLE = {
  active:  "bg-green-50 text-green-700",
  blocked: "bg-red-50 text-red-700",
};

function StatCard({ label, value, icon }) {
  return (
    <div className="bg-sand-50 rounded-xl p-3 flex flex-col gap-0.5">
      {icon && <span className="text-lg mb-0.5">{icon}</span>}
      <p className="text-xs text-ink-400 font-medium">{label}</p>
      <p className="text-sm font-bold text-ink-900">{value ?? "—"}</p>
    </div>
  );
}

function Stars({ value = 0, size = 14 }) {
  return (
    <span className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((s) => (
        <svg key={s} width={size} height={size} viewBox="0 0 24 24"
          fill={s <= Math.round(value) ? "#ff7d07" : "#e2e2e8"} stroke="none">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
        </svg>
      ))}
    </span>
  );
}

function SectionHead({ icon, title }) {
  return (
    <h3 className="flex items-center gap-2 text-sm font-bold text-ink-700 mb-3">
      <span>{icon}</span>{title}
    </h3>
  );
}

function BuyerSection({ buyerData }) {
  const { stats, recentOrders = [], ratingsGiven = [], ratingsReceived = [], buyerScore } = buyerData;
  return (
    <div className="space-y-5">
      <div>
        <SectionHead icon="🛍️" title="Buyer Overview" />
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <StatCard label="Total Orders"  value={stats.totalOrders}  icon="📦" />
          <StatCard label="Total Spent"   value={`₹${(stats.totalSpent || 0).toLocaleString()}`} icon="💳" />
          <StatCard label="Delivered"     value={stats.deliveredCount} icon="✅" />
          <StatCard label="Cancelled"     value={stats.cancelledCount} icon="❌" />
          <StatCard label="Returned"      value={stats.returnedCount}  icon="↩️" />
          <StatCard label="Buyer Score"   value={`${buyerScore ?? 100}/100`} icon="⭐" />
        </div>
      </div>
      {recentOrders.length > 0 && (
        <div>
          <SectionHead icon="📋" title="Recent Orders" />
          <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
            {recentOrders.map((o) => (
              <div key={o._id} className="flex items-center justify-between bg-sand-50 rounded-xl px-4 py-2.5 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-ink-800 truncate">#{o.orderNumber || o._id?.slice(-8)?.toUpperCase()}</p>
                  <p className="text-ink-400">{o.items?.length || 0} item(s)</p>
                </div>
                <div className="text-right flex-shrink-0 ml-3">
                  <p className="font-bold text-ink-900">₹{(o.totalAmount || 0).toLocaleString()}</p>
                  <span className="px-2 py-0.5 rounded-full bg-ink-100 text-ink-600 font-medium">{o.orderStatus}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {ratingsGiven.length > 0 && (
        <div>
          <SectionHead icon="✍️" title={`Reviews Given (${ratingsGiven.length})`} />
          <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
            {ratingsGiven.map((r) => (
              <div key={r._id} className="bg-sand-50 rounded-xl px-4 py-2.5 text-xs">
                <div className="flex items-center gap-2 mb-0.5">
                  <Stars value={r.stars} size={12} />
                  <span className="text-ink-400 capitalize">{r.targetType?.toLowerCase()}</span>
                  <span className="ml-auto text-ink-300">{new Date(r.createdAt).toLocaleDateString("en-IN")}</span>
                </div>
                {r.review && <p className="text-ink-600 truncate">{r.review}</p>}
              </div>
            ))}
          </div>
        </div>
      )}
      {ratingsReceived.length > 0 && (
        <div>
          <SectionHead icon="⭐" title={`Reviews Received (${ratingsReceived.length})`} />
          <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
            {ratingsReceived.map((r) => (
              <div key={r._id} className="bg-sand-50 rounded-xl px-4 py-2.5 text-xs">
                <div className="flex items-center gap-2 mb-0.5">
                  <Stars value={r.stars} size={12} />
                  <span className="text-ink-400">{r.reviewerName || "Anonymous"}</span>
                  <span className="ml-auto text-ink-300">{new Date(r.createdAt).toLocaleDateString("en-IN")}</span>
                </div>
                {r.review && <p className="text-ink-600 truncate">{r.review}</p>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function VendorSection({ vendorData }) {
  const { vendorProfile, verification, products, orders, ratings } = vendorData;
  return (
    <div className="space-y-5">
      <div>
        <SectionHead icon="🏪" title="Shop Profile" />
        <div className="grid grid-cols-2 gap-3">
          <StatCard label="Shop Name"     value={vendorProfile.shopName} />
          <StatCard label="Business Type" value={vendorProfile.businessType} />
          <StatCard label="Vendor Type"   value={vendorProfile.vendorType} />
          <StatCard label="GST Number"    value={vendorProfile.gstNumber || "N/A"} />
          <StatCard label="PAN Number"    value={vendorProfile.panNumber} />
          {vendorProfile.orgOwnerName && <StatCard label="Owner Name" value={vendorProfile.orgOwnerName} />}
        </div>
        {verification && (
          <div className="mt-3 flex items-center gap-2">
            <span className="text-xs font-medium text-ink-500">Verification:</span>
            <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
              verification.status === "VERIFIED" ? "bg-green-100 text-green-700"
              : verification.status === "PENDING" ? "bg-amber-100 text-amber-700"
              : "bg-red-100 text-red-700"
            }`}>{verification.status}</span>
            {verification.adminRemark && <span className="text-xs text-ink-400 truncate">— {verification.adminRemark}</span>}
          </div>
        )}
      </div>
      <div>
        <SectionHead icon="📊" title="Sales Overview" />
        <div className="grid grid-cols-3 gap-3">
          <StatCard label="Total Orders"  value={orders.stats.totalOrders}  icon="📦" />
          <StatCard label="Total Revenue" value={`₹${(orders.stats.totalRevenue || 0).toLocaleString()}`} icon="💰" />
          <StatCard label="Delivered Rev" value={`₹${(orders.stats.deliveredRevenue || 0).toLocaleString()}`} icon="✅" />
        </div>
      </div>
      <div>
        <SectionHead icon="⭐" title={`Ratings (${ratings.stats.totalRatings} reviews)`} />
        <div className="flex items-center gap-3 mb-3">
          <Stars value={ratings.stats.avgRating} size={16} />
          <span className="text-sm font-bold text-ink-900">{ratings.stats.avgRating?.toFixed(1) || "0.0"}</span>
          <span className="text-xs text-ink-400">avg rating</span>
        </div>
        {ratings.list.length > 0 && (
          <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
            {ratings.list.map((r) => (
              <div key={r._id} className="bg-sand-50 rounded-xl px-4 py-2.5 text-xs">
                <div className="flex items-center gap-2 mb-0.5">
                  <Stars value={r.stars} size={12} />
                  <span className="text-ink-400">{r.reviewerName || "—"}</span>
                  <span className="ml-auto text-ink-300">{new Date(r.createdAt).toLocaleDateString("en-IN")}</span>
                </div>
                {r.review && <p className="text-ink-600 truncate">{r.review}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
      <div>
        <SectionHead icon="🗂️" title={`Products (${products.totalCount} total)`} />
        {products.byCategory.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-3">
            {products.byCategory.map((c) => (
              <span key={c._id} className="text-xs px-2.5 py-1 rounded-full bg-brand-50 text-brand-700 border border-brand-200 font-medium">
                {c._id || "Uncategorised"} ({c.count})
              </span>
            ))}
          </div>
        )}
        <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
          {products.list.map((p) => (
            <div key={p._id} className="flex items-center justify-between bg-sand-50 rounded-xl px-4 py-2.5 text-xs">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-ink-800 truncate">{p.title}</p>
                <p className="text-ink-400">{p.categoryId?.name || "—"}</p>
              </div>
              <div className="text-right flex-shrink-0 ml-3">
                <p className="font-bold text-ink-900">₹{(p.price || 0).toLocaleString()}</p>
                <span className={`px-1.5 py-0.5 rounded-full font-medium ${
                  p.approvalStatus === "APPROVED" ? "bg-green-100 text-green-700"
                  : p.approvalStatus === "PENDING" ? "bg-amber-100 text-amber-700"
                  : "bg-red-100 text-red-700"
                }`}>{p.approvalStatus}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
      {orders.recent.length > 0 && (
        <div>
          <SectionHead icon="🧾" title="Recent Orders (as Vendor)" />
          <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
            {orders.recent.map((o) => (
              <div key={o._id} className="flex items-center justify-between bg-sand-50 rounded-xl px-4 py-2.5 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-ink-800">#{o.orderNumber || o._id?.slice(-8)?.toUpperCase()}</p>
                  <p className="text-ink-400">{o.buyerId?.name || "—"}</p>
                </div>
                <div className="text-right flex-shrink-0 ml-3">
                  <p className="font-bold text-ink-900">₹{(o.totalAmount || 0).toLocaleString()}</p>
                  <span className="px-2 py-0.5 rounded-full bg-ink-100 text-ink-600 font-medium">{o.orderStatus}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function DeliverySection({ deliveryData }) {
  const { stats, statusBreakdown = [], recentAssignments = [] } = deliveryData;
  const statusColor = (s) => {
    if (s === "DELIVERED") return "bg-green-100 text-green-700";
    if (s === "FAILED")    return "bg-red-100 text-red-700";
    if (s === "ASSIGNED" || s === "ACCEPTED") return "bg-amber-100 text-amber-700";
    return "bg-ink-100 text-ink-600";
  };
  return (
    <div className="space-y-5">
      <div>
        <SectionHead icon="🚴" title="Delivery Overview" />
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <StatCard label="Total Assigned"  value={stats.totalAssigned}  icon="📋" />
          <StatCard label="Delivered"        value={stats.totalDelivered}  icon="✅" />
          <StatCard label="Failed"           value={stats.totalFailed}     icon="❌" />
          <StatCard label="Pending / Active" value={stats.totalPending}    icon="⏳" />
          <StatCard label="Success Rate"     value={`${stats.successRate}%`} icon="📊" />
        </div>
      </div>
      {statusBreakdown.length > 0 && (
        <div>
          <SectionHead icon="📊" title="Status Breakdown" />
          <div className="flex flex-wrap gap-2">
            {statusBreakdown.map((s) => (
              <span key={s._id} className={`text-xs px-2.5 py-1 rounded-full font-medium ${statusColor(s._id)}`}>
                {s._id} ({s.count})
              </span>
            ))}
          </div>
        </div>
      )}
      {recentAssignments.length > 0 && (
        <div>
          <SectionHead icon="📦" title="Recent Assignments" />
          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {recentAssignments.map((a) => {
              const order = a.orderId;
              return (
                <div key={a._id} className="bg-sand-50 rounded-xl px-4 py-2.5 text-xs">
                  <div className="flex items-center justify-between mb-0.5">
                    <p className="font-semibold text-ink-800">
                      #{order?.orderNumber || order?._id?.slice(-8)?.toUpperCase() || "—"}
                    </p>
                    <span className={`px-2 py-0.5 rounded-full font-medium ${statusColor(a.status)}`}>{a.status}</span>
                  </div>
                  <p className="text-ink-400">Buyer: {order?.buyerId?.name || "—"} · {order?.buyerId?.phone || ""}</p>
                  {a.deliveredAt && <p className="text-ink-400">Delivered: {new Date(a.deliveredAt).toLocaleDateString("en-IN")}</p>}
                  {a.failReason && <p className="text-red-500 mt-0.5">Fail reason: {a.failReason}</p>}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function UserDetailModal({ userId, onClose }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("info");
  const showToast = useToastStore((s) => s.showToast);

  useEffect(() => {
    setLoading(true);
    setData(null);
    adminAPI.getUserDetails(userId)
      .then((r) => {
        const d = r.data?.data;
        if (!d) throw new Error("No data");
        setData(d);
        // Default tab: vendor for VENDOR, delivery for EMPLOYEE, buyer for everyone else
        if (d?.user?.role === "VENDOR")        setActiveTab("vendor");
        else if (d?.user?.role === "EMPLOYEE") setActiveTab("delivery");
        else                                    setActiveTab("buyer");
      })
      .catch(() => showToast({ message: "Failed to load user details", type: "error" }))
      .finally(() => setLoading(false));
  }, [userId, showToast]);

  if (loading) return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-2xl p-8 w-full max-w-2xl mx-4">
        <div className="space-y-3">{[1, 2, 3].map((i) => <div key={i} className="skeleton h-8 rounded-xl" />)}</div>
      </div>
    </div>
  );

  if (!data) return null;
  const { user, addresses = [], buyerData, vendorData, deliveryData } = data;

  const tabs = [
    { key: "info",     label: "Profile",  icon: "👤" },
    { key: "buyer",    label: "Buyer",    icon: "🛍️" },
    ...(vendorData   ? [{ key: "vendor",   label: "Vendor",   icon: "🏪" }] : []),
    ...(deliveryData ? [{ key: "delivery", label: "Delivery", icon: "🚴" }] : []),
  ];

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4"
      onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}>

        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-ink-100 flex-shrink-0">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-brand-400 to-brand-600 text-white flex items-center justify-center text-2xl font-bold">
              {user.name?.[0]?.toUpperCase()}
            </div>
            <div>
              <h2 className="text-xl font-display font-bold text-ink-900">{user.name}</h2>
              <p className="text-sm text-ink-500">{user.email || user.phone}</p>
              <div className="flex items-center gap-2 mt-1 flex-wrap">
                <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${ROLE_STYLE[user.role]}`}>
                  {user.role === "EMPLOYEE" ? "Delivery Boy" : user.role}
                </span>
                <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${user.isBlocked ? STATUS_STYLE.blocked : STATUS_STYLE.active}`}>
                  {user.isBlocked ? "Blocked" : "Active"}
                </span>
                {user.isB2B && (
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">B2B</span>
                )}
              </div>
            </div>
          </div>
          <button onClick={onClose}
            className="p-2 rounded-xl hover:bg-ink-50 text-ink-400 hover:text-ink-700 transition-colors">✕</button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-ink-100 flex-shrink-0 overflow-x-auto">
          {tabs.map((t) => (
            <button key={t.key} onClick={() => setActiveTab(t.key)}
              className={`px-5 py-3 text-sm font-semibold whitespace-nowrap transition-all border-b-2 flex items-center gap-1.5 ${
                activeTab === t.key ? "border-brand-600 text-brand-700" : "border-transparent text-ink-500 hover:text-ink-800"
              }`}>
              <span>{t.icon}</span>{t.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="overflow-y-auto flex-1 p-6 space-y-5">
          {activeTab === "info" && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <StatCard label="Phone"           value={user.phone || "—"} />
                <StatCard label="Email"           value={user.email || "—"} />
                <StatCard label="Joined"          value={user.createdAt ? new Date(user.createdAt).toLocaleDateString("en-IN") : "—"} />
                <StatCard label="Last Login"      value={user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleDateString("en-IN") : "Never"} />
                <StatCard label="Email Verified"  value={user.isEmailVerified ? "Yes ✅" : "No"} />
                <StatCard label="Phone Verified"  value={user.isPhoneVerified ? "Yes ✅" : "No"} />
              </div>
              {addresses.length > 0 && (
                <div>
                  <SectionHead icon="📍" title={`Addresses (${addresses.length})`} />
                  <div className="space-y-2">
                    {addresses.map((a) => (
                      <div key={a._id} className="bg-sand-50 rounded-xl px-4 py-3 text-sm text-ink-600">
                        {[a.buildingNameOrNumber, a.area, a.city, a.state, a.pincode].filter(Boolean).join(", ")}
                        {a.isDefault && <span className="ml-2 text-xs text-brand-600 font-semibold">Default</span>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
          {activeTab === "buyer"    && buyerData    && <BuyerSection buyerData={buyerData} />}
          {activeTab === "vendor"   && vendorData   && <VendorSection vendorData={vendorData} />}
          {activeTab === "delivery" && deliveryData && <DeliverySection deliveryData={deliveryData} />}
        </div>
      </div>
    </div>
  );
}

export default function AdminUsers() {
  const [users, setUsers]           = useState([]);
  const [loading, setLoading]       = useState(true);
  const [search, setSearch]         = useState("");
  const [role, setRole]             = useState("");
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [deleteConfirm, setDeleteConfirm]   = useState(null);
  const [page, setPage]             = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalUsers, setTotalUsers] = useState(0);
  const showToast = useToastStore((s) => s.showToast);

  const load = useCallback(() => {
    setLoading(true);
    const params = { page, limit: 15 };
    if (search) params.search = search;
    if (role)   params.role   = role;
    adminAPI.getAllUsers(params)
      .then((r) => {
        setUsers(r.data?.data?.users || []);
        const pagination = r.data?.data?.pagination || {};
        setTotalPages(pagination.totalPages || 1);
        // Backend returns both "totalUsers" and "total" depending on version — handle both
        setTotalUsers(pagination.totalUsers ?? pagination.total ?? 0);
      })
      .catch(() => showToast({ message: "Failed to load users", type: "error" }))
      .finally(() => setLoading(false));
  }, [page, search, role, showToast]);

  useEffect(() => { load(); }, [load]);

  const handleDelete = (userId, userName) => setDeleteConfirm({ id: userId, name: userName });
  const confirmDelete = async () => {
    const { id } = deleteConfirm;
    setDeleteConfirm(null);
    try {
      await adminAPI.toggleBlockUser(id); // soft-delete via block if no delete endpoint, or:
      await api.delete(`/api/admin/users/${id}`);
      showToast({ message: "User deleted", type: "success" });
      setUsers((prev) => prev.filter((u) => u._id !== id));
      setTotalUsers((t) => t - 1);
    } catch {
      showToast({ message: "Failed to delete user", type: "error" });
    }
  };
  const handleBlock = async (userId, isBlocked, userName) => {
    try {
      await adminAPI.toggleBlockUser(userId);
      showToast({ message: `User ${isBlocked ? "unblocked" : "blocked"}: ${userName}`, type: "success" });
      setUsers((prev) => prev.map((u) => u._id === userId ? { ...u, isBlocked: !u.isBlocked } : u));
    } catch {
      showToast({ message: "Failed to update user", type: "error" });
    }
  };

  return (
    <div className="min-h-screen bg-sand-50 p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <p className="section-label">Admin</p>
          <h1 className="text-2xl font-display font-bold text-ink-900 mt-1">Users</h1>
          <p className="text-ink-400 text-sm mt-0.5">{totalUsers} users total</p>
        </div>
      </div>

      <div className="card p-4 mb-5 flex flex-wrap gap-3 items-center">
        <input className="input-base text-sm flex-1 min-w-[200px]"
          placeholder="Search by name, email or phone…"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        <select className="input-base text-sm w-44" value={role}
          onChange={(e) => { setRole(e.target.value); setPage(1); }}>
          <option value="">All Roles</option>
          <option value="ADMIN">Admin</option>
          <option value="VENDOR">Vendor</option>
          <option value="BUYER">Buyer</option>
          <option value="EMPLOYEE">Delivery Boy</option>
        </select>
        <button onClick={load} className="btn-primary px-4 py-2 text-sm">Refresh</button>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((i) => <div key={i} className="card p-4"><div className="skeleton h-8 rounded-xl" /></div>)}
        </div>
      ) : users.length === 0 ? (
        <div className="card p-16 text-center">
          <div className="text-5xl mb-4">👥</div>
          <h3 className="font-display font-bold text-ink-900 text-lg">No users found</h3>
          <p className="text-ink-500 text-sm mt-2">Try adjusting your search or filters.</p>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-sand-100 border-b border-ink-200">
              <tr>
                <th className="text-left px-5 py-3 text-xs font-bold text-ink-500 uppercase tracking-wider">Name</th>
                <th className="text-left px-5 py-3 text-xs font-bold text-ink-500 uppercase tracking-wider hidden sm:table-cell">Email / Phone</th>
                <th className="text-left px-5 py-3 text-xs font-bold text-ink-500 uppercase tracking-wider hidden md:table-cell">Role</th>
                <th className="text-left px-5 py-3 text-xs font-bold text-ink-500 uppercase tracking-wider hidden md:table-cell">Status</th>
                <th className="text-right px-5 py-3 text-xs font-bold text-ink-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {users.map((u) => (
                <tr key={u._id} className="hover:bg-sand-50 transition-colors cursor-pointer"
                  onClick={() => setSelectedUserId(u._id)}>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-brand-100 text-brand-700 flex items-center justify-center font-bold text-sm flex-shrink-0">
                        {u.name?.[0]?.toUpperCase()}
                      </div>
                      <div>
                        <span className="font-semibold text-ink-900">{u.name}</span>
                        {u.totalOrders > 0 && (
                          <p className="text-xs text-ink-400">{u.totalOrders} orders · ₹{(u.totalSpent || 0).toLocaleString()}</p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-ink-500 hidden sm:table-cell">{u.email || u.phone || "—"}</td>
                  <td className="px-5 py-3.5 hidden md:table-cell">
                    <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${ROLE_STYLE[u.role] || "bg-ink-100 text-ink-600"}`}>
                      {u.role === "EMPLOYEE" ? "Delivery Boy" : u.role}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 hidden md:table-cell">
                    <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${u.isBlocked ? STATUS_STYLE.blocked : STATUS_STYLE.active}`}>
                      {u.isBlocked ? "Blocked" : "Active"}
                    </span>
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                      <button onClick={() => handleBlock(u._id, u.isBlocked, u.name)}
                        className={`text-xs font-semibold px-3 py-1.5 rounded-lg border transition-all ${
                          u.isBlocked ? "border-green-300 text-green-700 hover:bg-green-50" : "border-amber-300 text-amber-700 hover:bg-amber-50"
                        }`}>{u.isBlocked ? "Unblock" : "Block"}</button>
                      <button onClick={() => handleDelete(u._id, u.name)}
                        className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 transition-all">
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {totalPages > 1 && (
            <div className="flex items-center justify-between px-5 py-4 border-t border-ink-100 bg-sand-50">
              <p className="text-sm text-ink-500">Page {page} of {totalPages}</p>
              <div className="flex gap-2">
                <button disabled={page === 1} onClick={() => setPage((p) => p - 1)}
                  className="px-4 py-2 text-sm rounded-xl border border-ink-200 text-ink-600 hover:bg-ink-50 disabled:opacity-40">← Prev</button>
                <button disabled={page === totalPages} onClick={() => setPage((p) => p + 1)}
                  className="px-4 py-2 text-sm rounded-xl border border-ink-200 text-ink-600 hover:bg-ink-50 disabled:opacity-40">Next →</button>
              </div>
            </div>
          )}
        </div>
      )}

      {selectedUserId && <UserDetailModal userId={selectedUserId} onClose={() => setSelectedUserId(null)} />}
      {deleteConfirm && (
        <SimpleConfirmModal
          open={!!deleteConfirm}
          title="Delete User"
          message={`Are you sure you want to delete "${deleteConfirm?.name}"? This cannot be undone.`}
          confirmLabel="Delete" cancelLabel="Cancel" danger
          onConfirm={confirmDelete} onCancel={() => setDeleteConfirm(null)}
        />
      )}
    </div>
  );
};