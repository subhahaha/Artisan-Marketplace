import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../context/AuthContext";
import { fetchOrder } from "../api/ordersApi";
import { isUnpaidEsewaOrder } from "../utils/orderStatus";
import OrderCard from "../components/OrderCard";
import UnpaidOrderActions from "../components/UnpaidOrderActions";

const HEADLINES = {
  placed: {
    title: "Order placed ✓",
    text: "Thank you for supporting local artisans. You'll pay in cash when your order arrives.",
  },
  paid: {
    title: "Payment received ✓",
    text: "Thank you! eSewa confirmed your payment.",
  },
  needs_refund: {
    title: "Payment received, but an item sold out",
    text: "Sorry, one of your items sold out while you were paying. Your payment will be refunded.",
  },
  verifying: {
    title: "Confirming your payment…",
    text: "This only takes a moment. Refresh the page in a few seconds.",
  },
  cancelled: {
    title: "Order cancelled",
    text: "This order was cancelled and you haven't been charged.",
  },
};

const UNPAID = {
  title: "Payment not completed",
  text: "This order hasn't been paid yet. You can pay now, or cancel it.",
};

export default function OrderConfirmed() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const { data: order, isLoading, isError } = useQuery({
    queryKey: ["order", user?.id, id],
    queryFn: () => fetchOrder(id),
  });

  if (isLoading) {
    return (
      <div className="max-w-2xl mx-auto px-6 py-16">
        <div className="h-8 w-56 bg-paper-dark rounded-sm animate-pulse mb-4" />
        <div className="h-40 bg-paper-dark rounded-sm animate-pulse" />
      </div>
    );
  }

  if (isError || !order) {
    return (
      <div className="max-w-xl mx-auto px-6 py-24 text-center">
        <p className="font-display text-2xl text-plum mb-2">
          We couldn't find that order
        </p>
        <p className="text-ink-soft mb-6">
          It may belong to a different account, or the link might be wrong.
        </p>
        <Link
          to="/orders"
          className="inline-block bg-plum text-paper px-5 py-2.5 rounded-sm text-sm font-medium hover:bg-plum-light transition-colors"
        >
          View my orders
        </Link>
      </div>
    );
  }

  const headline = HEADLINES[order.status] ?? UNPAID;
  const unpaid = isUnpaidEsewaOrder(order);
  const finished = ["placed", "paid"].includes(order.status);

  return (
    <div className="max-w-2xl mx-auto px-6 py-16">
      <div className="text-center mb-10">
        <h1 className="font-display text-3xl text-plum mb-3">{headline.title}</h1>
        <p className="text-ink-soft max-w-md mx-auto">{headline.text}</p>
      </div>

      <OrderCard
        order={order}
        footer={
          unpaid ? (
            <UnpaidOrderActions order={order} onCancelled={() => navigate("/orders")} />
          ) : null
        }
      />

      {finished && (
        <p className="text-xs text-ink-soft text-center mt-4">
          This is a demo store, so nothing will actually be shipped.
        </p>
      )}

      <div className="flex flex-wrap items-center justify-center gap-4 mt-8">
        <Link
          to="/"
          className={
            finished
              ? "bg-plum text-paper px-5 py-2.5 rounded-sm text-sm font-medium hover:bg-plum-light transition-colors"
              : "text-sm text-plum font-medium hover:underline"
          }
        >
          Continue shopping
        </Link>
        <Link to="/orders" className="text-sm text-plum font-medium hover:underline">
          View all orders
        </Link>
      </div>
    </div>
  );
}