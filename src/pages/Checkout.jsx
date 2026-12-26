import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { useCart } from "../context/CartContext";
import { useAuth } from "../context/AuthContext";
import { checkoutSchema } from "../schemas/checkoutSchema";
import { createOrder } from "../api/ordersApi";
import { submitToEsewa } from "../utils/esewaRedirect";
import { refreshAfterOrder } from "../utils/refreshAfterOrder";
import { Field, inputClass } from "../components/FormField";
import { useConfig } from "../hooks/useConfig";

export default function Checkout() {
  const { cart, total, clearCart } = useCart();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { esewaEnabled, esewaSimulated } = useConfig();
  const [serverError, setServerError] = useState("");
  const [redirecting, setRedirecting] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      fullName: user?.name ?? "",
      email: user?.email ?? "",
      phone: "",
      address: "",
      city: "",
      paymentMethod: "cod",
    },
  });

  const paymentMethod = watch("paymentMethod");

  const onSubmit = async ({ paymentMethod, ...shipping }) => {
    setServerError("");
    try {
      // Only product ids and quantities are sent. The server looks up the
      // real prices itself, so the total can't be changed from the browser.
      const result = await createOrder({
        items: cart.map((item) => ({ productId: item.id, quantity: item.quantity })),
        shipping,
        paymentMethod,
        clientOrigin: window.location.origin,
      });
      refreshAfterOrder(queryClient);

      // eSewa: leave our site to pay. The cart is kept until payment is confirmed.
      if (result.payment) {
        setRedirecting(true);
        submitToEsewa(result.payment.url, result.payment.fields);
        return;
      }

      // Cash on delivery: done
      clearCart();
      navigate(`/order-confirmed/${result.order.id}`, { replace: true });
    } catch (err) {
      setServerError(err.message);
    }
  };

  if (cart.length === 0) {
    return (
      <div className="max-w-6xl mx-auto px-6 py-20 text-center">
        <p className="font-display text-2xl text-plum mb-2">Your cart is empty</p>
        <p className="text-ink-soft mb-6">
          Add something to your cart before checking out.
        </p>
        <Link
          to="/"
          className="inline-block bg-plum text-paper px-5 py-2.5 rounded-sm text-sm font-medium hover:bg-plum-light transition-colors"
        >
          Go to shop
        </Link>
      </div>
    );
  }

  const busy = isSubmitting || redirecting;

  return (
    <div className="max-w-3xl mx-auto px-6 py-10">
      <h1 className="font-display text-3xl text-plum mb-8">Checkout</h1>

      <ul className="flex flex-col gap-2 mb-8 text-sm">
        {cart.map((item) => (
          <li key={item.id} className="flex justify-between gap-4 text-ink-soft">
            <span className="truncate">
              {item.name} × {item.quantity}
            </span>
            <span className="font-mono flex-shrink-0">
              Rs. {(item.price * item.quantity).toLocaleString()}
            </span>
          </li>
        ))}
      </ul>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-5">
        <Field label="Full name" error={errors.fullName?.message}>
          <input {...register("fullName")} type="text" autoComplete="name" className={inputClass(errors.fullName)} />
        </Field>

        <Field label="Email" error={errors.email?.message}>
          <input {...register("email")} type="email" autoComplete="email" className={inputClass(errors.email)} />
        </Field>

        <Field label="Phone" error={errors.phone?.message}>
          <input {...register("phone")} type="tel" autoComplete="tel" placeholder="9812345678" className={inputClass(errors.phone)} />
        </Field>

        <Field label="Delivery address" error={errors.address?.message}>
          <input {...register("address")} type="text" autoComplete="street-address" placeholder="Street, ward, landmark" className={inputClass(errors.address)} />
        </Field>

        <Field label="City" error={errors.city?.message}>
          <input {...register("city")} type="text" autoComplete="address-level2" placeholder="Kathmandu" className={inputClass(errors.city)} />
        </Field>

        <fieldset>
          <legend className="block text-sm font-medium text-ink-soft mb-1.5">
            Payment method
          </legend>
          <div className="flex flex-col gap-2">
            <label className="flex items-center gap-2 text-sm text-ink cursor-pointer">
              <input {...register("paymentMethod")} type="radio" value="cod" className="accent-plum" />
              Cash on delivery
            </label>
            {esewaEnabled && (
              <label className="flex items-center gap-2 text-sm text-ink cursor-pointer">
                <input {...register("paymentMethod")} type="radio" value="esewa" className="accent-plum" />
                eSewa
              </label>
            )}
          </div>

          {esewaEnabled && paymentMethod === "esewa" && (
            <p className="text-xs text-ink-soft mt-2 bg-white/60 border border-gold/40 rounded-sm px-3 py-2">
              {esewaSimulated ? (
                <>
                  Local simulator is on: you'll see a pretend eSewa page, and no
                  real payment happens.
                </>
              ) : (
                <>
                  Test mode, no real money is charged. On eSewa's page use eSewa
                  ID <span className="font-mono">9711111111</span>, password{" "}
                  <span className="font-mono">Nepal@123</span> and token{" "}
                  <span className="font-mono">123456</span>.
                </>
              )}
            </p>
          )}

          {errors.paymentMethod && (
            <p role="alert" className="text-red-600 text-xs mt-1">
              {errors.paymentMethod.message}
            </p>
          )}
        </fieldset>

        <div className="border-t border-ink/15 pt-5 flex items-center justify-between">
          <span className="font-display text-xl text-ink">Total</span>
          <span className="font-mono text-2xl text-gold font-medium">
            Rs. {total.toLocaleString()}
          </span>
        </div>

        {serverError && (
          <div className="text-sm">
            <p role="alert" className="text-red-600">{serverError}</p>
            <Link to="/cart" className="text-plum font-medium hover:underline">
              Review your cart
            </Link>
          </div>
        )}

        <button
          type="submit"
          disabled={busy}
          className="bg-plum text-paper px-8 py-3 rounded-sm font-medium hover:bg-plum-light transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {redirecting
            ? "Redirecting to eSewa…"
            : isSubmitting
            ? "Placing order…"
            : paymentMethod === "esewa"
            ? "Pay with eSewa"
            : "Place order"}
        </button>
      </form>
    </div>
  );
}