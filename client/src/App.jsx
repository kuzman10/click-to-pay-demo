import { Link, Route, Routes } from 'react-router';

import Header from './components/Header.jsx';
import ShopPage from './pages/ShopPage.jsx';
import CheckoutPage from './pages/CheckoutPage.jsx';

function NotFoundPage() {
  return (
    <main className="checkout-page">
      <h1>Page not found</h1>
      <Link to="/">Back to the shop</Link>
    </main>
  );
}

export default function App() {
  return (
    <>
      <Header />

      <Routes>
        <Route path="/" element={<ShopPage />} />
        <Route path="/checkout" element={<CheckoutPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </>
  );
}
