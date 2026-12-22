import { Link } from "react-router-dom";

const STATUS = {
  placed: { label: "Order placed", note: "Pay in cash on delivery", tone: "ok" },
  paid: { label: "Paid with eSewa", tone: "ok" },
  awaiting_payment: { label: "Awaiting payment", tone: "warn" },
  verifying: { label: "Confirming payment", tone: "warn" },
  payment_failed: { label: "Payment failed", tone: "bad" },
  needs_refund: { label: "Refund needed", tone: "bad" },
  cancelled: { label: "Cancelled", tone: "bad" },
};

const TONE = {
  ok: "bg-sage/25 text-ink",
  warn: "bg-gold/25 text-ink",
  bad: "bg-red-100 text-red-700",
};

export default function OrderCard({ order, footer }) {
  const status = STATUS[order.status] ?? { label: order.status, tone: "warn" };
  const date = new Date(order.createdAt).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  return (
    <div className="bg-white/60 border border-ink/10 rounded-sm p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <p className="font-mono text-sm text-ink">
            Order #{order.id.slice(-8).toUpperCase()}
          </p>
          <p className="text-xs text-ink-soft">{date}</p>
        </div>
        <span className={`text-xs font-medium px-2.5 py-1 rounded-sm ${TONE[status.tone]}`}>
          {status.label}
        </span>
      </div>

      <ul className="flex flex-col gap-3 mb-4">
        {order.items.map((item) => (
          <li key={item.product} className="flex items-center gap-3">
            {item.image && (
              <img
                src={item.image}
                alt=""
                className="w-12 h-12 object-cover rounded-sm flex-shrink-0"
              />
            )}
            <div className="flex-1 min-w-0">
              <Link
                to={`/product/${item.product}`}
                className="font-display text-ink hover:text-plum transition-colors truncate block"
              >
                {item.name}
              </Link>
              <p className="text-xs text-ink-soft">
                Quantity {item.quantity} · Rs. {item.price.toLocaleString()} each
              </p>
            </div>
            <p className="font-mono text-sm text-ink flex-shrink-0">
              Rs. {(item.price * item.quantity).toLocaleString()}
            </p>
          </li>
        ))}
      </ul>

      <div className="flex items-center justify-between border-t border-ink/10 pt-3">
        <span className="text-sm text-ink-soft">
          {status.note ?? `Delivering to ${order.shipping.city}`}
        </span>
        <span className="font-mono text-gold font-medium">
          Total Rs. {order.total.toLocaleString()}
        </span>
      </div>

      {footer && <div className="border-t border-ink/10 pt-4 mt-4">{footer}</div>}
    </div>
  );
}