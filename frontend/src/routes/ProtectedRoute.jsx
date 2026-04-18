import { Navigate } from "react-router-dom";
import { useAuthStore } from "../store/authStore";

/**
 * ProtectedRoute
 *
 * Guards routes by role. Handles two key scenarios:
 * 1. Not logged in → redirect to /login
 * 2. Wrong role → redirect to / (home)
 *
 * Role comparison is case-insensitive to handle mismatches
 * between stored uppercase role ("VENDOR") and route prop ("vendor").
 *
 * Also guards against the hydration race where localStorage is
 * read but the Zustand store hasn't fully rehydrated yet —
 * in that case we trust localStorage directly as fallback.
 */
export default function ProtectedRoute({ children, role }) {
  const user     = useAuthStore((s) => s.user);
  const userRole = useAuthStore((s) => s.role);

  // Fallback: if store not yet hydrated, read directly from localStorage
  const storedAuth = (() => {
    try { return JSON.parse(localStorage.getItem("auth") || "null"); } catch { return null; }
  })();

  const resolvedUser = user || storedAuth?.user || null;
  const resolvedRole = userRole || storedAuth?.role || null;

  if (!resolvedUser) return <Navigate to="/login" replace />;

  if (role && role.toUpperCase() !== (resolvedRole || "").toUpperCase()) {
    // Vendor trying to access buyer pages or vice-versa → home
    return <Navigate to="/" replace />;
  }

  return children;
};