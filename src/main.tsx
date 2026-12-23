import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import GuestPage from './guest/GuestPage';
import { Notice } from './guest/States';

// Màn quầy là chunk riêng để trang khách nhỏ (NFR-02)
const CounterPage = lazy(() => import('./counter/CounterPage'));
const OwnerPage = lazy(() => import('./owner/OwnerPage'));

function App() {
  const code = /^\/t\/([^/]+)$/.exec(location.pathname)?.[1];
  if (code) return <GuestPage code={decodeURIComponent(code)} />;
  if (location.pathname === '/quay') return <CounterPage />;
  if (location.pathname === '/chu') return <OwnerPage />;
  return (
    <Notice
      title="Quét mã QR trên bàn để gọi món"
      art={
        <svg
          viewBox="0 0 96 96"
          className="size-28 text-brand"
          fill="none"
          stroke="currentColor"
          strokeWidth="4"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <rect x="24" y="8" width="48" height="80" rx="8" />
          <path d="M42 16h12M34 32h10v10H34zM52 32h10v10H52zM34 52h10v10H34zM52 52h4M62 62h0M52 62h0M62 52h0" />
        </svg>
      }
    />
  );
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
