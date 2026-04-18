import { Navigate } from "react-router-dom";
import { useAuthStore } from "../store/authStore";

// Redirects vendors/admins/delivery away from buyer-only pages
export default function BuyerRoute({ children }) {
  const role = useAuthStore((s) => s.role);
  if (role === "VENDOR") return <Navigate to="/vendor/dashboard" replace />;
  if (role === "ADMIN") return <Navigate to="/admin/dashboard" replace />;
  if (role === "EMPLOYEE") return <Navigate to="/delivery/dashboard" replace />;
  return children;
}