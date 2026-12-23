export default function Loading() {
  return (
    <div aria-busy="true" className="animate-pulse">
      <div className="h-8 w-48 rounded-lg bg-sand" />
      <div className="mt-3 h-5 w-80 max-w-full rounded-lg bg-sand" />
      <div className="mt-8 h-80 rounded-2xl bg-white" />
    </div>
  );
}
