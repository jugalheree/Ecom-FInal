/**
 * AppRoutes.jsx
 *
 * All pages are lazy-loaded (React.lazy + dynamic import) so the initial
 * JS bundle only contains the shell. Each route chunk is fetched on
 * first visit — subsequent visits use the browser cache.
 */

import { lazy, Suspense } from "react";
import { Routes, Route } from "react-router-dom";
import ProtectedRoute from "./ProtectedRoute";
import BuyerRoute    from "./BuyerRoute";
import AdminRoute    from "./AdminRoute";
import DeliveryRoute from "./DeliveryRoute";

// Layouts are NOT lazy (tiny, always needed)
import VendorLayout   from "../components/layout/VendorLayout";
import AdminLayout    from "../components/layout/AdminLayout";
import DeliveryLayout from "../components/layout/DeliveryLayout";

function PageLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-sand-50">
      <div className="flex flex-col items-center gap-3">
        <div className="w-10 h-10 rounded-full border-4 border-ink-200 border-t-brand-500 animate-spin" />
        <p className="text-sm text-ink-400 font-medium">Loading…</p>
      </div>
    </div>
  );
}

// ── Public ────────────────────────────────────────────────────────────────────
const Home           = lazy(() => import("../pages/home/Home"));
const Market         = lazy(() => import("../pages/buyer/Market"));
const ProductDetail  = lazy(() => import("../pages/product/ProductDetail"));
const SearchResults  = lazy(() => import("../pages/user/SearchResults"));
const Login          = lazy(() => import("../pages/auth/Login"));
const Register       = lazy(() => import("../pages/auth/Register"));
const ForgotPassword = lazy(() => import("../pages/auth/ForgotPassword"));
const ResetPassword  = lazy(() => import("../pages/auth/ResetPassword"));
const Profile        = lazy(() => import("../pages/user/Profile"));
const VendorPage     = lazy(() => import("../pages/public/VendorPage"));
const NotFound       = lazy(() => import("../pages/auth/NotFound"));

// ── Buyer ─────────────────────────────────────────────────────────────────────
const BuyerDashboard           = lazy(() => import("../pages/buyer/BuyerDashboard"));
const Cart                     = lazy(() => import("../pages/user/Cart"));
const Checkout                 = lazy(() => import("../pages/user/Checkout"));
const Wishlist                 = lazy(() => import("../pages/user/Wishlist"));
const BuyerOrders              = lazy(() => import("../pages/buyer/BuyerOrders"));
const BuyerOrderDetail         = lazy(() => import("../pages/buyer/BuyerOrderDetail"));
const AdvancedOrderCheckout    = lazy(() => import("../pages/user/AdvancedOrderCheckout"));
const BuyerAdvancedOrders      = lazy(() => import("../pages/buyer/BuyerAdvancedOrders"));
const BuyerAdvancedOrderDetail = lazy(() => import("../pages/buyer/BuyerAdvancedOrderDetail"));
const Wallet                   = lazy(() => import("../pages/user/Wallet"));
const TradeWallet              = lazy(() => import("../pages/wallet/TradeWallet"));
const WalletClaims             = lazy(() => import("../pages/wallet/WalletClaims"));
const Referral                 = lazy(() => import("../pages/user/Referral"));
const RatingCenter             = lazy(() => import("../pages/ratings/RatingCenter"));

// ── Vendor ────────────────────────────────────────────────────────────────────
const VendorSetup          = lazy(() => import("../pages/vendor/VendorSetup"));
const VendorDashboard      = lazy(() => import("../pages/vendor/VendorDashboard"));
const VendorProducts       = lazy(() => import("../pages/vendor/VendorProducts"));
const AddProduct           = lazy(() => import("../pages/vendor/AddProduct"));
const EditProduct          = lazy(() => import("../pages/vendor/EditProduct"));
const VendorStock          = lazy(() => import("../pages/vendor/VendorStock"));
const VendorOrders         = lazy(() => import("../pages/vendor/VendorOrders"));
const VendorOrderDetail    = lazy(() => import("../pages/vendor/VendorOrderDetail"));
const VendorReturns        = lazy(() => import("../pages/vendor/VendorReturns"));
const VendorDelivery       = lazy(() => import("../pages/vendor/VendorDelivery"));
const VendorTrade          = lazy(() => import("../pages/vendor/VendorTrade"));
const VendorReports        = lazy(() => import("../pages/vendor/VendorReports"));
const VendorMarketplace    = lazy(() => import("../pages/vendor/VendorMarketplace"));
const VendorRatings        = lazy(() => import("../pages/vendor/VendorRatings"));
const VendorDeals          = lazy(() => import("../pages/vendor/VendorDeals"));
const VendorPayout         = lazy(() => import("../pages/vendor/VendorPayout"));
const VendorAdvancedOrders = lazy(() => import("../pages/vendor/VendorAdvancedOrders"));
const VendorProfile        = lazy(() => import("../pages/vendor/VendorProfile"));

// ── Admin ─────────────────────────────────────────────────────────────────────
const AdminDashboard  = lazy(() => import("../pages/admin/AdminDashboard"));
const AdminUsers      = lazy(() => import("../pages/admin/AdminUsers"));
const AdminOrders     = lazy(() => import("../pages/admin/AdminOrders"));
const AdminClaims     = lazy(() => import("../pages/admin/AdminClaims"));
const AdminVendors    = lazy(() => import("../pages/admin/AdminVendors"));
const AdminProducts   = lazy(() => import("../pages/admin/AdminProducts"));
const AdminCategories = lazy(() => import("../pages/admin/AdminCategories"));
const AdminDelivery   = lazy(() => import("../pages/admin/AdminDelivery"));
const AdminCoupons    = lazy(() => import("../pages/admin/AdminCoupons"));
const AdminReturns    = lazy(() => import("../pages/admin/AdminReturns"));

// ── Delivery ──────────────────────────────────────────────────────────────────
const DeliveryDashboard = lazy(() => import("../pages/delivery/DeliveryDashboard"));
const DeliveryOrders    = lazy(() => import("../pages/delivery/DeliveryOrders"));
const DeliveryTracking  = lazy(() => import("../pages/delivery/DeliveryTracking"));

// ─────────────────────────────────────────────────────────────────────────────

export default function AppRoutes() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>

        {/* ── Public ── */}
        <Route path="/"                 element={<Home />} />
        <Route path="/market"           element={<Market />} />
        <Route path="/product/:id"      element={<ProductDetail />} />
        <Route path="/search"           element={<SearchResults />} />
        <Route path="/login"            element={<Login />} />
        <Route path="/register"         element={<Register />} />
        <Route path="/forgot-password"  element={<ForgotPassword />} />
        <Route path="/reset-password"   element={<ResetPassword />} />
        <Route path="/profile"          element={<Profile />} />
        <Route path="/vendor/:vendorId" element={<VendorPage />} />

        {/* ── Buyer ── */}
        <Route path="/buyer/dashboard"  element={<BuyerRoute><BuyerDashboard /></BuyerRoute>} />
        <Route path="/cart"             element={<Cart />} />
        <Route path="/checkout"         element={<BuyerRoute><Checkout /></BuyerRoute>} />
        <Route path="/wishlist"         element={<Wishlist />} />
        <Route path="/orders"           element={<BuyerRoute><BuyerOrders /></BuyerRoute>} />
        <Route path="/orders/:id"       element={<BuyerRoute><BuyerOrderDetail /></BuyerRoute>} />
        <Route path="/advanced-checkout" element={<BuyerRoute><AdvancedOrderCheckout /></BuyerRoute>} />
        <Route path="/advanced-orders"  element={<BuyerRoute><BuyerAdvancedOrders /></BuyerRoute>} />
        <Route path="/advanced-orders/:advancedOrderId" element={<BuyerRoute><BuyerAdvancedOrderDetail /></BuyerRoute>} />
        <Route path="/wallet"           element={<BuyerRoute><Wallet /></BuyerRoute>} />
        <Route path="/wallet/trade"     element={<BuyerRoute><TradeWallet /></BuyerRoute>} />
        <Route path="/wallet/claims"    element={<BuyerRoute><WalletClaims /></BuyerRoute>} />
        <Route path="/referral"         element={<BuyerRoute><Referral /></BuyerRoute>} />
        <Route path="/ratings"          element={<BuyerRoute><RatingCenter /></BuyerRoute>} />

        {/* ── Vendor setup (outside layout) ── */}
        <Route path="/vendor/setup" element={<VendorSetup />} />

        {/* ── Vendor (layout + role guard) ── */}
        <Route
          path="/vendor"
          element={
            <ProtectedRoute role="vendor">
              <VendorLayout />
            </ProtectedRoute>
          }
        >
          <Route index                    element={<VendorDashboard />} />
          <Route path="dashboard"         element={<VendorDashboard />} />
          <Route path="products"          element={<VendorProducts />} />
          <Route path="products/add"      element={<AddProduct />} />
          <Route path="products/edit/:id" element={<EditProduct />} />
          <Route path="stock"             element={<VendorStock />} />
          <Route path="orders"            element={<VendorOrders />} />
          <Route path="orders/:id"        element={<VendorOrderDetail />} />
          <Route path="returns"           element={<VendorReturns />} />
          <Route path="delivery"          element={<VendorDelivery />} />
          <Route path="trade"             element={<VendorTrade />} />
          <Route path="reports"           element={<VendorReports />} />
          <Route path="marketplace"       element={<VendorMarketplace />} />
          <Route path="ratings"           element={<VendorRatings />} />
          <Route path="deals"             element={<VendorDeals />} />
          <Route path="payout"            element={<VendorPayout />} />
          <Route path="advanced-orders"   element={<VendorAdvancedOrders />} />
          <Route path="profile"           element={<VendorProfile />} />
        </Route>

        {/* ── Admin ── */}
        <Route
          path="/admin"
          element={<AdminRoute><AdminLayout /></AdminRoute>}
        >
          <Route index              element={<AdminDashboard />} />
          <Route path="dashboard"   element={<AdminDashboard />} />
          <Route path="users"       element={<AdminUsers />} />
          <Route path="orders"      element={<AdminOrders />} />
          <Route path="claims"      element={<AdminClaims />} />
          <Route path="vendors"     element={<AdminVendors />} />
          <Route path="products"    element={<AdminProducts />} />
          <Route path="categories"  element={<AdminCategories />} />
          <Route path="delivery"    element={<AdminDelivery />} />
          <Route path="coupons"     element={<AdminCoupons />} />
          <Route path="returns"     element={<AdminReturns />} />
        </Route>

        {/* ── Delivery ── */}
        <Route
          path="/delivery"
          element={<DeliveryRoute><DeliveryLayout /></DeliveryRoute>}
        >
          <Route index            element={<DeliveryDashboard />} />
          <Route path="dashboard" element={<DeliveryDashboard />} />
          <Route path="orders"    element={<DeliveryOrders />} />
          <Route path="tracking"  element={<DeliveryTracking />} />
        </Route>

        {/* ── 404 ── */}
        <Route path="*" element={<NotFound />} />

      </Routes>
    </Suspense>
  );
};