import { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useCartStore } from "../../store/cartStore";
import { useAuthStore } from "../../store/authStore";
import { useToastStore } from "../../store/toastStore";

export default function Cart() {
  const cart           = useCartStore((s) => s.cart);
  const fetchCart      = useCartStore((s) => s.fetchCart);
  const removeFromCart = useCartStore((s) => s.removeFromCart);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const showToast      = useToastStore((s) => s.showToast);
  const user           = useAuthStore((s) => s.user);
  const navigate       = useNavigate();

  const validCart = cart.filter(item => {
  const productObj = typeof item.productId === "object" && item.productId !== null;
  const id = productObj ? item.productId._id : item.productId;
  return id; // only valid items
});

  useEffect(() => { fetchCart(); }, []);

  const getPrice   = (item) => item.priceAtTime || item.price || item.productId?.price || 0;
  const subtotal   = cart.reduce((sum, item) => sum + getPrice(item) * (item.quantity || 1), 0);
  const shipping   = subtotal > 499 ? 0 : 49;
  const total      = subtotal + shipping;

  /* ── Empty State ── */
  if (cart.length === 0) return (
    <div className="min-h-[80vh] flex items-center justify-center bg-[#f8f8f6]">
      <div className="text-center px-4">
        <div className="w-24 h-24 mx-auto bg-white rounded-3xl flex items-center justify-center text-5xl mb-6 shadow-sm border border-gray-100">🛒</div>
        <h2 className="text-2xl font-bold text-gray-900">Your cart is empty</h2>
        <p className="text-gray-500 mt-2 mb-8 text-sm">Looks like you haven't added anything yet.</p>
        <Link to="/market">
          <button className="px-8 py-3 bg-gray-900 text-white rounded-xl font-semibold hover:bg-gray-700 transition-all active:scale-95">
            Browse Marketplace →
          </button>
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f8f8f6] py-8">
      <div className="max-w-5xl mx-auto px-4">

        {/* Header */}
        <div className="mb-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-gray-400 mb-1">Shopping</p>
          <h1 className="text-3xl font-bold text-gray-900">
            Your Cart
            <span className="text-base font-normal text-gray-400 ml-3">
              ({cart.length} item{cart.length !== 1 ? "s" : ""})
            </span>
          </h1>
        </div>

        {/* Guest notice */}
        {!user && (
          <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-3">
            <span className="text-xl flex-shrink-0 mt-0.5">ℹ️</span>
            <div className="flex-1">
              <p className="text-sm font-semibold text-amber-800">You're shopping as a guest</p>
              <p className="text-xs text-amber-700 mt-0.5">
                <Link to="/login?redirect=/checkout" className="underline font-semibold">Sign in</Link> or{" "}
                <Link to="/register?redirect=/checkout" className="underline font-semibold">create an account</Link> to checkout and save your order history.
              </p>
            </div>
          </div>
        )}

        <div className="flex flex-col lg:flex-row gap-7">

          {/* ── Cart Items ── */}
          <div className="flex-1 space-y-3">
            {cart.map((item) => {
              // productId can be a populated object or plain string
              const productObj   = typeof item.productId === "object" && item.productId !== null ? item.productId : null;
              //const rawProductId = productObj?._id?.toString() || item.productId?.toString() || item._id?.toString();
              const rawProductId = productObj?._id?.toString() || item.productId?.toString();
              if (!rawProductId) return null; // skip invalid item
              const price        = getPrice(item);
              const qty          = item.quantity || 1;
              const stock        = item.stock ?? productObj?.stock ?? 99;
              const name         = item.name || productObj?.title || "Product";
              const imageUrl     = item.imageUrl || productObj?.primaryImage?.imageUrl || null;

              return (
                <div key={item._id}
                  className="bg-white rounded-2xl border border-gray-100 p-4 flex gap-4 items-start hover:border-gray-200 hover:shadow-sm transition-all">

                  {/* Image */}
                  <Link to={`/product/${rawProductId}`}
                    className="w-20 h-20 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center flex-shrink-0 overflow-hidden">
                    {imageUrl
                      ? <img src={imageUrl} alt={name} className="w-full h-full object-cover" />
                      : <span className="text-3xl">🛍️</span>
                    }
                  </Link>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <Link to={`/product/${rawProductId}`}>
                      <h3 className="font-semibold text-gray-900 text-sm leading-snug line-clamp-2 hover:text-orange-600 transition-colors">
                        {name}
                      </h3>
                    </Link>
                    {item.vendor && (
                      <p className="text-xs text-gray-400 mt-0.5">by {item.vendor}</p>
                    )}

                    <div className="flex items-center justify-between mt-3 gap-3 flex-wrap">
                      {/* Qty control */}
                      <div className="flex items-center border-2 border-gray-200 rounded-xl overflow-hidden bg-white">
                        <button
                          onClick={() => {
                            if (qty <= 1) {
                              removeFromCart(rawProductId);
                              showToast({ message: "Removed from cart", type: "info" });
                            } else {
                              updateQuantity(rawProductId, qty - 1);
                            }
                          }}
                          className="w-9 h-9 flex items-center justify-center text-gray-500 hover:bg-gray-50 text-lg transition-colors">
                          −
                        </button>
                        <span className="w-9 h-9 flex items-center justify-center text-sm font-bold text-gray-900">
                          {qty}
                        </span>
                        <button
                          onClick={() => {
                            if (qty >= stock) {
                              showToast({ message: `Only ${stock} in stock`, type: "error" });
                            } else {
                              updateQuantity(rawProductId, qty + 1);
                            }
                          }}
                          className="w-9 h-9 flex items-center justify-center text-gray-500 hover:bg-gray-50 text-lg transition-colors">
                          +
                        </button>
                      </div>

                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <span className="font-bold text-gray-900 text-base">
                            ₹{(price * qty).toLocaleString()}
                          </span>
                          {qty > 1 && (
                            <p className="text-xs text-gray-400">₹{price.toLocaleString()} each</p>
                          )}
                        </div>
                        <button
                          onClick={() => {
                            removeFromCart(rawProductId);
                            showToast({ message: "Removed from cart", type: "info" });
                          }}
                          className="w-8 h-8 rounded-lg bg-red-50 text-red-400 hover:bg-red-100 hover:text-red-600 flex items-center justify-center transition-all"
                          title="Remove item"
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                            <polyline points="3 6 5 6 21 6"/>
                            <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a1 1 0 011-1h4a1 1 0 011 1v2"/>
                          </svg>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}

            <Link to="/market"
              className="flex items-center gap-2 text-sm text-orange-600 hover:text-orange-700 font-semibold mt-2 transition-colors w-fit">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <polyline points="15 18 9 12 15 6"/>
              </svg>
              Continue Shopping
            </Link>
          </div>

          {/* ── Order Summary ── */}
          <div className="w-full lg:w-80 flex-shrink-0">
            <div className="bg-white border border-gray-100 rounded-2xl p-6 sticky top-24 shadow-sm">
              <h2 className="text-lg font-bold text-gray-900 mb-5">Order Summary</h2>

              <div className="space-y-3 text-sm">
                <div className="flex justify-between text-gray-600">
                  <span>Subtotal ({cart.length} item{cart.length !== 1 ? "s" : ""})</span>
                  <span className="font-medium">₹{subtotal.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>Delivery</span>
                  <span className={shipping === 0 ? "text-emerald-600 font-semibold" : "font-medium"}>
                    {shipping === 0 ? "FREE" : `₹${shipping}`}
                  </span>
                </div>

                {shipping > 0 && (
                  <div className="text-xs text-gray-500 bg-gray-50 rounded-xl p-3 border border-gray-100">
                    Add <strong>₹{(500 - subtotal).toLocaleString()}</strong> more to get free delivery
                  </div>
                )}
                {shipping === 0 && (
                  <div className="text-xs text-emerald-700 bg-emerald-50 rounded-xl p-3 border border-emerald-100 font-medium">
                    🎉 You qualify for free delivery!
                  </div>
                )}

                <div className="border-t border-gray-100 pt-4 flex justify-between font-bold text-gray-900 text-base">
                  <span>Total</span>
                  <span>₹{total.toLocaleString()}</span>
                </div>
              </div>

              {user ? (
                <button
                  onClick={() => navigate("/checkout")}
                  className="w-full py-3.5 mt-5 rounded-xl text-sm font-bold text-white transition-all active:scale-[0.98]"
                  style={{ background: "linear-gradient(135deg,#1a1a1a,#3a3a3a)", boxShadow: "0 4px 16px rgba(0,0,0,0.15)" }}
                >
                  Proceed to Checkout →
                </button>
              ) : (
                <div className="mt-5 space-y-2">
                  <Link to="/login?redirect=/checkout">
                    <button className="w-full py-3.5 rounded-xl text-sm font-bold text-white"
                      style={{ background: "linear-gradient(135deg,#1a1a1a,#3a3a3a)" }}>
                      Sign In to Checkout →
                    </button>
                  </Link>
                  <Link to="/register?redirect=/checkout">
                    <button className="w-full py-3 rounded-xl border-2 border-gray-200 text-sm font-semibold text-gray-600 hover:border-gray-400 transition-all">
                      Create Account
                    </button>
                  </Link>
                  <p className="text-center text-xs text-gray-400">Your cart is saved and won't be lost</p>
                </div>
              )}

              <p className="text-center text-xs text-gray-400 mt-4 flex items-center justify-center gap-1.5">
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                  <path d="M7 11V7a5 5 0 0110 0v4"/>
                </svg>
                Secure checkout · Encrypted
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}