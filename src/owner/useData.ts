import { useEffect, useState } from 'react';
import { api } from '../api';

/** Tải một đường dẫn của trang chủ quán; `fail` giữ nguyên giữa các lần vẽ. */
// Kiểu trả về do nơi gọi chọn, giống `api<T>`.
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
export function useData<T>(path: string, fail: (error: unknown) => void): T | null {
  const [data, setData] = useState<T | null>(null);
  useEffect(() => {
    api<T>(path).then(setData, fail);
  }, [path, fail]);
  return data;
}
