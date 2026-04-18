import AppRoutes from "./routes/AppRoutes";
import ToastContainer from "./components/ui/Toast";
import Navbar from "./components/navbar/Navbar";
import Footer from "./components/layout/Footer";
import { useLocation } from "react-router-dom";
import { useAuthStore } from "./store/authStore";
import { useWishlistStore } from "./store/wishlistStore";
import { useEffect } from "react";

function AppShell() {
  const location = useLocation();
  const { user, role } = useAuthStore();
  const fetchWishlist = useWishlistStore((s) => s.fetchWishlist);

  // Sync wishlist from backend on page load if user is already logged in as BUYER
  useEffect(() => {
    if (user && role === "BUYER") {
      fetchWishlist();
    }
  }, [user, role]); // eslint-disable-line react-hooks/exhaustive-deps

  const isDashboardRoute =
    location.pathname.startsWith("/vendor") ||
    location.pathname.startsWith("/admin") ||
    location.pathname.startsWith("/delivery");

  return (
    <>
      {/* Only render the public/buyer navbar on non-dashboard routes */}
      {!isDashboardRoute && <Navbar />}

      <main className={isDashboardRoute ? "" : "page-content"}>
        <AppRoutes />
      </main>

      {!isDashboardRoute && <Footer />}
    </>
  );
}

export default function App() {
  return (
    <>
      <AppShell />
      <ToastContainer />
    </>
  );
};