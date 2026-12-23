import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import GuestPage from './guest/GuestPage';

// Màn quầy là chunk riêng để trang khách nhỏ (NFR-02)
const CounterPage = lazy(() => import('./counter/CounterPage'));
const OwnerPage = lazy(() => import('./owner/OwnerPage'));

function App() {
  const code = /^\/t\/([^/]+)$/.exec(location.pathname)?.[1];
  if (code) return <GuestPage code={decodeURIComponent(code)} />;
  if (location.pathname === '/quay') return <CounterPage />;
  if (location.pathname === '/chu') return <OwnerPage />;
  return <p className="p-6 text-center">Quét mã QR trên bàn để gọi món.</p>;
}

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <Suspense fallback={<p className="p-6 text-center">Đang tải…</p>}>
        <App />
      </Suspense>
    </StrictMode>,
  );
}
