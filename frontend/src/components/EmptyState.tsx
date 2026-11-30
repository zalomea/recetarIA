import type { ReactNode } from "react";
import { RecipeImage } from "./RecipeImage";

interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  message: string;
  action?: ReactNode;
  recipe?: {
    id: number;
    title: string;
    photo_url: string | null;
    cuisine: string | null;
  };
}

export function EmptyState({ icon, title, message, action, recipe }: EmptyStateProps) {
  return (
    <div className="empty-state">
      {recipe ? (
        <div className="empty-state-art">
          <RecipeImage recipe={recipe} />
        </div>
      ) : (
        icon && <span className="empty-state-icon">{icon}</span>
      )}
      <h3>{title}</h3>
      <p>{message}</p>
      {action && <div className="empty-state-action">{action}</div>}
    </div>
  );
}
