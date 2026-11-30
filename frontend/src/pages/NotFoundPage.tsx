import { Link } from "react-router-dom";
import { SearchX } from "lucide-react";
import { EmptyState } from "../components/EmptyState";

export function NotFoundPage() {
  return (
    <div className="page-container narrow-container">
      <EmptyState
        icon={<SearchX size={30} />}
        title="Esta página no existe"
        message="Puede que el enlace esté mal o que la receta se haya eliminado."
        action={
          <Link to="/" className="btn btn-primary">
            Volver al recetario
          </Link>
        }
      />
    </div>
  );
}
