import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Navigate, Outlet, Route, Routes, useParams } from 'react-router-dom';
import { Layout } from './components/Layout';
import { canReadCountry, useCurrentUser } from './hooks/useCurrentUser';
import { AlertsPage } from './pages/AlertsPage';
import { CountriesPage } from './pages/CountriesPage';
import { LoginPage } from './pages/LoginPage';
import { LotDetailPage } from './pages/LotDetailPage';
import { LotsPage } from './pages/LotsPage';
import { StockManagePage } from './pages/StockManagePage';
import { WarehousesPage } from './pages/WarehousesPage';

function RequireAuth({ children }: { children: React.ReactNode }) {
  const token = localStorage.getItem('fk_token');
  if (!token) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function RequireCountryAccess() {
  const { countryCode = '' } = useParams();
  const user = useCurrentUser();
  return canReadCountry(user, countryCode)
    ? <Outlet />
    : <p className="p-4 text-red-600">Vous n’avez pas accès à ce pays.</p>;
}

export function App() {
  const queryClient = useQueryClient();
  useEffect(() => {
    function handleStorage(event: StorageEvent) {
      if (event.storageArea === localStorage && (event.key === 'fk_token' || event.key === null)) {
        queryClient.clear();
        window.location.reload();
      }
    }

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [queryClient]);

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/*"
        element={
          <RequireAuth>
            <Layout>
              <Routes>
                <Route path="/" element={<Navigate to="/countries" replace />} />
                <Route path="/countries" element={<CountriesPage />} />
                <Route path="/countries/:countryCode" element={<RequireCountryAccess />}>
                  <Route path="lots" element={<LotsPage />} />
                  <Route path="lots/:lotId" element={<LotDetailPage />} />
                  <Route path="warehouses" element={<WarehousesPage />} />
                  <Route path="manage" element={<StockManagePage />} />
                </Route>
                <Route path="/alerts" element={<AlertsPage />} />
              </Routes>
            </Layout>
          </RequireAuth>
        }
      />
    </Routes>
  );
}
