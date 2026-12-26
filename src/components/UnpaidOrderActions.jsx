import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useCart } from "../context/CartContext";
import { cancelOrder, retryEsewaPayment } from "../api/ordersApi";
import { submitToEsewa } from "../utils/esewaRedirect";
import { refreshAfterOrder } from "../utils/refreshAfterOrder";
import { useConfig } from "../hooks/useConfig";

// "Pay with eSewa" and "Cancel order" for an eSewa order that isn't paid yet.
// Used on the orders list, the order page and the payment-failed page.
export default function UnpaidOrderActions({ order, onCancelled }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { removeOrderedItems } = useCart();
  const { esewaEnabled } = useConfig();

  const [phase, setPhase] = useState("idle"); // idle | paying | redirecting | cancelling
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");

  const busy = phase !== "idle";

  // eSewa told us the money had arrived after all
  const showPaidOrder = (paid) => {
    removeOrderedItems(paid.items);
    refreshAfterOrder(queryClient);
    navigate(`/order-confirmed/${paid.id}`, { replace: true });
  };

  const payAgain = async () => {
    setError("");
    setPhase("paying");
    try {
      const result = await retryEsewaPayment(order.id, window.location.origin);
      if (result.payment) {
        setPhase("redirecting");
        submitToEsewa(result.payment.url, result.payment.fields);
        return;
      }
      showPaidOrder(result.order);
    } catch (err) {
      setError(err.message);
      setPhase("idle");
    }
  };

  const cancel = async () => {
    setError("");
    setPhase("cancelling");
    try {
      const { order: updated } = await cancelOrder(order.id);
      if (updated.status !== "cancelled") {
        showPaidOrder(updated); // it turned out to be paid
        return;
      }
      refreshAfterOrder(queryClient);
      setPhase("idle");
      setConfirming(false);
      onCancelled?.();
    } catch (err) {
      setError(err.message);
      setPhase("idle");
      setConfirming(false);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        {esewaEnabled && (
          <button
            onClick={payAgain}
            disabled={busy}
            className="bg-plum text-paper px-5 py-2.5 rounded-sm text-sm font-medium hover:bg-plum-light transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {phase === "paying"
              ? "Opening eSewa…"
              : phase === "redirecting"
              ? "Redirecting to eSewa…"
              : "Pay with eSewa"}
          </button>
        )}

        {confirming ? (
          <>
            <span className="text-sm text-ink-soft">Cancel this order?</span>
            <button
              onClick={cancel}
              disabled={busy}
              className="text-sm text-red-600 font-medium hover:underline disabled:opacity-50"
            >
              {phase === "cancelling" ? "Cancelling…" : "Yes, cancel"}
            </button>
            <button
              onClick={() => setConfirming(false)}
              disabled={busy}
              className="text-sm text-ink-soft hover:underline disabled:opacity-50"
            >
              Keep it
            </button>
          </>
        ) : (
          <button
            onClick={() => setConfirming(true)}
            disabled={busy}
            className="text-sm text-ink-soft hover:text-red-600 transition-colors disabled:opacity-50"
          >
            Cancel order
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className="text-red-600 text-sm mt-2">
          {error}
        </p>
      )}
    </div>
  );
}