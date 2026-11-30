import { useEffect, type ReactNode } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { AuthProvider, useAuth } from "./auth";
import { ToastProvider } from "./toast";
import { Layout } from "./components/Layout";
import { PageLoader } from "./components/Loading";
import { LoginPage } from "./pages/LoginPage";
import { RecipesPage } from "./pages/RecipesPage";
import { RecipeDetailPage } from "./pages/RecipeDetailPage";
import { NewRecipePage } from "./pages/NewRecipePage";
import { EditRecipePage } from "./pages/EditRecipePage";
import { PendingPage } from "./pages/PendingPage";
import { RandomPage } from "./pages/RandomPage";
import { FavoritesPage } from "./pages/FavoritesPage";
import { UsersPage } from "./pages/UsersPage";
import { AgentsPage } from "./pages/AgentsPage";
import { NotFoundPage } from "./pages/NotFoundPage";

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="boot-screen">
        <PageLoader label="Abriendo el recetario…" />
      </div>
    );
  }
  if (!user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }
  return <>{children}</>;
}

function RequireEditor({ children }: { children: ReactNode }) {
  const { user, isEditor, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/login" replace />;
  if (!isEditor) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <ScrollToTop />
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              element={
                <RequireAuth>
                  <Layout />
                </RequireAuth>
              }
            >
              <Route index element={<RecipesPage />} />
              <Route path="aleatoria" element={<RandomPage />} />
              <Route path="favoritos" element={<FavoritesPage />} />
              <Route
                path="pendientes"
                element={
                  <RequireEditor>
                    <PendingPage />
                  </RequireEditor>
                }
              />
              <Route
                path="recetas/nueva"
                element={
                  <RequireEditor>
                    <NewRecipePage />
                  </RequireEditor>
                }
              />
              <Route path="recetas/:id" element={<RecipeDetailPage />} />
              <Route
                path="recetas/:id/editar"
                element={
                  <RequireEditor>
                    <EditRecipePage />
                  </RequireEditor>
                }
              />
              <Route
                path="usuarios"
                element={
                  <RequireEditor>
                    <UsersPage />
                  </RequireEditor>
                }
              />
              <Route path="agentes" element={<AgentsPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
