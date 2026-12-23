import { useState } from 'react';
import { api, errorText } from '../api';
import { btnPrimary, btnSecondary, field } from '../ui';

// Đăng nhập thử bằng token chỉ có ở cục bộ; server cũng chặn ở nơi khác.
const DEV_LOGIN = location.hostname === 'localhost';

export default function Activate({
  notice,
  onDone,
}: {
  notice: string | null;
  onDone: () => void;
}) {
  const [code, setCode] = useState('');
  const [label, setLabel] = useState('Máy quầy');
  const [token, setToken] = useState('');
  const [message, setMessage] = useState<string | null>(notice);
  const submit = (path: string, json: unknown) => {
    api(path, { json }).then(onDone, (error: unknown) => {
      setMessage(errorText(error));
    });
  };
  return (
    <main className="grid min-h-dvh md:grid-cols-[2fr_3fr]">
      <div className="bg-hero flex flex-col items-center justify-center gap-4 p-8 text-center text-cream">
        <img src="/icon-192.png" alt="" className="size-32 rounded-[2rem] shadow-lg" />
        <p className="font-display text-4xl font-bold">HANA Coffee</p>
        <p className="text-lg opacity-80">Máy quầy</p>
      </div>
      <div className="mx-auto w-full max-w-md space-y-5 self-center p-6">
        {message && (
          <p role="alert" className="rounded-2xl bg-amber-100 p-3 font-semibold">
            {message}
          </p>
        )}
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            submit('/device/activate', { code, label });
          }}
        >
          <h1 className="font-display text-2xl font-bold text-brand">Kích hoạt máy quầy</h1>
          <ol className="list-decimal pl-5 text-muted">
            <li>Chủ quán mở trang /chu trên điện thoại.</li>
            <li>Bấm tạo mã kích hoạt.</li>
            <li>Nhập mã vào ô dưới đây.</li>
          </ol>
          <label className="block font-semibold">
            Mã kích hoạt
            <input
              className={`${field} min-h-14 text-center text-3xl tracking-[.3em] uppercase`}
              autoCapitalize="characters"
              autoComplete="off"
              required
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
              }}
            />
          </label>
          <label className="block font-semibold">
            Tên máy
            <input
              className={field}
              required
              maxLength={40}
              value={label}
              onChange={(e) => {
                setLabel(e.target.value);
              }}
            />
          </label>
          <button className={`${btnPrimary} min-h-14 w-full text-lg`}>Kích hoạt</button>
        </form>
        {DEV_LOGIN && (
          <form
            className="space-y-3 border-t pt-4"
            onSubmit={(event) => {
              event.preventDefault();
              submit('/dev/counter-login', { token });
            }}
          >
            <label className="block">
              Token quầy (chỉ để thử)
              <input
                className={field}
                type="password"
                value={token}
                onChange={(e) => {
                  setToken(e.target.value);
                }}
              />
            </label>
            <button className={`${btnSecondary} w-full`}>Vào quầy</button>
          </form>
        )}
      </div>
    </main>
  );
}
