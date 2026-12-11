import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { CreateOrderPage } from './pages/CreateOrderPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { OrderDetailPage } from './pages/OrderDetailPage.tsx';
import { ReviewOrderPage } from './pages/ReviewOrderPage.tsx';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/new" element={<CreateOrderPage />} />
        <Route path="/orders/:id/review" element={<ReviewOrderPage />} />
        <Route path="/orders/:id" element={<OrderDetailPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
