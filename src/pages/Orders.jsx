import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../context/AuthContext";
import { fetchMyOrders } from "../api/ordersApi";
import OrderCard from "../components/OrderCard";
import UnpaidOrderActions from "../components/UnpaidOrderActions";
import { isUnpaidEsewaOrder } from "../utils/orderStatus";

export default function Orders() {
  const { user } = useAuth();

  // The user id is part of the key so one account never sees another's cached orders
  const { data: orders, isLoading, isError } = useQuery({
    queryKey: ["orders", user?.id],
    queryFn: fetchMyOrders,
  });

  return (
    <div className="max-w-3xl mx-auto px-6 py-10">
      <h1 className="font-display text-3xl text-plum mb-8">Your orders</h1>

      {isLoading ? (
        <div className="flex flex-col gap-4">
          {[0, 1].map((i) => (
            <div key={i} className="h-40 bg-paper-dark rounded-sm animate-pulse" />
          ))}
        </div>
      ) : isError ? (
        <p className="text-ink-soft">
          We couldn't load your orders. Try refreshing the page.
        </p>
      ) : orders.length === 0 ? (
        <div className="text-center py-16 bg-white/40 rounded-sm border border-ink/10">
          <p className="text-ink-soft mb-4">You haven't placed any orders yet.</p>
          <Link to="/" className="text-plum font-medium hover:underline">
            Browse the shop →
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {orders.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              footer={isUnpaidEsewaOrder(order) ? <UnpaidOrderActions order={order} /> : null}
            />
          ))}
        </div>
      )}
    </div>
  );
}