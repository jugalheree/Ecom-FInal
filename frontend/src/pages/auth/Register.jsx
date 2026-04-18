// frontend/src/pages/Register.jsx
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, Link } from "react-router-dom";
import { useAuthStore } from "../../store/authStore";
import { useToastStore } from "../../store/toastStore";
import { useCartStore } from "../../store/cartStore";
import api from "../../services/api";
import { z } from "zod";
import { emailOtpSchema, registerSchema, validateWithCache } from "../../lib/validators";

const roles = [
  { value: "BUYER",    label: "Buyer",    desc: "Browse & purchase products", icon: "🛍️" },
  { value: "VENDOR",   label: "Vendor",   desc: "Sell & manage your store",    icon: "🏪" },
  { value: "EMPLOYEE", label: "Delivery", desc: "Deliver orders for a vendor", icon: "🚚" },
];

// Steps: 1=form  2=emailOTP  3=vendorSelect (EMPLOYEE only)
export default function Register() {
  const navigate      = useNavigate();
  const login         = useAuthStore((s) => s.login);
  const showToast     = useToastStore((s) => s.showToast);
  const syncGuestCart = useCartStore((s) => s.syncGuestCartToBackend);

  const [form, setForm] = useState({
    name: "", email: "", phone: "", password: "", confirmPassword: "", role: "BUYER", isB2B: false,
  });
  const [showPwd, setShowPwd]   = useState(false);
  const [showCPwd, setShowCPwd] = useState(false);
  const [loading, setLoading]   = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});

  const [step, setStep]                       = useState(1);
  const [registeredEmail, setRegisteredEmail] = useState("");
  const [emailOtp, setEmailOtp]               = useState("");
  const [otpLoading, setOtpLoading]           = useState(false);
  const [resendCooldown, setResendCooldown]   = useState(0);

  // Step 3 — vendor selection (EMPLOYEE only)
  const [city, setCity]                   = useState("");
  const [vendors, setVendors]             = useState([]);
  const [selectedVendor, setSelectedVendor] = useState(null);
  const [requestSent, setRequestSent]     = useState(false);
  const [aadhaarFile, setAadhaarFile]     = useState(null);
  const [panFile, setPanFile]             = useState(null);

  const { refetch: refetchVendors, isFetching: vendorLoading } = useQuery({
    queryKey: ["delivery-request", "vendors-by-city", city.trim().toLowerCase()],
    queryFn: () => api.get("/api/delivery-requests/vendors-by-city", { params: { city } }).then((res) => res.data?.data || []),
    enabled: false,
    staleTime: 5 * 60 * 1000,
  });

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFieldErrors((prev) => ({ ...prev, [name]: undefined }));
    setForm((f) => ({ ...f, [name]: type === "checkbox" ? checked : value }));
  };

  const startCooldown = () => {
    setResendCooldown(60);
    const t = setInterval(() => setResendCooldown((c) => {
      if (c <= 1) { clearInterval(t); return 0; }
      return c - 1;
    }), 1000);
  };

  // ── Step 1: Register ──────────────────────────────────────────────────
  async function handleRegister(e) {
    e.preventDefault();
    const stepOneSchema = z.object({
      name:            z.string().min(2, "Name must be at least 2 characters"),
      email:           z.string().email("Enter a valid email address"),
      phone:           z.string().optional().or(z.literal("")),
      password:        z.string()
        .min(8, "Password must be at least 8 characters")
        .regex(/[a-zA-Z]/, "Password must contain at least one letter")
        .regex(/[0-9]/, "Password must contain at least one number"),
      confirmPassword: z.string().min(1, "Confirm password is required"),
      role:            z.enum(["BUYER", "VENDOR", "EMPLOYEE"]),
    }).refine((d) => d.password === d.confirmPassword, {
      message: "Passwords do not match",
      path: ["confirmPassword"],
    });
    const validation = validateWithCache(stepOneSchema, form);
    if (!validation.success) {
      setFieldErrors(validation.errors || {});
      const first = Object.values(validation.errors || {})[0]?.[0];
      if (first) showToast({ message: first, type: "error" });
      return;
    }
    setFieldErrors({});

    setLoading(true);
    try {
      const payload = {
        name: form.name,
        email: form.email,
        password: form.password,
        confirmPassword: form.confirmPassword,
        role: form.role,
      };
      if (form.phone) payload.phone = form.phone;
      if (form.role === "BUYER") payload.isB2B = form.isB2B;

      await api.post("/api/auth/register", payload);

      setRegisteredEmail(form.email.trim().toLowerCase());
      setStep(2);
      startCooldown();
      showToast({ message: "OTP sent to your email!", type: "success" });
    } catch (error) {
      showToast({ message: error.response?.data?.message || error.message || "Registration failed", type: "error" });
    } finally {
      setLoading(false);
    }
  }

  // ── Step 2: Verify Email OTP ──────────────────────────────────────────
  async function handleVerifyEmail(e) {
    e.preventDefault();
    const validation = validateWithCache(emailOtpSchema, { otp: emailOtp });
    if (!validation.success) {
      showToast({ message: validation.errors?.otp?.[0] || "Enter the 6-digit OTP", type: "error" });
      return;
    }
    setOtpLoading(true);
    try {
      const res = await api.post("/api/auth/verify-email/confirm", { email: registeredEmail, otp: emailOtp });
      const { data } = res.data;
      login({ user: data.user, role: data.user.role });
      try { await syncGuestCart(); } catch {}
      if (form.role === "EMPLOYEE") {
        setStep(3);
        showToast({ message: "Email verified! Now select your vendor.", type: "success" });
      } else {
        showToast({ message: "Email verified! Welcome to TradeSphere 🎉", type: "success" });
        navigate(form.role === "VENDOR" ? "/vendor/setup" : "/market");
      }
    } catch (error) {
      showToast({ message: error.response?.data?.message || "Invalid or expired OTP", type: "error" });
    } finally { setOtpLoading(false); }
  }

  async function handleResendOTP() {
    if (resendCooldown > 0) return;
    try {
      await api.post("/api/auth/verify-email/send", { email: registeredEmail });
      showToast({ message: "OTP resent to your email", type: "success" });
      startCooldown();
    } catch { showToast({ message: "Failed to resend OTP. Try again.", type: "error" }); }
  }

  // ── Step 3: Vendor selection (EMPLOYEE only) ──────────────────────────
  const searchVendors = async () => {
    if (!city.trim()) { showToast({ message: "Enter a city name", type: "error" }); return; }
    try {
      const res = await refetchVendors();
      const foundVendors = res.data || [];
      setVendors(foundVendors);
      if (!foundVendors.length) showToast({ message: "No vendors found in this city", type: "info" });
    } catch { showToast({ message: "Failed to fetch vendors", type: "error" }); }
  };

  const sendRequest = async () => {
    if (!selectedVendor) { showToast({ message: "Please select a vendor", type: "error" }); return; }
    if (!aadhaarFile)    { showToast({ message: "Aadhaar card image is required", type: "error" }); return; }
    if (!panFile)        { showToast({ message: "PAN card image is required", type: "error" }); return; }
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append("vendorId", selectedVendor._id);
      formData.append("aadhaar", aadhaarFile);
      formData.append("pan", panFile);
      await api.post("/api/delivery-requests/request", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setRequestSent(true);
      showToast({ message: "Request sent! Awaiting vendor then admin approval.", type: "success" });
    } catch (err) {
      showToast({ message: err.response?.data?.message || "Failed to send request", type: "error" });
    } finally { setLoading(false); }
  };

  // ── Shared left panel ─────────────────────────────────────────────────
  const LeftPanel = () => (
    <div className="hidden lg:flex flex-col justify-between w-[42%] bg-gradient-to-br from-navy-950 via-ink-950 to-ink-900 p-12 relative overflow-hidden">
      <div className="absolute top-0 right-0 w-72 h-72 bg-brand-500/10 rounded-full -translate-y-1/3 translate-x-1/3 blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-64 h-64 bg-navy-500/10 rounded-full translate-y-1/2 -translate-x-1/2 blur-3xl pointer-events-none" />
      <Link to="/" className="relative z-10 flex items-center gap-2.5">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 flex items-center justify-center shadow-brand">
          <span className="text-white font-display font-bold italic">T</span>
        </div>
        <span className="text-xl font-display font-bold text-white">Trade<span className="text-brand-400">Sphere</span></span>
      </Link>
      <div className="relative z-10 space-y-6">
        <h2 className="text-4xl font-display font-bold text-white leading-tight">
          Your marketplace<br /><span className="text-brand-400 italic font-light">journey starts here.</span>
        </h2>
        <p className="text-ink-400 text-sm leading-relaxed max-w-xs">Whether you're shopping, selling, or delivering — TradeSphere gives you the tools to succeed.</p>
        <div className="space-y-3 pt-2">
          {[
            { icon: "🔒", text: "Escrow-protected payments" },
            { icon: "🤖", text: "AI Trust Score for every product" },
            { icon: "📊", text: "Real-time analytics dashboard" },
            { icon: "🚚", text: "Smart delivery management" },
          ].map((f, i) => (
            <div key={i} className="flex items-center gap-3 text-sm text-ink-300">
              <span className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center flex-shrink-0">{f.icon}</span>
              {f.text}
            </div>
          ))}
        </div>
      </div>
      <p className="relative z-10 text-xs text-ink-500">© {new Date().getFullYear()} TradeSphere.</p>
    </div>
  );

  // ── Render: Step 3 Request Sent (EMPLOYEE) ────────────────────────────
  if (step === 3 && requestSent) return (
    <div className="min-h-screen flex"><LeftPanel />
      <div className="flex-1 flex items-center justify-center p-6 bg-sand-50">
        <div className="w-full max-w-md text-center card p-8">
          <div className="text-5xl mb-4">🎉</div>
          <h2 className="text-2xl font-display font-bold text-ink-900 mb-2">Request Sent!</h2>
          <p className="text-ink-500 text-sm mb-1">Your request has been sent to <strong>{selectedVendor?.shopName}</strong>.</p>
          <p className="text-ink-400 text-sm mb-6">
            Your request goes through two stages of approval:<br />
            <span className="font-semibold text-ink-600">1. Vendor approval</span> → <span className="font-semibold text-ink-600">2. Admin approval</span><br />
            You'll be notified once both approve.
          </p>
          <button onClick={() => navigate("/delivery/dashboard")} className="btn-primary w-full">Go to Dashboard</button>
        </div>
      </div>
    </div>
  );

  // ── Render: Step 3 Vendor Selection (EMPLOYEE) ────────────────────────
  if (step === 3) return (
    <div className="min-h-screen flex"><LeftPanel />
      <div className="flex-1 flex items-center justify-center p-6 bg-sand-50 overflow-y-auto">
        <div className="w-full max-w-md py-8">
          <div className="card p-6">
            <div className="mb-5">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-2xl">🚚</span>
                <h2 className="text-xl font-display font-bold text-ink-900">Select Your Vendor</h2>
              </div>
              <p className="text-ink-500 text-sm">Search for the vendor you'll be delivering for.</p>
            </div>
            <div className="p-3 mb-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800">
              <strong>Two-step approval:</strong> Your request will first be reviewed by the vendor, then by our admin team before you're activated.
            </div>
            <div className="mb-4">
              <label className="block text-xs font-semibold text-ink-600 mb-1.5">Your City</label>
              <div className="flex gap-2">
                <input
                  type="text" value={city}
                  onChange={e => setCity(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && searchVendors()}
                  placeholder="e.g. Mumbai, Ahmedabad..."
                  className="input-base flex-1"
                />
                <button onClick={searchVendors} disabled={vendorLoading} className="btn-primary px-4 flex-shrink-0">
                  {vendorLoading ? "..." : "Search"}
                </button>
              </div>
            </div>
            {vendors.length > 0 && (
              <div className="mb-4">
                <p className="text-xs font-semibold text-ink-500 mb-2">{vendors.length} vendor{vendors.length !== 1 ? "s" : ""} found in {city}</p>
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {vendors.map(v => (
                    <button key={v._id} onClick={() => setSelectedVendor(v)}
                      className={`w-full text-left p-3 rounded-xl border-2 transition-all ${selectedVendor?._id === v._id ? "border-brand-500 bg-brand-50" : "border-ink-100 hover:border-brand-200 bg-white"}`}>
                      <p className="font-semibold text-sm text-ink-900">{v.shopName}</p>
                      <p className="text-xs text-ink-400 mt-0.5">{v.businessType}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {selectedVendor && (
              <div className="p-3 bg-green-50 border border-green-200 rounded-xl mb-4 text-sm">
                <p className="font-semibold text-green-800">✓ Selected: {selectedVendor.shopName}</p>
                <p className="text-green-600 text-xs mt-0.5">Click "Send Request" to submit for vendor + admin approval.</p>
              </div>
            )}

            {/* KYC Document Upload */}
            <div className="mb-4 space-y-3">
              <p className="text-xs font-bold text-ink-700 uppercase tracking-wide">KYC Documents Required</p>
              <div>
                <label className="block text-xs font-semibold text-ink-600 mb-1">
                  Aadhaar Card <span className="text-red-500">*</span>
                </label>
                <label className={`flex flex-col items-center justify-center gap-1.5 cursor-pointer border-2 border-dashed rounded-xl h-20 transition-all ${aadhaarFile ? "border-green-400 bg-green-50" : "border-ink-200 hover:border-brand-400 hover:bg-brand-50"}`}>
                  {aadhaarFile
                    ? <><span className="text-green-600 text-lg">✓</span><span className="text-xs font-semibold text-green-700 truncate max-w-[180px]">{aadhaarFile.name}</span></>
                    : <><span className="text-ink-300 text-xl">🪪</span><span className="text-xs text-ink-400 font-semibold">Upload Aadhaar (JPEG/PNG)</span></>
                  }
                  <input type="file" accept="image/jpeg,image/jpg,image/png,image/webp" className="sr-only"
                    onChange={e => { if (e.target.files?.[0]) setAadhaarFile(e.target.files[0]); }} />
                </label>
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink-600 mb-1">
                  PAN Card <span className="text-red-500">*</span>
                </label>
                <label className={`flex flex-col items-center justify-center gap-1.5 cursor-pointer border-2 border-dashed rounded-xl h-20 transition-all ${panFile ? "border-green-400 bg-green-50" : "border-ink-200 hover:border-brand-400 hover:bg-brand-50"}`}>
                  {panFile
                    ? <><span className="text-green-600 text-lg">✓</span><span className="text-xs font-semibold text-green-700 truncate max-w-[180px]">{panFile.name}</span></>
                    : <><span className="text-ink-300 text-xl">💳</span><span className="text-xs text-ink-400 font-semibold">Upload PAN Card (JPEG/PNG)</span></>
                  }
                  <input type="file" accept="image/jpeg,image/jpg,image/png,image/webp" className="sr-only"
                    onChange={e => { if (e.target.files?.[0]) setPanFile(e.target.files[0]); }} />
                </label>
              </div>
            </div>
            <button onClick={sendRequest} disabled={!selectedVendor || !aadhaarFile || !panFile || loading} className="btn-primary w-full disabled:opacity-50">
              {loading ? "Sending..." : (!aadhaarFile || !panFile) ? "Upload KYC docs to continue" : "Send Request →"}
            </button>
            <button onClick={() => navigate("/delivery/dashboard")} className="w-full mt-2 text-sm text-ink-400 hover:text-ink-600 text-center py-2">
              Skip for now — I'll select a vendor later
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  // ── Render: Step 2 Email OTP ──────────────────────────────────────────
  if (step === 2) return (
    <div className="min-h-screen flex"><LeftPanel />
      <div className="flex-1 flex items-center justify-center p-6 bg-sand-50">
        <div className="w-full max-w-md py-8">
          <Link to="/" className="lg:hidden flex items-center gap-2.5 mb-8">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 flex items-center justify-center shadow-brand">
              <span className="text-white font-display font-bold italic text-sm">T</span>
            </div>
            <span className="text-lg font-display font-bold text-ink-900">Trade<span className="text-brand-600">Sphere</span></span>
          </Link>

          {/* Progress */}
          <div className="flex items-center gap-2 mb-8">
            <div className="flex items-center gap-1.5">
              <div className="w-7 h-7 rounded-full bg-brand-500 flex items-center justify-center text-white text-xs font-bold">✓</div>
              <span className="text-xs font-semibold text-brand-600">Account</span>
            </div>
            <div className="flex-1 h-0.5 bg-brand-500 rounded" />
            <div className="flex items-center gap-1.5">
              <div className="w-7 h-7 rounded-full bg-brand-500 flex items-center justify-center text-white text-xs font-bold">2</div>
              <span className="text-xs font-semibold text-brand-600">Verify Email</span>
            </div>
            <div className="flex-1 h-0.5 bg-ink-100 rounded" />
            <div className="flex items-center gap-1.5">
              <div className="w-7 h-7 rounded-full bg-ink-100 flex items-center justify-center text-ink-400 text-xs font-bold">3</div>
              <span className="text-xs font-semibold text-ink-400">Done</span>
            </div>
          </div>

          <div className="card p-8">
            <div className="text-center mb-6">
              <div className="w-16 h-16 rounded-2xl bg-brand-50 flex items-center justify-center mx-auto mb-4 text-3xl">📧</div>
              <h1 className="text-2xl font-display font-bold text-ink-900 mb-1">Verify your email</h1>
              <p className="text-ink-500 text-sm leading-relaxed">
                We sent a 6-digit code to<br />
                <span className="font-semibold text-ink-700">{registeredEmail}</span>
              </p>
            </div>
            <form onSubmit={handleVerifyEmail} className="space-y-5">
              <div>
                <label className="block text-xs font-semibold text-ink-600 mb-2">Enter OTP</label>
                <input
                  type="text" inputMode="numeric" maxLength={6} value={emailOtp} autoFocus
                  onChange={(e) => setEmailOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="• • • • • •"
                  className="input-base w-full text-center text-2xl font-bold tracking-[0.5em] py-4"
                />
                <p className="text-xs text-ink-400 mt-2 text-center">This code expires in 10 minutes</p>
              </div>
              <button type="submit" disabled={otpLoading || emailOtp.length !== 6} className="btn-primary w-full disabled:opacity-60">
                {otpLoading ? "Verifying..." : "Verify & Continue →"}
              </button>
            </form>
            <div className="mt-5 text-center">
              <p className="text-sm text-ink-500">
                Didn't receive the code?{" "}
                {resendCooldown > 0
                  ? <span className="text-ink-400">Resend in {resendCooldown}s</span>
                  : <button onClick={handleResendOTP} className="text-brand-600 font-semibold hover:underline">Resend OTP</button>}
              </p>
              <button
                onClick={() => { setStep(1); setEmailOtp(""); }}
                className="mt-3 text-xs text-ink-400 hover:text-ink-600"
              >
                ← Back to registration
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  // ── Render: Step 1 Registration Form ─────────────────────────────────
  const pwdMatch    = form.confirmPassword && form.password === form.confirmPassword;
  const pwdMismatch = form.confirmPassword && form.password !== form.confirmPassword;

  const pwdRules = [
    { label: "At least 8 characters",  met: form.password.length >= 8 },
    { label: "At least one letter",    met: /[a-zA-Z]/.test(form.password) },
    { label: "At least one number",    met: /[0-9]/.test(form.password) },
  ];

  return (
    <div className="min-h-screen flex">
      <LeftPanel />
      <div className="flex-1 flex items-center justify-center p-6 bg-sand-50 overflow-y-auto">
        <div className="w-full max-w-md py-8">
          <Link to="/" className="lg:hidden flex items-center gap-2.5 mb-8">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 flex items-center justify-center shadow-brand">
              <span className="text-white font-display font-bold italic text-sm">T</span>
            </div>
            <span className="text-lg font-display font-bold text-ink-900">Trade<span className="text-brand-600">Sphere</span></span>
          </Link>

          <h1 className="text-3xl font-display font-bold text-ink-900 mb-1">Create account</h1>
          <p className="text-ink-500 text-sm mb-8">Already have one? <Link to="/login" className="text-brand-600 font-semibold hover:underline">Sign in</Link></p>

          {/* Role selector */}
          <div className="grid grid-cols-3 gap-2 mb-6">
            {roles.map((r) => (
              <button key={r.value} type="button" onClick={() => setForm((f) => ({ ...f, role: r.value }))}
                className={`p-3 rounded-xl border-2 text-center transition-all ${form.role === r.value ? "border-brand-500 bg-brand-50 shadow-sm" : "border-ink-100 hover:border-brand-200 bg-white"}`}>
                <span className="text-xl block mb-1">{r.icon}</span>
                <span className={`text-xs font-bold block ${form.role === r.value ? "text-brand-700" : "text-ink-600"}`}>{r.label}</span>
                <span className="text-[10px] text-ink-400 leading-tight block mt-0.5">{r.desc}</span>
              </button>
            ))}
          </div>

          {form.role === "EMPLOYEE" && (
            <div className="mb-5 p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800">
              <strong>How it works:</strong> After verifying your email, you'll select a vendor. Your request must be approved by both the <strong>vendor</strong> and our <strong>admin team</strong> before you can start deliveries.
            </div>
          )}

          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-ink-600 mb-1.5">Full Name *</label>
              <input name="name" value={form.name} onChange={handleChange} placeholder="Your full name" className={`input-base w-full ${fieldErrors.name ? "border-red-400" : ""}`} required />
              {fieldErrors.name && <p className="text-xs text-red-500 mt-1">{fieldErrors.name[0]}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-600 mb-1.5">
                Email * <span className="text-ink-400 font-normal">(a verification OTP will be sent)</span>
              </label>
              <input name="email" type="email" value={form.email} onChange={handleChange} placeholder="you@example.com" className={`input-base w-full ${fieldErrors.email ? "border-red-400" : ""}`} required />
              {fieldErrors.email && <p className="text-xs text-red-500 mt-1">{fieldErrors.email[0]}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-600 mb-1.5">
                Phone <span className="text-ink-400 font-normal">(optional)</span>
              </label>
              <input name="phone" value={form.phone} onChange={handleChange} placeholder="10-digit mobile number" className={`input-base w-full ${fieldErrors.phone ? "border-red-400" : ""}`} />
              {fieldErrors.phone && <p className="text-xs text-red-500 mt-1">{fieldErrors.phone[0]}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-600 mb-1.5">Password *</label>
              <div className="relative">
                <input name="password" type={showPwd ? "text" : "password"} value={form.password} onChange={handleChange} placeholder="Min 8 characters, letters & numbers" className={`input-base w-full pr-10 ${fieldErrors.password ? "border-red-400" : ""}`} required />
                <button type="button" tabIndex={-1} onClick={() => setShowPwd(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-400 hover:text-ink-600 text-sm">
                  {showPwd ? "🙈" : "👁️"}
                </button>
              </div>
              {form.password && (
                <div className="mt-2 space-y-1">
                  {pwdRules.map((r) => (
                    <p key={r.label} className={`text-xs flex items-center gap-1.5 ${r.met ? "text-green-600" : "text-ink-400"}`}>
                      <span>{r.met ? "✓" : "○"}</span>{r.label}
                    </p>
                  ))}
                </div>
              )}
              {fieldErrors.password && <p className="text-xs text-red-500 mt-1">{fieldErrors.password[0]}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-600 mb-1.5">Confirm Password *</label>
              <div className="relative">
                <input
                  name="confirmPassword" type={showCPwd ? "text" : "password"}
                  value={form.confirmPassword} onChange={handleChange}
                  placeholder="Re-enter your password" required
                  className={`input-base w-full pr-10 ${pwdMismatch ? "border-red-400 focus:ring-red-300" : pwdMatch ? "border-green-400 focus:ring-green-300" : ""}`}
                />
                <button type="button" tabIndex={-1} onClick={() => setShowCPwd(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-400 hover:text-ink-600 text-sm">
                  {showCPwd ? "🙈" : "👁️"}
                </button>
              </div>
              {pwdMismatch && <p className="text-xs text-red-500 mt-1">✗ Passwords do not match</p>}
              {pwdMatch    && <p className="text-xs text-green-600 mt-1">✓ Passwords match</p>}
              {fieldErrors.confirmPassword && <p className="text-xs text-red-500 mt-1">{fieldErrors.confirmPassword[0]}</p>}
            </div>

            {form.role === "BUYER" && (
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" name="isB2B" checked={form.isB2B} onChange={handleChange} className="rounded" />
                <span className="text-sm text-ink-600">I'm a B2B buyer (bulk purchases)</span>
              </label>
            )}

            {form.email && (
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-700">
                📧 A 6-digit OTP will be sent to <strong>{form.email}</strong> to verify your account.
              </div>
            )}

            <button type="submit" disabled={loading} className="btn-primary w-full mt-2 disabled:opacity-60">
              {loading ? "Creating account..." : "Create Account & Verify →"}
            </button>
          </form>

          <p className="text-xs text-center text-ink-400 mt-6">
            By registering, you agree to our{" "}
            <Link to="/terms" className="text-brand-600 hover:underline">Terms of Service</Link> and{" "}
            <Link to="/privacy" className="text-brand-600 hover:underline">Privacy Policy</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
