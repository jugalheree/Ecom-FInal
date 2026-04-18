import { Navigate } from "react-router-dom";
import { useAuthStore } from "../store/authStore";

export default function DeliveryRoute({ children }) {
  const user = useAuthStore((s) => s.user);
  const userRole = useAuthStore((s) => s.role);

  if (!user) return <Navigate to="/login" replace />;
  if (userRole !== "EMPLOYEE") return <Navigate to="/" replace />;

  return children;
}