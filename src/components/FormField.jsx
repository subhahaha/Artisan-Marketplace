// Shared label + error wrapper and input styling for the login/register forms.
// The input sits inside the <label>, so clicking the text focuses the input
// and screen readers announce the two together.

export function Field({ label, error, children }) {
  return (
    <div>
      <label className="block">
        <span className="block text-sm font-medium text-ink-soft mb-1.5">
          {label}
        </span>
        {children}
      </label>
      {error && (
        <p role="alert" className="text-red-600 text-xs mt-1">
          {error}
        </p>
      )}
    </div>
  );
}

export function inputClass(error) {
  return `w-full bg-white/70 border rounded-sm px-4 py-2.5 font-body text-ink focus:outline-none focus:ring-2 ${
    error
      ? "border-red-400 focus:ring-red-300"
      : "border-ink/15 focus:ring-gold/60"
  }`;
}