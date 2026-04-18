import nodemailer from "nodemailer";

// ── Create transporter ────────────────────────────────────────────────────
// Supports SMTP (production) and Ethereal (dev auto-test accounts)
const createTransporter = () => {
  if (process.env.SMTP_HOST) {
    return nodemailer.createTransport({
      host:   process.env.SMTP_HOST,
      port:   Number(process.env.SMTP_PORT) || 587,
      secure: process.env.SMTP_SECURE === "true",
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }
  // Development fallback — logs email to console instead of sending
  return nodemailer.createTransport({ jsonTransport: true });
};

const transporter = createTransporter();
const FROM = process.env.EMAIL_FROM || "TradeSphere <noreply@tradesphere.in>";

const sendMail = async ({ to, subject, html, text }) => {
  try {
    const info = await transporter.sendMail({ from: FROM, to, subject, html, text });
    if (!process.env.SMTP_HOST) {
      const parsed = typeof info.message === "string" ? JSON.parse(info.message) : info;
      console.log("\n📧 [DEV EMAIL — not sent]");
      console.log("  To     :", to);
      console.log("  Subject:", subject);
      console.log("  Body   :", text || html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
      console.log("");
    }
    return info;
  } catch (err) {
    console.error("[Email] Failed to send email to", to, "|", err.message);
    throw err;
  }
};

// ── Password Reset ────────────────────────────────────────────────────────
export const sendPasswordResetEmail = async (email, name, resetUrl) => {
  const subject = "Reset your TradeSphere password";

  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f5f4f0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 16px">
    <tr><td align="center">
      <table width="100%" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,.08)">

        <!-- Header -->
        <tr><td style="background:linear-gradient(135deg,#1a1a2e,#16213e);padding:32px 40px;text-align:center">
          <div style="display:inline-flex;align-items:center;gap:10px">
            <div style="width:40px;height:40px;background:linear-gradient(135deg,#6366f1,#4f46e5);border-radius:10px;display:inline-block;text-align:center;line-height:40px;font-weight:700;color:#fff;font-style:italic">T</div>
            <span style="font-size:20px;font-weight:700;color:#fff">Trade<span style="color:#818cf8">Sphere</span></span>
          </div>
        </td></tr>

        <!-- Body -->
        <tr><td style="padding:40px 40px 32px">
          <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#111827">Reset your password</h1>
          <p style="margin:0 0 24px;color:#6b7280;font-size:15px;line-height:1.6">
            Hi ${name || "there"}, we received a request to reset the password for your TradeSphere account.
            Click the button below to choose a new password.
          </p>

          <div style="text-align:center;margin:32px 0">
            <a href="${resetUrl}" style="display:inline-block;background:linear-gradient(135deg,#6366f1,#4f46e5);color:#fff;text-decoration:none;padding:14px 36px;border-radius:10px;font-weight:600;font-size:15px;letter-spacing:0.3px">
              Reset Password →
            </a>
          </div>

          <p style="margin:24px 0 0;color:#9ca3af;font-size:13px;line-height:1.6">
            This link expires in <strong>15 minutes</strong>. If you didn't request this, you can safely ignore this email — your password won't change.
          </p>
          <p style="margin:12px 0 0;color:#9ca3af;font-size:13px;word-break:break-all">
            Or paste this URL in your browser:<br>
            <a href="${resetUrl}" style="color:#6366f1">${resetUrl}</a>
          </p>
        </td></tr>

        <!-- Footer -->
        <tr><td style="background:#f9fafb;border-top:1px solid #f3f4f6;padding:20px 40px;text-align:center">
          <p style="margin:0;color:#9ca3af;font-size:12px">
            © ${new Date().getFullYear()} TradeSphere. All rights reserved.<br>
            This email was sent to ${email}
          </p>
        </td></tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;

  const text = `Hi ${name || "there"},\n\nReset your TradeSphere password by visiting:\n${resetUrl}\n\nThis link expires in 15 minutes.\n\nIf you didn't request this, ignore this email.`;

  return sendMail({ to: email, subject, html, text });
};

// ── Order Confirmation ────────────────────────────────────────────────────
export const sendOrderConfirmationEmail = async (email, name, order) => {
  const subject = `Order Confirmed — #${order.orderNumber || order._id}`;

  const itemsHtml = (order.items || [])
    .map(
      (item) => `
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #f3f4f6;color:#374151;font-size:14px">${item.title || "Product"}</td>
        <td style="padding:10px 0;border-bottom:1px solid #f3f4f6;color:#374151;font-size:14px;text-align:right">×${item.quantity}</td>
        <td style="padding:10px 0;border-bottom:1px solid #f3f4f6;color:#374151;font-size:14px;text-align:right">₹${((item.priceAtPurchase || 0) * item.quantity).toLocaleString()}</td>
      </tr>`
    )
    .join("");

  const html = `
<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background:#f5f4f0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 16px">
    <tr><td align="center">
      <table width="100%" style="max-width:520px;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,.08)">
        <tr><td style="background:linear-gradient(135deg,#1a1a2e,#16213e);padding:28px 40px;text-align:center">
          <span style="font-size:18px;font-weight:700;color:#fff">Trade<span style="color:#818cf8">Sphere</span></span>
        </td></tr>
        <tr><td style="padding:36px 40px">
          <h2 style="margin:0 0 4px;color:#111827;font-size:20px">Order Confirmed! 🎉</h2>
          <p style="margin:0 0 24px;color:#6b7280;font-size:14px">Hi ${name || "there"}, your order has been placed successfully.</p>
          <table width="100%" cellpadding="0" cellspacing="0">
            <tr>
              <th style="text-align:left;padding-bottom:8px;color:#9ca3af;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.05em">Item</th>
              <th style="text-align:right;padding-bottom:8px;color:#9ca3af;font-size:12px;font-weight:600;text-transform:uppercase">Qty</th>
              <th style="text-align:right;padding-bottom:8px;color:#9ca3af;font-size:12px;font-weight:600;text-transform:uppercase">Amount</th>
            </tr>
            ${itemsHtml}
            <tr>
              <td colspan="2" style="padding-top:12px;font-weight:700;color:#111827;font-size:15px">Total</td>
              <td style="padding-top:12px;font-weight:700;color:#4f46e5;font-size:16px;text-align:right">₹${(order.totalAmount || 0).toLocaleString()}</td>
            </tr>
          </table>
        </td></tr>
        <tr><td style="background:#f9fafb;border-top:1px solid #f3f4f6;padding:20px 40px;text-align:center">
          <p style="margin:0;color:#9ca3af;font-size:12px">© ${new Date().getFullYear()} TradeSphere. All rights reserved.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  const text = `Hi ${name || "there"},\n\nYour order has been confirmed!\nOrder Total: ₹${(order.totalAmount || 0).toLocaleString()}\n\nThank you for shopping on TradeSphere.`;

  return sendMail({ to: email, subject, html, text });
};

// ── Email OTP Verification ────────────────────────────────────────────────
export const sendEmailOTP = async (email, name, otp) => {
  const subject = "Verify your TradeSphere email";

  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f5f4f0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 16px">
    <tr><td align="center">
      <table width="100%" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,.08)">
        <tr><td style="background:linear-gradient(135deg,#1a1a2e,#16213e);padding:32px 40px;text-align:center">
          <span style="font-size:20px;font-weight:700;color:#fff">Trade<span style="color:#818cf8">Sphere</span></span>
        </td></tr>
        <tr><td style="padding:40px 40px 32px;text-align:center">
          <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#111827">Verify your email</h1>
          <p style="margin:0 0 32px;color:#6b7280;font-size:15px;line-height:1.6">Hi ${name || "there"}, use the code below to verify your email address.</p>
          <div style="display:inline-block;background:linear-gradient(135deg,#6366f1,#4f46e5);border-radius:16px;padding:20px 48px;margin:0 0 24px">
            <span style="font-size:36px;font-weight:800;letter-spacing:12px;color:#ffffff;font-family:monospace">${otp}</span>
          </div>
          <p style="margin:0;color:#9ca3af;font-size:13px;line-height:1.6">
            This code expires in <strong>10 minutes</strong>. If you didn't request this, ignore this email.
          </p>
        </td></tr>
        <tr><td style="background:#f9fafb;border-top:1px solid #f3f4f6;padding:20px 40px;text-align:center">
          <p style="margin:0;color:#9ca3af;font-size:12px">© ${new Date().getFullYear()} TradeSphere. All rights reserved.<br>This email was sent to ${email}</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  const text = `Hi ${name || "there"},\n\nYour TradeSphere email verification code is: ${otp}\n\nThis code expires in 10 minutes.\n\nIf you didn't request this, ignore this email.`;

  return sendMail({ to: email, subject, html, text });
};

// ── Order Delivered ───────────────────────────────────────────────────────
export const sendOrderDeliveredEmail = async (email, name, order) => {
  const subject = `Order Delivered — #${order.orderNumber || order._id}`;

  const html = `
<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background:#f5f4f0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 16px">
    <tr><td align="center">
      <table width="100%" style="max-width:520px;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,.08)">
        <tr><td style="background:linear-gradient(135deg,#1a1a2e,#16213e);padding:28px 40px;text-align:center">
          <span style="font-size:18px;font-weight:700;color:#fff">Trade<span style="color:#818cf8">Sphere</span></span>
        </td></tr>
        <tr><td style="padding:36px 40px;text-align:center">
          <div style="width:72px;height:72px;background:linear-gradient(135deg,#22c55e,#16a34a);border-radius:50%;margin:0 auto 20px;display:flex;align-items:center;justify-content:center;font-size:32px;line-height:72px">✓</div>
          <h2 style="margin:0 0 8px;color:#111827;font-size:22px;font-weight:700">Your order has arrived! 📦</h2>
          <p style="margin:0 0 24px;color:#6b7280;font-size:14px;line-height:1.6">Hi ${name || "there"}, your order <strong>#${order.orderNumber || order._id}</strong> has been delivered successfully.</p>
          <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;padding:16px 20px;margin:0 0 20px;text-align:left">
            <p style="margin:0 0 4px;font-size:13px;color:#15803d;font-weight:600">Order Total</p>
            <p style="margin:0;font-size:22px;font-weight:800;color:#166534">₹${(order.totalAmount || 0).toLocaleString()}</p>
          </div>
          <p style="margin:0;color:#9ca3af;font-size:13px">We hope you love your purchase! Don't forget to leave a review.</p>
        </td></tr>
        <tr><td style="background:#f9fafb;border-top:1px solid #f3f4f6;padding:20px 40px;text-align:center">
          <p style="margin:0;color:#9ca3af;font-size:12px">© ${new Date().getFullYear()} TradeSphere. All rights reserved.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  const text = `Hi ${name || "there"},\n\nGreat news! Your TradeSphere order #${order.orderNumber || order._id} has been delivered.\nOrder Total: ₹${(order.totalAmount || 0).toLocaleString()}\n\nWe hope you love your purchase!`;

  return sendMail({ to: email, subject, html, text });
};
// ── Vendor: New Order Notification ───────────────────────────────────────
export const sendVendorNewOrderEmail = async (email, vendorName, { order, items }) => {
  const subject = `New order received — #${order.orderNumber || order._id}`;

  const itemRows = items.map(i =>
    `<tr>
      <td style="padding:8px 12px;border-bottom:1px solid #f3f4f6;font-size:14px;color:#374151">${i.title || "Product"}</td>
      <td style="padding:8px 12px;border-bottom:1px solid #f3f4f6;font-size:14px;color:#374151;text-align:center">${i.quantity}</td>
      <td style="padding:8px 12px;border-bottom:1px solid #f3f4f6;font-size:14px;color:#374151;text-align:right">₹${(i.priceAtPurchase * i.quantity).toFixed(2)}</td>
    </tr>`
  ).join("");

  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f5f4f0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 16px">
    <tr><td align="center">
      <table width="100%" style="max-width:540px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,.08)">
        <tr><td style="background:linear-gradient(135deg,#1a1a2e,#16213e);padding:28px 40px;text-align:center">
          <span style="font-size:18px;font-weight:700;color:#fff">Trade<span style="color:#818cf8">Sphere</span></span>
        </td></tr>
        <tr><td style="padding:36px 40px 24px">
          <div style="width:64px;height:64px;background:linear-gradient(135deg,#6366f1,#4f46e5);border-radius:50%;margin:0 0 20px;display:flex;align-items:center;justify-content:center;font-size:28px;line-height:64px">🛒</div>
          <h2 style="margin:0 0 8px;color:#111827;font-size:22px;font-weight:700">New Order Received!</h2>
          <p style="margin:0 0 24px;color:#6b7280;font-size:14px;line-height:1.6">Hi ${vendorName || "there"}, you have a new order on TradeSphere. Please prepare the items for dispatch.</p>
          <div style="background:#f5f3ff;border:1px solid #ddd6fe;border-radius:12px;padding:16px 20px;margin:0 0 20px">
            <p style="margin:0 0 4px;font-size:12px;color:#7c3aed;font-weight:600;text-transform:uppercase;letter-spacing:.5px">Order ID</p>
            <p style="margin:0;font-size:18px;font-weight:700;color:#4f46e5">#${order.orderNumber || order._id}</p>
          </div>
          <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e5e7eb;border-radius:10px;overflow:hidden;margin:0 0 20px">
            <thead>
              <tr style="background:#f9fafb">
                <th style="padding:10px 12px;text-align:left;font-size:12px;color:#6b7280;font-weight:600;text-transform:uppercase">Item</th>
                <th style="padding:10px 12px;text-align:center;font-size:12px;color:#6b7280;font-weight:600;text-transform:uppercase">Qty</th>
                <th style="padding:10px 12px;text-align:right;font-size:12px;color:#6b7280;font-weight:600;text-transform:uppercase">Amount</th>
              </tr>
            </thead>
            <tbody>${itemRows}</tbody>
          </table>
          <p style="margin:0;color:#6b7280;font-size:13px">Log in to your vendor dashboard to manage this order and mark it for dispatch.</p>
        </td></tr>
        <tr><td style="background:#f9fafb;border-top:1px solid #f3f4f6;padding:20px 40px;text-align:center">
          <p style="margin:0;color:#9ca3af;font-size:12px">© ${new Date().getFullYear()} TradeSphere. All rights reserved.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  const text = `Hi ${vendorName || "there"},\n\nYou have a new order #${order.orderNumber || order._id} on TradeSphere.\n\nItems:\n${items.map(i => `- ${i.title} x${i.quantity} = ₹${(i.priceAtPurchase * i.quantity).toFixed(2)}`).join("\n")}\n\nLog in to your vendor dashboard to manage this order.`;

  return sendMail({ to: email, subject, html, text });
};
