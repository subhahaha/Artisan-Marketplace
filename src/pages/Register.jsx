import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { registerSchema } from "../schemas/authSchema";
import { Field, inputClass } from "../components/FormField";

export default function Register() {
  const { register: createAccount } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [serverError, setServerError] = useState("");

  const from = location.state?.from;

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
      role: "buyer",
    },
  });

  const onSubmit = async ({ name, email, password, role }) => {
    setServerError("");
    try {
      const user = await createAccount({ name, email, password, role });
      navigate(from || (user.role === "seller" ? "/seller/dashboard" : "/"), {
        replace: true,
      });
    } catch (err) {
      setServerError(err.message);
    }
  };

  return (
    <div className="max-w-md mx-auto px-6 py-16">
      <h1 className="font-display text-3xl text-plum mb-2">Create an account</h1>
      <p className="text-ink-soft text-sm mb-8">
        Shop handmade goods, or sign up as a seller to list your own.
      </p>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-5">
        <fieldset>
          <legend className="block text-sm font-medium text-ink-soft mb-1.5">
            Account type
          </legend>
          <div className="flex flex-col gap-2">
            <label className="flex items-center gap-2 text-sm text-ink cursor-pointer">
              <input {...register("role")} type="radio" value="buyer" className="accent-plum" />
              I want to buy
            </label>
            <label className="flex items-center gap-2 text-sm text-ink cursor-pointer">
              <input {...register("role")} type="radio" value="seller" className="accent-plum" />
              I want to sell my handmade goods
            </label>
          </div>
          {errors.role && (
            <p role="alert" className="text-red-600 text-xs mt-1">
              {errors.role.message}
            </p>
          )}
        </fieldset>

        <Field label="Full name" error={errors.name?.message}>
          <input
            {...register("name")}
            type="text"
            autoComplete="name"
            className={inputClass(errors.name)}
          />
        </Field>

        <Field label="Email" error={errors.email?.message}>
          <input
            {...register("email")}
            type="email"
            autoComplete="email"
            className={inputClass(errors.email)}
          />
        </Field>

        <Field label="Password (at least 8 characters)" error={errors.password?.message}>
          <input
            {...register("password")}
            type="password"
            autoComplete="new-password"
            className={inputClass(errors.password)}
          />
        </Field>

        <Field label="Confirm password" error={errors.confirmPassword?.message}>
          <input
            {...register("confirmPassword")}
            type="password"
            autoComplete="new-password"
            className={inputClass(errors.confirmPassword)}
          />
        </Field>

        {serverError && <p className="text-red-600 text-sm">{serverError}</p>}

        <button
          type="submit"
          disabled={isSubmitting}
          className="bg-plum text-paper px-8 py-3 rounded-sm font-medium hover:bg-plum-light transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isSubmitting ? "Creating account…" : "Create account"}
        </button>
      </form>

      <p className="text-sm text-ink-soft mt-6">
        Already have an account?{" "}
        <Link
          to="/login"
          state={location.state}
          className="text-plum font-medium hover:underline"
        >
          Log in
        </Link>
      </p>
    </div>
  );
}