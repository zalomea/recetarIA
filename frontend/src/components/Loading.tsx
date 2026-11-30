import { Loader2 } from "lucide-react";

export function PageLoader({ label = "Cargando…" }: { label?: string }) {
  return (
    <div className="page-loader" role="status">
      <Loader2 size={26} className="spin" />
      <span>{label}</span>
    </div>
  );
}

export function CardSkeleton() {
  return (
    <div className="recipe-card skeleton-card" aria-hidden="true">
      <div className="skeleton skeleton-media" />
      <div className="skeleton-body">
        <div className="skeleton skeleton-line skeleton-line-sm" />
        <div className="skeleton skeleton-line skeleton-line-lg" />
        <div className="skeleton skeleton-line" />
        <div className="skeleton skeleton-line skeleton-line-sm" />
      </div>
    </div>
  );
}

export function CardGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="recipe-grid">
      {Array.from({ length: count }, (_, index) => (
        <CardSkeleton key={index} />
      ))}
    </div>
  );
}
