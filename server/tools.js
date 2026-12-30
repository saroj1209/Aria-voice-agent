const seed = [
  ["ORD-101", "Priya Sharma", "4321", "Vitamin C Serum (30ml)", 699, "Prepaid", "Out for Delivery", "BlueDart BD-982103, expected by 6 PM today"],
  ["ORD-102", "Rahul Verma", "8890", "Hydrating Sunscreen SPF 50", 499, "Prepaid", "Delivered", "Delhivery DL-441029, delivered 14 days ago"],
  ["ORD-103", "Ananya Patel", "1177", "Green Tea Face Wash + Toner", 850, "COD", "Processing", "Ordered 3 hours ago"],
  ["ORD-104", "Karan Mehta", "5602", "Night Repair Cream", 1250, "Prepaid", "Delivered", "BlueDart BD-982377, delivered 3 days ago"],
  ["ORD-105", "Sneha Iyer", "7345", "Skincare Gift Box", 2799, "Prepaid", "Shipped", "Delhivery DL-441506, expected in 2 days"],
  ["ORD-106", "Imran Khan", "2468", "Rose Toner (glass bottle)", 450, "COD", "Delivered", "BlueDart BD-982410, delivered yesterday"],
];
const fresh = () => seed.map(([id, customer, last4, item, value, payment, status, notes]) =>
  ({ id, customer, last4, item, value, payment, status, notes }));
let orders = fresh();

const find = id => orders.find(o => o.id === "ORD-" + String(id).replace(/\D/g, ""));

const run = {
  get_order_details({ order_id, phone_last4 }, s) {
    const o = find(order_id);
    if (!o || o.last4 !== String(phone_last4)) return { error: "Order ID and phone digits do not match. Ask again." };
    s.verified.add(o.id);
    const { last4, ...safe } = o;
    return safe;
  },
  cancel_order({ order_id }, s) {
    const o = find(order_id);
    if (!o || !s.verified.has(o.id)) return { error: "Verify the caller first." };
    if (o.status !== "Processing") return { error: `Cannot cancel. Status is ${o.status}.` };
    if (s.pending?.id !== o.id || s.pending.turn >= s.turn) {
      s.pending = { id: o.id, turn: s.turn };
      return { needs_confirmation: `Ask the customer to confirm cancelling ${o.id}, ${o.item}. Call again only after a clear yes.` };
    }
    const words = s.lastUser.toLowerCase().split(/[\s,.!?।]+/);
    const has = list => list.some(w => words.includes(w));
    if (!has(["yes", "yeah", "haan", "han", "confirm", "sure", "हाँ", "हां", "यस"]) ||
        has(["no", "not", "don't", "nahi", "mat", "नहीं", "मत", "नो"]))
    return { needs_confirmation: "Ask for a clear yes or no." };
    o.status = "Cancelled";
    return { success: true, order_id: o.id, status: o.status,
    payment_note: o.payment === "COD" ? "COD order: nothing was paid, so there is no refund." : "Do not promise a refund or a timeline; offer a human for payment questions." };
  },
  transfer_to_human({ reason, summary, order_id }, s) {
  return { transferred: true, reason, summary, order_id: order_id || [...s.verified].at(-1) || null };
  },
};

const tool = (name, description, props, required) => ({
  type: "function",
  function: { name, description, parameters: { type: "object", properties: props, required } },
});
const str = { type: "string" };
const definitions = [
  tool("get_order_details", "Look up an order after the customer gives both values", { order_id: str, phone_last4: str }, ["order_id", "phone_last4"]),
  tool("cancel_order", "Cancel a verified order", { order_id: str }, ["order_id"]),
  tool("transfer_to_human", "Only for damaged items, a request for a human, or a support question the policies do not cover. Never for off-topic requests.",
  { reason: str, summary: str, order_id: { type: ["string", "null"] } }, ["reason", "summary"]),];

module.exports = { run, definitions, list: () => orders, reset: () => (orders = fresh()) };