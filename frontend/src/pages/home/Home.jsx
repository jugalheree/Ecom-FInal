import { Link, useNavigate } from "react-router-dom";
import { useState, useEffect, useRef } from "react";
import { marketplaceAPI } from "../../services/apis/index";
import { useAuthStore } from "../../store/authStore";
import HowItWorks from "./HowItWorks";
import BuyerVendorSection from "./BuyerVendorSection";
import PlatformStats from "./PlatformStats";
import TrustArchitecture from "./TrustArchitecture";
import FinalCTA from "./FinalCTA";

const STATS = [
  { value: "1,200+", label: "Active Vendors" },
  { value: "45K+",   label: "Products Listed" },
  { value: "18K+",   label: "Monthly Trades" },
  { value: "99.9%",  label: "Secure Transactions" },
];

const TRUST_BADGES = [
  { icon: "🔒", label: "Secure Escrow" },
  { icon: "✅", label: "AI-Verified Products" },
  { icon: "⚡", label: "ETA-Ranked Vendors" },
  { icon: "↩️", label: "Easy Returns" },
];

const CAT_ICONS = {
  "Electronics":  { icon: "⚡", bg: "from-blue-500 to-blue-700" },
  "Fashion":      { icon: "👗", bg: "from-pink-500 to-rose-600" },
  "Groceries":    { icon: "🛒", bg: "from-emerald-500 to-green-700" },
  "Industrial":   { icon: "⚙️", bg: "from-orange-500 to-amber-600" },
  "Home & Living":{ icon: "🏠", bg: "from-teal-500 to-cyan-700" },
  "Beauty":       { icon: "✨", bg: "from-purple-500 to-violet-700" },
  "Sports":       { icon: "🏆", bg: "from-red-500 to-rose-700" },
  "Books":        { icon: "📚", bg: "from-indigo-500 to-indigo-700" },
  "Food":         { icon: "🍎", bg: "from-green-500 to-emerald-600" },
  "Health":       { icon: "💊", bg: "from-cyan-500 to-teal-600" },
  "Toys":         { icon: "🧸", bg: "from-yellow-500 to-orange-500" },
  "Automotive":   { icon: "🚗", bg: "from-slate-500 to-gray-700" },
};

const POPULAR_SEARCHES = ["Electronics", "Fashion", "Groceries", "Sports", "Home Decor"];

const ROLE_SHORTCUTS = {
  vendor: [
    { label: "My Products",   path: "/vendor/products",    icon: "📦" },
    { label: "Orders",        path: "/vendor/orders",      icon: "🛒" },
    { label: "Marketplace",   path: "/vendor/marketplace", icon: "🏪" },
    { label: "Reports",       path: "/vendor/reports",     icon: "📊" },
  ],
  buyer: [
    { label: "Browse Market", path: "/market",             icon: "🛍️" },
    { label: "My Orders",     path: "/orders",             icon: "📦" },
    { label: "Wishlist",      path: "/wishlist",           icon: "❤️" },
    { label: "My Wallet",     path: "/wallet",             icon: "💳" },
  ],
  admin: [
    { label: "Dashboard",     path: "/admin/dashboard",    icon: "📊" },
    { label: "Vendors",       path: "/admin/vendors",      icon: "🏪" },
    { label: "Orders",        path: "/admin/orders",       icon: "🛒" },
    { label: "Coupons",       path: "/admin/coupons",      icon: "🏷️" },
  ],
};

function AnimatedStat({ value, label }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const obs = new IntersectionObserver(([e]) => { if (e.isIntersecting) setVisible(true); }, { threshold: 0.3 });
    if (ref.current) obs.observe(ref.current);
    return () => obs.disconnect();
  }, []);
  return (
    <div ref={ref} className={`text-center transition-all duration-700 ${visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"}`}>
      <p className="text-3xl md:text-4xl font-black text-white tracking-tight">{value}</p>
      <p className="text-xs text-white/40 font-medium uppercase tracking-widest mt-1">{label}</p>
    </div>
  );
}

export default function Home() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const role = user?.role?.toLowerCase();
  const [q, setQ] = useState("");
  const [categories, setCategories] = useState([]);
  const [featured, setFeatured] = useState([]);
  const [loadingFeatured, setLoadingFeatured] = useState(true);

  useEffect(() => {
    marketplaceAPI.getCategoryTree()
      .then((res) => {
        const tree = res.data?.data || [];
        setCategories(tree.slice(0, 8).map((c) => ({
          _id: c._id, name: c.name,
          ...(CAT_ICONS[c.name] || { icon: "🛍️", bg: "from-brand-500 to-brand-700" }),
        })));
      })
      .catch(() => {
        setCategories(Object.entries(CAT_ICONS).slice(0, 8).map(([name, v]) => ({ name, ...v })));
      });

    marketplaceAPI.getMarketplaceProducts({ limit: 4, sort: "newest", saleType: "B2C" })
      .then((res) => setFeatured(res.data?.data?.products || []))
      .catch(() => setFeatured([]))
      .finally(() => setLoadingFeatured(false));
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    if (q.trim()) navigate(`/search?q=${encodeURIComponent(q.trim())}`);
  };

  const shortcuts = ROLE_SHORTCUTS[role] || null;

  // ── Logged-in dashboard ──────────────────────────────────────────────────
  if (user) {
    return (
      <div className="min-h-screen bg-sand-50">
        <div className="bg-gradient-to-br from-ink-950 via-navy-950 to-ink-900 pt-[68px]">
          <div className="container-app py-12">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div>
                <p className="text-brand-400 text-sm font-semibold uppercase tracking-widest mb-2">
                  {role === "vendor" ? "Vendor Panel" : role === "admin" ? "Admin Panel" : "Welcome back"}
                </p>
                <h1 className="text-4xl md:text-5xl font-display text-white leading-tight">
                  Hey, {user.name?.split(" ")[0]}! 👋
                </h1>
                <p className="text-ink-300 mt-2 text-base">
                  {role === "vendor" ? "Manage your store, fulfill orders, and grow your business." :
                   role === "admin"  ? "Monitor the platform, approve vendors, and manage operations." :
                   "Browse products, track your orders, and shop securely."}
                </p>
              </div>
              <button onClick={() => navigate(
                  role === "vendor" ? "/vendor/dashboard" :
                  role === "admin"  ? "/admin/dashboard" : "/market")}
                className="flex-shrink-0 btn-primary px-8 py-3.5 text-base">
                {role === "vendor" ? "Vendor Dashboard →" : role === "admin" ? "Admin Panel →" : "Browse Marketplace →"}
              </button>
            </div>
          </div>
        </div>

        <div className="container-app py-10">
          {shortcuts && (
            <div className="mb-10">
              <h2 className="text-lg font-display font-bold text-ink-900 mb-4">Quick Access</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {shortcuts.map((s) => (
                  <button key={s.path} onClick={() => navigate(s.path)}
                    className="flex items-center gap-4 p-5 bg-white rounded-2xl border-2 border-ink-100 hover:border-brand-400 hover:shadow-card-hover transition-all text-left group">
                    <span className="text-3xl">{s.icon}</span>
                    <span className="text-sm font-semibold text-ink-800 group-hover:text-brand-700">{s.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {(role === "buyer" || !role) && (
            <>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-display font-bold text-ink-900">Latest Products</h2>
                <Link to="/market" className="text-sm font-semibold text-brand-600 hover:text-brand-700">View all →</Link>
              </div>
              {loadingFeatured ? (
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {[1,2,3,4].map(i => <div key={i} className="card overflow-hidden"><div className="skeleton aspect-square w-full"/><div className="p-4 space-y-2"><div className="skeleton h-3 w-1/3 rounded"/><div className="skeleton h-4 w-3/4 rounded"/></div></div>)}
                </div>
              ) : featured.length > 0 ? (
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {featured.map((p) => (
                    <Link to={`/product/${p._id}`} key={p._id}
                      className="group card overflow-hidden hover:shadow-card-hover transition-all hover:-translate-y-1">
                      <div className="bg-sand-100 aspect-square overflow-hidden">
                        {p.image ? <img src={p.image} alt={p.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform"/> : <div className="w-full h-full flex items-center justify-center text-5xl text-ink-200">🛍️</div>}
                      </div>
                      <div className="p-4">
                        <h3 className="font-semibold text-ink-900 text-sm line-clamp-2">{p.title}</h3>
                        <p className="text-lg font-bold text-ink-900 mt-2">₹{p.price?.toLocaleString()}</p>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : null}

              {categories.length > 0 && (
                <div className="mt-10">
                  <h2 className="text-lg font-display font-bold text-ink-900 mb-4">Browse by Category</h2>
                  <div className="grid grid-cols-4 sm:grid-cols-8 gap-3">
                    {categories.map((cat, i) => (
                      <Link key={cat._id || i} to="/market"
                        className="group flex flex-col items-center gap-2 p-3 bg-white rounded-2xl border border-ink-100 hover:border-brand-200 hover:shadow-sm transition-all">
                        <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${cat.bg} flex items-center justify-center text-lg group-hover:scale-110 transition-transform`}>{cat.icon}</div>
                        <span className="text-[10px] font-semibold text-ink-600 text-center leading-tight">{cat.name}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    );
  }

  // ── Guest landing page ─────────────────────────────────────────────────────
  return (
    <div className="overflow-hidden">
      <style>{`
        @keyframes floatA  { 0%,100%{transform:translateY(0) rotate(0deg)} 50%{transform:translateY(-16px) rotate(3deg)} }
        @keyframes floatB  { 0%,100%{transform:translateY(0) rotate(0deg)} 50%{transform:translateY(-10px) rotate(-2deg)} }
        @keyframes glowPulse { 0%,100%{opacity:.35} 50%{opacity:.65} }
        @keyframes ticker  { 0%{transform:translateX(0)} 100%{transform:translateX(-50%)} }
        @keyframes fadeUp  { from{opacity:0;transform:translateY(20px)} to{opacity:1;transform:translateY(0)} }

        .float-a { animation: floatA 7s ease-in-out infinite; }
        .float-b { animation: floatB 5.5s ease-in-out infinite; animation-delay:1.2s; }
        .float-c { animation: floatA 9s ease-in-out infinite; animation-delay:2.5s; }
        .float-d { animation: floatB 6s ease-in-out infinite; animation-delay:0.6s; }
        .glow    { animation: glowPulse 3.5s ease-in-out infinite; }

        .ticker-track { display:flex; animation: ticker 30s linear infinite; width:max-content; }
        .ticker-track:hover { animation-play-state:paused; }

        .fu1 { animation: fadeUp .65s ease both; animation-delay:.05s; }
        .fu2 { animation: fadeUp .65s ease both; animation-delay:.2s;  }
        .fu3 { animation: fadeUp .65s ease both; animation-delay:.35s; }
        .fu4 { animation: fadeUp .65s ease both; animation-delay:.5s;  }
        .fu5 { animation: fadeUp .65s ease both; animation-delay:.65s; }

        .glass-dark  { background:rgba(255,255,255,.05); backdrop-filter:blur(14px); border:1px solid rgba(255,255,255,.08); }
        .glass-light { background:rgba(255,255,255,.92); backdrop-filter:blur(14px); border:1px solid rgba(0,0,0,.06); }

        .grid-dots { background-image: radial-gradient(rgba(255,255,255,.07) 1px, transparent 1px); background-size:32px 32px; }

        .search-glow:focus-within { box-shadow:0 0 0 3px rgba(255,125,7,.3), 0 8px 40px rgba(255,125,7,.15); }

        .cat-card .cat-emoji { transition: transform .35s cubic-bezier(.34,1.56,.64,1); }
        .cat-card:hover .cat-emoji { transform: scale(1.2) rotate(-4deg); }

        .prod-img { transition: transform .45s cubic-bezier(.25,.46,.45,.94); }
        .prod-card:hover .prod-img { transform: scale(1.07); }
      `}</style>

      {/* ══════════════════ HERO ══════════════════ */}
      <section className="relative bg-[#08080f] min-h-screen flex flex-col justify-center overflow-hidden">

        {/* Atmosphere */}
        <div className="absolute inset-0 grid-dots pointer-events-none" />
        <div className="absolute top-[-15%] right-[-8%] w-[700px] h-[700px] rounded-full bg-orange-600/20 blur-[130px] glow pointer-events-none" />
        <div className="absolute bottom-[-10%] left-[-5%] w-[500px] h-[500px] rounded-full bg-blue-700/20 blur-[110px] glow pointer-events-none" style={{animationDelay:"1.8s"}} />
        <div className="absolute top-1/3 left-1/2 -translate-x-1/2 w-[1000px] h-[400px] rounded-full bg-brand-600/5 blur-[100px] pointer-events-none" />

        {/* Floating blobs */}
        <div className="absolute top-[14%] right-[7%] float-a hidden lg:block">
          <div className="glass-dark rounded-3xl w-20 h-20 flex items-center justify-center text-3xl shadow-2xl">⚡</div>
        </div>
        <div className="absolute top-[58%] right-[5%] float-b hidden lg:block">
          <div className="glass-dark rounded-2xl w-16 h-16 flex items-center justify-center text-2xl shadow-xl">🔒</div>
        </div>
        <div className="absolute top-[28%] right-[24%] float-c hidden xl:block">
          <div className="glass-dark rounded-2xl w-14 h-14 flex items-center justify-center text-xl">🤖</div>
        </div>
        <div className="absolute bottom-[22%] right-[14%] float-d hidden lg:block">
          <div className="glass-dark rounded-xl w-14 h-14 flex items-center justify-center text-xl">📦</div>
        </div>

        {/* ETA live card */}
        <div className="absolute top-[18%] right-[2%] float-b hidden xl:block" style={{animationDelay:"1s"}}>
          <div className="glass-dark rounded-2xl p-4 shadow-2xl min-w-[160px]">
            <div className="text-[9px] text-white/30 uppercase tracking-widest mb-2">Nearest open vendor</div>
            <div className="flex items-center gap-2 mb-1">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse flex-shrink-0" />
              <span className="text-white text-sm font-bold">~8 min away</span>
            </div>
            <div className="text-[10px] font-semibold text-emerald-400">⚡ Express delivery</div>
          </div>
        </div>

        {/* Content */}
        <div className="container-app relative z-10 py-28 md:py-36">
          <div className="max-w-3xl">

            <div className="fu1 inline-flex items-center gap-2.5 glass-dark rounded-full px-4 py-2 mb-8">
              <span className="w-1.5 h-1.5 rounded-full bg-brand-400 animate-pulse" />
              <span className="text-[11px] font-bold text-white/60 uppercase tracking-widest">India's Smartest B2B & B2C Platform</span>
            </div>

            <h1 className="fu2 text-5xl md:text-[5.5rem] font-display text-white leading-[1.03] tracking-tight">
              Shop Smarter,
              <br />
              <span className="gradient-text italic font-light">Sell Better.</span>
            </h1>

            <p className="fu3 text-base md:text-lg text-white/45 max-w-lg mt-7 leading-relaxed">
              TradeSphere connects buyers and vendors with AI-verified products,
              real-time ETA ranking, and escrow-protected payments.
            </p>

            {/* Search bar */}
            <div className="fu4 mt-8 max-w-2xl">
              <form onSubmit={handleSearch} className="search-glow flex rounded-2xl overflow-hidden transition-all">
                <div className="flex-1 relative bg-white/8 backdrop-blur border border-white/10 rounded-l-2xl">
                  <svg className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30 pointer-events-none"
                    width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
                  </svg>
                  <input type="text" value={q} onChange={(e) => setQ(e.target.value)}
                    placeholder="Search products, brands, categories..."
                    className="w-full bg-transparent pl-12 pr-4 py-4 text-white placeholder:text-white/30 text-sm focus:outline-none" />
                </div>
                <button type="submit"
                  className="px-7 py-4 bg-brand-500 hover:bg-brand-400 text-white font-bold text-sm rounded-r-2xl transition-colors flex-shrink-0">
                  Search
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-2 mt-3.5">
                <span className="text-xs text-white/25">Popular:</span>
                {POPULAR_SEARCHES.map((s) => (
                  <button key={s} onClick={() => navigate(`/search?q=${encodeURIComponent(s)}`)}
                    className="text-xs text-white/40 hover:text-white/80 glass-dark px-3 py-1.5 rounded-full transition-all hover:bg-white/10">
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {/* CTAs */}
            <div className="fu4 flex flex-col sm:flex-row gap-3 mt-8">
              <Link to="/market">
                <button className="btn-primary px-8 py-3.5 text-base shadow-xl shadow-brand-500/25">Browse Marketplace →</button>
              </Link>
              <Link to="/register">
                <button className="glass-dark hover:bg-white/10 text-white/80 hover:text-white font-semibold px-8 py-3.5 text-base rounded-xl transition-all">
                  Start Selling Free
                </button>
              </Link>
            </div>

            {/* Trust row */}
            <div className="fu5 flex flex-wrap gap-5 mt-10 pt-8 border-t border-white/[0.06]">
              {TRUST_BADGES.map((b, i) => (
                <div key={i} className="flex items-center gap-2 text-xs text-white/35">
                  <span>{b.icon}</span><span>{b.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Stats bar */}
        <div className="relative z-10 border-t border-white/[0.05] bg-white/[0.015]">
          <div className="container-app py-8">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
              {STATS.map((s, i) => <AnimatedStat key={i} {...s} />)}
            </div>
          </div>
        </div>
      </section>

      {/* ══════════════════ TICKER ══════════════════ */}
      <div className="bg-brand-600 py-3 overflow-hidden">
        <div className="overflow-hidden">
          <div className="ticker-track">
            {[1, 2].map((g) => (
              <div key={g} className="flex items-center gap-10 pr-10">
                {["Free Shipping over ₹499","AI Verified Products","Secure Escrow Payments","Easy Returns","1200+ Verified Vendors","ETA-Ranked Delivery","Shop with Confidence"].map((item, i) => (
                  <span key={i} className="text-white text-sm font-medium flex items-center gap-3 whitespace-nowrap">
                    <span className="w-1.5 h-1.5 bg-white/50 rounded-full" />{item}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ══════════════════ ETA FEATURE BAND ══════════════════ */}
      <section className="bg-[#0c0c18] py-14 border-b border-white/5">
        <div className="container-app">
          <div className="flex flex-col lg:flex-row items-start lg:items-center gap-10">

            {/* Left copy */}
            <div className="flex-shrink-0 max-w-sm">
              <span className="inline-block text-brand-400 text-[10px] font-black uppercase tracking-widest mb-3 bg-brand-500/10 border border-brand-500/20 px-3 py-1 rounded-full">
                New — ETA Ranking
              </span>
              <h2 className="text-2xl md:text-3xl font-display font-bold text-white leading-snug">
                See who delivers fastest — before you order
              </h2>
              <p className="text-white/35 text-sm mt-3 leading-relaxed">
                Share your location and every vendor is ranked by their real estimated delivery time. Pick the fastest, not just the closest.
              </p>
              <Link to="/market">
                <button className="mt-5 text-sm font-bold text-brand-400 hover:text-brand-300 flex items-center gap-1.5 transition-colors group">
                  Browse ETA-ranked vendors
                  <span className="group-hover:translate-x-1 transition-transform">→</span>
                </button>
              </Link>
            </div>

            {/* Tags */}
            <div className="flex flex-col sm:flex-row gap-3 flex-1 w-full">
              {[
                { tag: "⚡ Express", desc: "≤ 15 min ETA", sub: "Fastest vendors first", c: "text-emerald-400", bg: "bg-emerald-500/8 border-emerald-500/20" },
                { tag: "🚀 Fast",    desc: "≤ 30 min ETA", sub: "Great for daily needs",  c: "text-sky-400",     bg: "bg-sky-500/8 border-sky-500/20"         },
                { tag: "🚚 Standard",desc: "30+ min ETA",  sub: "Scheduled delivery",     c: "text-stone-400",  bg: "bg-white/5 border-white/10"              },
              ].map((f, i) => (
                <div key={i} className={`flex-1 rounded-2xl border p-5 ${f.bg}`}>
                  <div className={`text-xl font-black mb-2 ${f.c}`}>{f.tag}</div>
                  <div className="text-white font-semibold text-sm mb-0.5">{f.desc}</div>
                  <div className="text-white/35 text-xs">{f.sub}</div>
                </div>
              ))}
            </div>

            {/* Live demo */}
            <div className="flex-shrink-0 glass-dark rounded-2xl p-5 w-56 hidden xl:block">
              <div className="text-[9px] text-white/30 uppercase tracking-widest mb-3">Live example</div>
              {[
                { name: "QuickMart", eta: 8,  dot: "bg-emerald-400", fastest: true  },
                { name: "FreshStop", eta: 19, dot: "bg-sky-400",     fastest: false },
                { name: "DayStore",  eta: 34, dot: "bg-stone-500",   fastest: false },
              ].map((v, i) => (
                <div key={i} className={`flex items-center justify-between py-2.5 ${i < 2 ? "border-b border-white/5" : ""}`}>
                  <div className="flex items-center gap-2">
                    <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${v.dot}`} />
                    <span className="text-white/75 text-xs font-medium">{v.name}</span>
                    {v.fastest && <span className="text-[8px] bg-amber-400 text-black font-black px-1.5 py-0.5 rounded-full">FASTEST</span>}
                  </div>
                  <span className="text-white/40 text-xs font-mono">~{v.eta}m</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ══════════════════ CATEGORIES ══════════════════ */}
      <section className="py-16 bg-sand-50">
        <div className="container-app">
          <div className="flex items-center justify-between mb-8">
            <div>
              <p className="section-label mb-1">Browse</p>
              <h2 className="text-3xl font-display text-ink-900">Shop by Category</h2>
            </div>
            <Link to="/market" className="text-sm font-semibold text-brand-600 hover:text-brand-700 flex items-center gap-1">View all →</Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            {categories.length > 0
              ? categories.map((cat, i) => (
                  <Link key={cat._id || i} to="/market"
                    className="cat-card group flex flex-col items-center gap-2.5 p-4 bg-white rounded-2xl border border-ink-100 hover:border-brand-200 hover:shadow-card-hover transition-all duration-200">
                    <div className={`cat-emoji w-12 h-12 rounded-xl bg-gradient-to-br ${cat.bg} flex items-center justify-center text-xl shadow-sm`}>
                      {cat.icon}
                    </div>
                    <span className="text-xs font-semibold text-ink-700 text-center">{cat.name}</span>
                  </Link>
                ))
              : Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton h-28 rounded-2xl" />)
            }
          </div>
        </div>
      </section>

      {/* ══════════════════ FEATURED PRODUCTS ══════════════════ */}
      <section className="py-16 bg-white">
        <div className="container-app">
          <div className="flex items-center justify-between mb-8">
            <div>
              <p className="section-label mb-1">🔥 Just In</p>
              <h2 className="text-3xl font-display text-ink-900">Latest Products</h2>
            </div>
            <Link to="/market" className="text-sm font-semibold text-brand-600 hover:text-brand-700 flex items-center gap-1">All products →</Link>
          </div>

          {loadingFeatured ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[1,2,3,4].map((i) => (
                <div key={i} className="card overflow-hidden">
                  <div className="skeleton aspect-square w-full" />
                  <div className="p-4 space-y-2">
                    <div className="skeleton h-3 w-1/3 rounded" />
                    <div className="skeleton h-4 w-3/4 rounded" />
                    <div className="skeleton h-9 w-full rounded-xl mt-2" />
                  </div>
                </div>
              ))}
            </div>
          ) : featured.length > 0 ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {featured.map((p) => (
                <Link to={`/product/${p._id}`} key={p._id}
                  className="prod-card group card overflow-hidden hover:shadow-card-hover transition-all duration-200 hover:-translate-y-1">
                  <div className="bg-sand-100 aspect-square overflow-hidden relative">
                    {p.image
                      ? <img src={p.image} alt={p.title} className="prod-img w-full h-full object-cover" />
                      : <div className="w-full h-full flex items-center justify-center text-5xl text-ink-200">🛍️</div>
                    }
                    {p.stock < 5 && p.stock > 0 && (
                      <span className="absolute top-2 right-2 bg-red-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">Low Stock</span>
                    )}
                  </div>
                  <div className="p-4">
                    <p className="text-xs text-ink-400 mb-1 truncate">TradeSphere Vendor</p>
                    <h3 className="font-semibold text-ink-900 text-sm line-clamp-2 leading-snug">{p.title}</h3>
                    <div className="flex items-center justify-between mt-3">
                      <span className="text-lg font-bold text-ink-900">₹{p.price?.toLocaleString()}</span>
                      <span className="text-xs font-semibold text-brand-600 opacity-0 group-hover:opacity-100 transition-opacity">View →</span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="text-center py-12 bg-sand-50 rounded-2xl">
              <div className="text-4xl mb-3">🛍️</div>
              <p className="text-ink-500 text-sm">Products will appear here once vendors list them.</p>
              <Link to="/market" className="inline-block mt-4">
                <button className="btn-primary px-6 py-2.5 text-sm">Browse Marketplace →</button>
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* ══════════════════ VENDOR PROMO ══════════════════ */}
      <section className="py-20 bg-[#08080f] relative overflow-hidden">
        <div className="absolute inset-0 grid-dots pointer-events-none opacity-60" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[300px] bg-brand-600/8 blur-[90px] rounded-full pointer-events-none" />

        <div className="container-app relative z-10">
          <div className="flex flex-col md:flex-row items-center justify-between gap-12">
            <div className="max-w-xl">
              <p className="text-brand-400 text-[10px] font-black uppercase tracking-widest mb-3">For Sellers</p>
              <h2 className="text-4xl md:text-5xl font-display text-white leading-tight">
                Grow your business<br />
                <span className="gradient-text italic font-light">without limits.</span>
              </h2>
              <p className="text-white/35 mt-4 leading-relaxed text-sm">
                Set your delivery speed, get ETA-ranked above the competition, and let buyers choose you — automatically.
              </p>
              <div className="flex gap-3 mt-7">
                <Link to="/register"><button className="btn-primary px-7 py-3 shadow-lg shadow-brand-500/25">Start Selling Free →</button></Link>
                <Link to="/how-it-works">
                  <button className="glass-dark hover:bg-white/10 text-white/70 hover:text-white font-semibold px-7 py-3 rounded-xl transition-all text-sm">
                    Learn More
                  </button>
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 w-full max-w-sm">
              {[
                { value: "₹0",   label: "Setup Cost",      icon: "✅" },
                { value: "2.5%", label: "Transaction Fee", icon: "💳" },
                { value: "24hr", label: "Onboarding",      icon: "⚡" },
                { value: "AI",   label: "Trust Score",     icon: "🤖" },
              ].map((s, i) => (
                <div key={i} className="glass-dark hover:bg-white/10 rounded-2xl p-5 text-center transition-all hover:-translate-y-0.5">
                  <span className="text-2xl">{s.icon}</span>
                  <p className="text-2xl font-display font-bold text-white mt-2">{s.value}</p>
                  <p className="text-xs text-white/30 mt-0.5">{s.label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <HowItWorks />
      <BuyerVendorSection />
      <PlatformStats />
      <TrustArchitecture />
      <FinalCTA />
    </div>
  );
};