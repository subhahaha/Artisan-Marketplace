import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { loginSchema } from "../schemas/authSchema";
import { Field, inputClass } from "../components/FormField";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [serverError, setServerError] = useState("");

  // Where to go after logging in, and why we were sent here
  const from = location.state?.from;
  const reason = location.state?.reason;

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = async (values) => {
    setServerError("");
    try {
      const user = await login(values.email, values.password);
      navigate(from || (user.role === "seller" ? "/seller/dashboard" : "/"), {
        replace: true,
      });
    } catch (err) {
      setServerError(err.message);
    }
  };

  return (
    <div className="max-w-md mx-auto px-6 py-16">
      <h1 className="font-display text-3xl text-plum mb-2">Log in</h1>

      {reason === "cart" ? (
        <p className="text-ink-soft text-sm mb-8">
          Log in to add items to your cart.
        </p>
      ) : (
        <p className="text-ink-soft text-sm mb-8">
          Welcome back. Log in to shop or manage your listings.
        </p>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-5">
        <Field label="Email" error={errors.email?.message}>
          <input
            {...register("email")}
            type="email"
            autoComplete="email"
            className={inputClass(errors.email)}
          />
        </Field>

        <Field label="Password" error={errors.password?.message}>
          <input
            {...register("password")}
            type="password"
            autoComplete="current-password"
            className={inputClass(errors.password)}
          />
        </Field>

        {serverError && <p className="text-red-600 text-sm">{serverError}</p>}

        <button
          type="submit"
          disabled={isSubmitting}
          className="bg-plum text-paper px-8 py-3 rounded-sm font-medium hover:bg-plum-light transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isSubmitting ? "Logging in…" : "Log in"}
        </button>
      </form>

      <p className="text-sm text-ink-soft mt-6">
        New here?{" "}
        <Link
          to="/register"
          state={location.state}
          className="text-plum font-medium hover:underline"
        >
          Create an account
        </Link>
      </p>
    </div>
  );
}