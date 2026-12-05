import { Navigate, Route, Routes } from 'react-router-dom';
import { useApp } from './lib/app-context.jsx';
import Layout from './components/Layout.jsx';
import { Spinner } from './components/ui.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Sales from './pages/Sales.jsx';
import Products from './pages/Products.jsx';
import Inventory from './pages/Inventory.jsx';
import Customers from './pages/Customers.jsx';
import Purchasing from './pages/Purchasing.jsx';
import Reports from './pages/Reports.jsx';
import Shifts from './pages/Shifts.jsx';
import Users from './pages/Users.jsx';
import SettingsPage from './pages/Settings.jsx';

function Guard({ perm, children }) {
  const { can } = useApp();
  return can(perm) ? children : <Navigate to="/pos" replace />;
}

export default function App() {
  const { session, booting, can } = useApp();
  if (booting) return <div className="boot"><img src="/icon-192.png" alt="" /><Spinner label="Starting Codexus POS" /></div>;
  if (!session) {
    return (
      <Routes>
        <Route path="*" element={<Login />} />
      </Routes>
    );
  }
  const home = can('reports.view') ? '/dashboard' : '/pos';
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/pos" element={<Guard perm="pos.sell"><Register /></Guard>} />
        <Route path="/dashboard" element={<Guard perm="reports.view"><Dashboard /></Guard>} />
        <Route path="/sales" element={<Guard perm="sales.view"><Sales /></Guard>} />
        <Route path="/products" element={<Guard perm="products.view"><Products /></Guard>} />
        <Route path="/inventory" element={<Guard perm="inventory.manage"><Inventory /></Guard>} />
        <Route path="/customers" element={<Guard perm="customers.view"><Customers /></Guard>} />
        <Route path="/purchasing" element={<Guard perm="suppliers.manage"><Purchasing /></Guard>} />
        <Route path="/reports" element={<Guard perm="reports.view"><Reports /></Guard>} />
        <Route path="/shifts" element={<Guard perm="shifts.manage"><Shifts /></Guard>} />
        <Route path="/users" element={<Guard perm="users.manage"><Users /></Guard>} />
        <Route path="/settings" element={<Guard perm="settings.manage"><SettingsPage /></Guard>} />
        <Route path="*" element={<Navigate to={home} replace />} />
      </Route>
    </Routes>
  );
}
