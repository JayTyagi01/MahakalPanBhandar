import type { Order } from "./catalog";
import { sendEmail, type EmailMessage } from "./email";

const shopAdminEmail = "p220600361@gmail.com";

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character] ?? character);
}

function formatMoney(amount: number) {
  return `₹${amount.toLocaleString("en-IN")}`;
}

function paymentDescription(order: Order) {
  if (order.paymentMethod === "cod") return "Cash on delivery (payment due at delivery)";
  return `Paid online via ${order.paymentMethod === "upi" ? "UPI" : "Razorpay"}`;
}

function adminRecipients() {
  const configuredAdmins = (process.env.ADMIN_EMAILS || "").split(",").map((email) => email.trim());
  return [...new Set([shopAdminEmail, ...configuredAdmins]
    .filter((email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    .map((email) => email.toLowerCase()))];
}

function orderItemsText(order: Order) {
  return order.items.map((item) =>
    `${item.name} × ${item.quantity} — ${formatMoney(item.price * item.quantity)}`,
  ).join("\n");
}

function orderItemsHtml(order: Order) {
  return order.items.map((item) =>
    `<li>${escapeHtml(item.name)} × ${item.quantity} — ${formatMoney(item.price * item.quantity)}</li>`,
  ).join("");
}

function orderDetailsText(order: Order) {
  return [
    `Order: ${order.id}`,
    `Status: ${order.status}`,
    `Payment: ${paymentDescription(order)}`,
    `Customer: ${order.customer.name}`,
    `Email: ${order.customer.email}`,
    `Phone: ${order.customer.phone}`,
    `Delivery address: ${order.customer.address}, ${order.customer.city}, ${order.customer.pincode}`,
    "",
    "Items:",
    orderItemsText(order),
    "",
    `Subtotal: ${formatMoney(order.subtotal)}`,
    `Delivery: ${formatMoney(order.shipping)}`,
    `Total: ${formatMoney(order.total)}`,
  ].join("\n");
}

function orderDetailsHtml(order: Order) {
  return `<p><strong>Order:</strong> ${escapeHtml(order.id)}<br>
    <strong>Status:</strong> ${escapeHtml(order.status)}<br>
    <strong>Payment:</strong> ${escapeHtml(paymentDescription(order))}</p>
    <p><strong>Customer:</strong> ${escapeHtml(order.customer.name)}<br>
    <strong>Email:</strong> ${escapeHtml(order.customer.email)}<br>
    <strong>Phone:</strong> ${escapeHtml(order.customer.phone)}<br>
    <strong>Delivery address:</strong> ${escapeHtml(`${order.customer.address}, ${order.customer.city}, ${order.customer.pincode}`)}</p>
    <p><strong>Items</strong></p><ul>${orderItemsHtml(order)}</ul>
    <p>Subtotal: ${formatMoney(order.subtotal)}<br>
    Delivery: ${formatMoney(order.shipping)}<br>
    <strong>Total: ${formatMoney(order.total)}</strong></p>`;
}

async function deliver(message: Omit<EmailMessage, "to">, recipients: string[], audience: string) {
  const results = await Promise.allSettled(
    recipients.map((to) => sendEmail({ ...message, to })),
  );
  results.forEach((result) => {
    if (result.status === "rejected") {
      console.error(`Could not send an order notification to ${audience}.`, result.reason);
    }
  });
}

export async function sendOrderCreatedNotifications(order: Order) {
  const adminMessage = {
    subject: `[Mahakal Pan Bhandar] New order ${order.id}`,
    text: `A new order has been placed.\n\n${orderDetailsText(order)}`,
    html: `<h2>New order received</h2>${orderDetailsHtml(order)}`,
  };
  const customerMessage = {
    subject: `We received your order ${order.id}`,
    text: `Hi ${order.customer.name},\n\nThank you for your order. We have received it and will keep you updated.\n\n${orderDetailsText(order)}`,
    html: `<h2>Thank you for your order, ${escapeHtml(order.customer.name)}!</h2>
      <p>We have received your order and will keep you updated.</p>${orderDetailsHtml(order)}`,
  };
  await Promise.all([
    deliver(adminMessage, adminRecipients(), "admin"),
    deliver(customerMessage, [order.customer.email], "customer"),
  ]);
}

export async function sendOrderStatusNotifications(order: Order) {
  const status = order.status.charAt(0).toUpperCase() + order.status.slice(1);
  const adminMessage = {
    subject: `[Mahakal Pan Bhandar] Order ${order.id} is ${status.toLowerCase()}`,
    text: `Order status updated to ${status}.\n\n${orderDetailsText(order)}`,
    html: `<h2>Order status updated: ${escapeHtml(status)}</h2>${orderDetailsHtml(order)}`,
  };
  const customerMessage = {
    subject: `Update on your order ${order.id}: ${status}`,
    text: `Hi ${order.customer.name},\n\nYour order status is now ${status}.\n\n${orderDetailsText(order)}`,
    html: `<h2>Your order is now ${escapeHtml(status)}</h2>
      <p>Hi ${escapeHtml(order.customer.name)}, we’ll keep you updated as your order progresses.</p>${orderDetailsHtml(order)}`,
  };
  await Promise.all([
    deliver(adminMessage, adminRecipients(), "admin"),
    deliver(customerMessage, [order.customer.email], "customer"),
  ]);
}
