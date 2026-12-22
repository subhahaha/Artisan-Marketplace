import { Link, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

// Wrap a page in this to require a login. Pass role="seller" to also require
// a seller account. (The server enforces the same rules; this just gives a
// friendlier screen than an error.)
export default function ProtectedRoute({ children, role }) {
  const { isAuthenticated, isLoading, user } = useAuth();
  const location = useLocation();

  // A saved login is still being checked with the server
  if (isLoading) {
    return (
      <div className="max-w-6xl mx-auto px-6 py-20 text-center text-ink-soft">
        Loading…
      </div>
    );
  }

  if (!isAuthenticated) {
    // Keep the query string too, so ?data=... from eSewa isn't lost
    return (
      <Navigate
        to="/login"
        state={{ from: location.pathname + location.search }}
        replace
      />
    );
  }

  if (role && user.role !== role) {
    return (
      <div className="max-w-6xl mx-auto px-6 py-20 text-center">
        <p className="font-display text-2xl text-plum mb-2">
          This page is for {role} accounts
        </p>
        <p className="text-ink-soft mb-6">
          You're logged in as a {user.role}. Log out and sign in with a {role}{" "}
          account to continue.
        </p>
        <Link
          to="/"
          className="inline-block bg-plum text-paper px-5 py-2.5 rounded-sm text-sm font-medium hover:bg-plum-light transition-colors"
        >
          Back to shop
        </Link>
      </div>
    );
  }

  return children;
}