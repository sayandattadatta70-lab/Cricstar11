// Shown the instant a link is tapped, while the next screen is fetched.
export default function Loading() {
  return (
    <div className="mx-auto max-w-5xl px-5 py-8" aria-busy aria-label="Loading">
      <div className="sk h-4 w-28" />
      <div className="sk mt-3 h-8 w-56" />
      <div className="sk mt-6 h-40 w-full rounded-2xl" />
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <div className="sk h-24 rounded-2xl" /><div className="sk h-24 rounded-2xl" />
        <div className="sk h-24 rounded-2xl" /><div className="sk h-24 rounded-2xl" />
      </div>
    </div>
  );
}
