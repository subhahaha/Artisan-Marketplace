import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useCart } from "../context/CartContext";
import { reportEsewaFailure } from "../api/ordersApi";
import { refreshAfterOrder } from "../utils/refreshAfterOrder";
import { isUnpaidEsewaOrder } from "../utils/orderStatus";
import UnpaidOrderActions from "../components/UnpaidOrderActions";

// eSewa sends the buyer here when a payment was cancelled or hasn't completed.
// eSewa uses this same page for "pending" payments, so the server asks eSewa
// what really happened instead of assuming the payment failed.
export default function PaymentFailure() {
  const { txn } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { removeOrderedItems } = useCart();

  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");

  const started = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    reportEsewaFailure(txn)
      .then(({ order }) => {
        refreshAfterOrder(queryClient);
        // The buyer actually paid (eSewa confirmed it just now)
        if (order.status === "paid" || order.status === "needs_refund") {
          removeOrderedItems(order.items);
          navigate(`/order-confirmed/${order.id}`, { replace: true });
          return;
        }
        if (mounted.current) setOrder(order);
      })
      .catch((err) => {
        if (mounted.current) setError(err.message);
      });
  }, [txn, removeOrderedItems, navigate, queryClient]);

  if (error) {
    return (
      <Layout title="We couldn't find that payment" text={error}>
        <Link to="/orders" className="text-sm text-plum font-medium hover:underline">
          View my orders
        </Link>
      </Layout>
    );
  }

  if (!order) {
    return (
      <div className="max-w-xl mx-auto px-6 py-24 text-center">
        <p className="font-display text-2xl text-plum mb-2">
          Checking your payment…
        </p>
      </div>
    );
  }

  if (!isUnpaidEsewaOrder(order)) {
    return (
      <Layout
        title={order.status === "cancelled" ? "This order was cancelled" : "Nothing to pay"}
        text="You haven't been charged for this order."
      >
        <Link to="/" className="text-sm text-plum font-medium hover:underline">
          Back to shop
        </Link>
      </Layout>
    );
  }

  const stillPending = order.status === "awaiting_payment";

  return (
    <Layout
      title="Payment not completed"
      text={
        stillPending
          ? "eSewa hasn't confirmed this payment yet. If money left your account, it will show in your orders once eSewa confirms it. Otherwise you can try again."
          : "Your payment wasn't completed and you haven't been charged. You can try again, or cancel this order."
      }
    >
      <UnpaidOrderActions order={order} onCancelled={() => navigate("/orders")} />
      <Link to="/" className="text-sm text-plum font-medium hover:underline">
        Back to shop
      </Link>
    </Layout>
  );
}

function Layout({ title, text, children }) {
  return (
    <div className="max-w-xl mx-auto px-6 py-24 text-center">
      <p className="font-display text-2xl text-plum mb-2">{title}</p>
      <p className="text-ink-soft mb-6">{text}</p>
      <div className="flex flex-col items-center gap-4">{children}</div>
    </div>
  );
}