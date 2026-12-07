import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ShoppingCart } from "lucide-react";
import { AuthProvider, RequireAdmin, RequireAuth, RequirePermiso, RequireSistema } from "@/lib/auth";
import { AdminLayout } from "@/components/layout/AdminLayout";
import LoginPage from "@/routes/LoginPage";
import IngresoDesdeTokenPage from "@/routes/IngresoDesdeTokenPage";
import DashboardPage from "@/routes/DashboardPage";
import PersonalPage from "@/routes/PersonalPage";
import InventarioPage from "@/routes/InventarioPage";
import ConsignacionPage from "@/routes/ConsignacionPage";
import SeguimientoPage from "@/routes/SeguimientoPage";
import CatalogoPage from "@/routes/CatalogoPage";
import ReclasificarPage from "@/routes/ReclasificarPage";
import ClientesPage from "@/routes/ClientesPage";
import ConfiguracionPage from "@/routes/ConfiguracionPage";
import ContabilidadPage from "@/routes/ContabilidadPage";
import FacturacionPage from "@/routes/FacturacionPage";
import PagosPage from "@/routes/PagosPage";
import InformesPage from "@/routes/InformesPage";
import VentasHistoricasPage from "@/routes/VentasHistoricasPage";
import SistemaPage from "@/routes/SistemaPage";
import ActividadPage from "@/routes/ActividadPage";
import ComingSoonPage from "@/routes/ComingSoonPage";

// Coincide con `base` en vite.config.ts: "/ac/" en producción (dentro del
// hosting de Conejo Motors), "/" en dev. React Router no quiere la barra
// final en basename.
const basename = import.meta.env.BASE_URL.replace(/\/$/, "");

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter basename={basename}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/ingreso" element={<IngresoDesdeTokenPage />} />

          <Route
            element={
              <RequireAuth>
                <AdminLayout />
              </RequireAuth>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route
              path="/pos"
              element={
                <RequirePermiso permiso="pos.vender">
                  <ComingSoonPage title="Punto de venta" icon={ShoppingCart} />
                </RequirePermiso>
              }
            />
            <Route
              path="/inventario"
              element={
                <RequirePermiso permiso="inventario.ver">
                  <InventarioPage />
                </RequirePermiso>
              }
            />
            <Route
              path="/consignacion"
              element={
                <RequirePermiso permiso="inventario.ver">
                  <ConsignacionPage />
                </RequirePermiso>
              }
            />
            <Route path="/catalogo" element={<CatalogoPage />} />
            <Route
              path="/catalogo/reclasificar"
              element={
                <RequirePermiso permiso="inventario.editar">
                  <ReclasificarPage />
                </RequirePermiso>
              }
            />
            <Route
              path="/clientes"
              element={
                <RequirePermiso permiso="clientes.gestionar">
                  <ClientesPage />
                </RequirePermiso>
              }
            />
            <Route
              path="/seguimiento"
              element={
                <RequirePermiso permiso="facturacion.gestionar">
                  <SeguimientoPage />
                </RequirePermiso>
              }
            />
            <Route path="/tienda-web" element={<Navigate to="/seguimiento" replace />} />
            <Route
              path="/personal"
              element={
                <RequireAdmin>
                  <PersonalPage />
                </RequireAdmin>
              }
            />
            <Route
              path="/sistema"
              element={
                <RequireSistema>
                  <SistemaPage />
                </RequireSistema>
              }
            />
            <Route
              path="/actividad"
              element={
                <RequireAdmin>
                  <ActividadPage />
                </RequireAdmin>
              }
            />
            <Route
              path="/informes"
              element={
                <RequirePermiso permiso="informes.ver">
                  <InformesPage />
                </RequirePermiso>
              }
            />
            <Route
              path="/ventas-historicas"
              element={
                <RequirePermiso permiso="informes.ver">
                  <VentasHistoricasPage />
                </RequirePermiso>
              }
            />
            <Route
              path="/pagos"
              element={
                <RequirePermiso permiso="pagos.registrar">
                  <PagosPage />
                </RequirePermiso>
              }
            />
            <Route
              path="/contabilidad"
              element={
                <RequirePermiso permiso="contabilidad.ver">
                  <ContabilidadPage />
                </RequirePermiso>
              }
            />
            <Route
              path="/facturacion"
              element={
                <RequirePermiso permiso="facturacion.gestionar">
                  <FacturacionPage />
                </RequirePermiso>
              }
            />
            <Route
              path="/configuracion"
              element={
                <RequirePermiso permiso="catalogo.gestionar">
                  <ConfiguracionPage />
                </RequirePermiso>
              }
            />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
