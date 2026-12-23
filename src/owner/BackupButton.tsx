import { useState } from 'react';
import { BACKUP_TABLES, type BackupPage } from '../../shared/backup';
import { businessDate } from '../../shared/businessDate';
import { api, errorText } from '../api';

/** Gom từng trang dữ liệu rồi lưu thành một tệp trên máy của chủ quán. */
export default function BackupButton() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const download = async () => {
    setBusy(true);
    try {
      const data: Record<string, unknown[]> = {};
      for (const table of BACKUP_TABLES) {
        setMessage(`Đang tải ${table}…`);
        const rows: unknown[] = [];
        let after: number | null = 0;
        while (after !== null) {
          const page: BackupPage = await api(`/owner/export/${table}?after=${String(after)}`);
          rows.push(...page.rows);
          after = page.next;
        }
        // Có đơn mới giữa hai trang thì một dòng có thể lặp lại: bỏ bản trùng.
        data[table] = [...new Map(rows.map((row) => [JSON.stringify(row), row])).values()];
      }
      const link = document.createElement('a');
      link.href = URL.createObjectURL(
        new Blob([JSON.stringify(data)], { type: 'application/json' }),
      );
      link.download = `hana-sao-luu-${businessDate(Date.now())}.json`;
      link.click();
      URL.revokeObjectURL(link.href);
      setMessage(
        'Đã tải. Cất tệp ở nơi riêng (có số tài khoản và doanh thu). Nên tải lúc quán đã nghỉ.',
      );
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <button
        className="w-full rounded-xl border py-3"
        disabled={busy}
        onClick={() => void download()}
      >
        Tải bản sao lưu
      </button>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
