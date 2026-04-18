import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuthStore } from "../../store/authStore";
import { useState, useRef, useEffect } from "react";

export default function DeliveryNavbar() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();

  const links = [
    { to: "/delivery/dashboard", label: "Dashboard" },
    { to: "/delivery/orders",    label: "My Deliveries" },
    { to: "/delivery/tracking",  label: "Tracking" },
  ];

  const [dropOpen, setDropOpen] = useState(false);
  const dropRef = useRef(null);

  useEffect(() => {
    const h = (e) => { if (dropRef.current && !dropRef.current.contains(e.target)) setDropOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const isActive = (path) => location.pathname === path;

  return (
    <header className="flex-shrink-0" style={{ background: "#0a0a0e", borderBottom: "3px solid #10b981" }}>
      {/* Top row */}
      <div className="flex items-center px-6 h-14 gap-4">
        {/* Logo */}
        <Link to="/delivery/dashboard" className="flex items-center gap-2.5 flex-shrink-0 mr-2">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center text-sm"
            style={{ background: "linear-gradient(135deg,#10b981 0%,#059669 100%)", boxShadow: "0 4px 16px rgba(16,185,129,0.4)" }}>
            🚚
          </div>
          <div className="hidden sm:block">
            <p className="text-white font-display font-bold text-sm leading-none tracking-tight">
              Trade<span style={{ color: "#34d399" }}>Sphere</span>
            </p>
            <p className="text-[9px] font-bold uppercase tracking-widest mt-0.5" style={{ color: "#10b981" }}>
              Delivery
            </p>
          </div>
        </Link>

        <div className="flex-1" />

        {/* User dropdown */}
        <div className="flex items-center gap-3 flex-shrink-0" ref={dropRef}>
          <button onClick={() => setDropOpen(!dropOpen)}
            className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl transition-all"
            style={{ background: dropOpen ? "rgba(16,185,129,0.15)" : "rgba(16,185,129,0.08)", border: "1px solid rgba(16,185,129,0.25)" }}>
            <div className="w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs text-white flex-shrink-0"
              style={{ background: "linear-gradient(135deg,#34d399,#059669)" }}>
              {user?.name?.[0]?.toUpperCase() || "D"}
            </div>
            <span className="text-xs font-bold text-white hidden sm:block">{user?.name?.split(" ")[0]}</span>
            <svg width="11" height="11" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5" fill="none"
              className={`hidden sm:block transition-transform duration-200 ${dropOpen ? "rotate-180" : ""}`}
              style={{ color: "#34d399" }}>
              <polyline points="6 9 12 15 18 9"/>
            </svg>
          </button>

          {dropOpen && (
            <div className="absolute top-14 right-6 mt-1 w-44 rounded-2xl overflow-hidden z-50 shadow-card-hover"
              style={{ background: "#131318", border: "1.5px solid rgba(16,185,129,0.3)" }}>
              <div className="px-4 py-3" style={{ borderBottom: "1px solid rgba(16,185,129,0.2)", background: "rgba(16,185,129,0.08)" }}>
                <p className="text-xs font-bold text-white">{user?.name}</p>
                <p className="text-[9px] font-bold uppercase tracking-widest mt-0.5" style={{ color: "#10b981" }}>Delivery Agent</p>
              </div>
              <div className="p-1.5">
                <button onClick={() => { logout(); navigate("/"); setDropOpen(false); }}
                  className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium text-red-400 hover:bg-red-500/10 transition-all">
                  Sign Out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom row — emerald gradient */}
      <div style={{ background: "linear-gradient(90deg,#065f46 0%,#059669 40%,#10b981 100%)" }}>
        <div className="flex items-center gap-0.5 px-4 h-9">
          {links.map((l) => {
            const active = isActive(l.to);
            return (
              <Link key={l.to} to={l.to}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all"
                style={{
                  color: active ? "#065f46" : "rgba(255,255,255,0.9)",
                  background: active ? "white" : "transparent",
                  letterSpacing: "0.02em",
                }}>
                {l.label}
              </Link>
            );
          })}
        </div>
      </div>
    </header>
  );
};