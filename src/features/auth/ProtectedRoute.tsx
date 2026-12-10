import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './authContext';

export function ProtectedRoute() {
  const { session, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center" role="status" aria-label="Loading">
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-[#C9A961]/30 border-t-[#C9A961]" />
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <Outlet />;
}
