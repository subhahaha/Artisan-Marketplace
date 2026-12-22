import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useCart } from "../context/CartContext";
import { verifyEsewaPayment } from "../api/ordersApi";
import { refreshAfterOrder } from "../utils/refreshAfterOrder";

// eSewa sends the buyer here after paying, with the payment details in the
// URL (?data=...). This page hands them to our server, which checks the
// signature and asks eSewa to confirm, and only then is the order marked paid.
// Nothing in the URL is trusted by the browser itself.
export default function PaymentSuccess() {
  const [params] = useSearchParams();
  const data = params.get("data");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { removeOrderedItems } = useCart();

  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  // React runs effects twice in development. This makes sure each attempt
  // only contacts the server once.
  const startedAttempt = useRef(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!data || startedAttempt.current === attempt) return;
    startedAttempt.current = attempt;

    verifyEsewaPayment(data)
      .then(({ order }) => {
        removeOrderedItems(order.items);
        refreshAfterOrder(queryClient);
        navigate(`/order-confirmed/${order.id}`, { replace: true });
      })
      .catch((err) => {
        if (mounted.current) setError(err.message);
      });
  }, [data, attempt, removeOrderedItems, navigate, queryClient]);

  if (!data) {
    return (
      <Message
        title="We couldn't read your payment details"
        text="This page needs the details eSewa sends after a payment. If you just paid, check your orders in a few minutes."
      />
    );
  }

  if (error) {
    return (
      <Message title="We couldn't confirm your payment yet" text={error}>
        <button
          onClick={() => {
            setError("");
            setAttempt((n) => n + 1);
          }}
          className="bg-plum text-paper px-5 py-2.5 rounded-sm text-sm font-medium hover:bg-plum-light transition-colors"
        >
          Try again
        </button>
      </Message>
    );
  }

  return (
    <div className="max-w-xl mx-auto px-6 py-24 text-center">
      <p className="font-display text-2xl text-plum mb-2">
        Confirming your payment…
      </p>
      <p className="text-ink-soft">
        Please wait a moment and don't close this page.
      </p>
    </div>
  );
}

function Message({ title, text, children }) {
  return (
    <div className="max-w-xl mx-auto px-6 py-24 text-center">
      <p className="font-display text-2xl text-plum mb-2">{title}</p>
      <p className="text-ink-soft mb-6">{text}</p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        {children}
        <Link
          to="/orders"
          className="text-sm text-plum font-medium hover:underline"
        >
          View my orders
        </Link>
      </div>
    </div>
  );
}