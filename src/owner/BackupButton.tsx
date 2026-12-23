import { useState } from 'react';
import { BACKUP_TABLES, type BackupPage } from '../../shared/backup';
import { businessDate } from '../../shared/businessDate';
import { api, errorText } from '../api';
import { btnPrimary, card } from '../ui';

/** Gom từng trang dữ liệu rồi lưu thành một tệp trên máy của chủ quán. */
export default function BackupButton() {
  const [done, setDone] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const busy = done !== null;

  const download = async () => {
    setMessage(null);
    try {
      const data: Record<string, unknown[]> = {};
      for (const [index, table] of BACKUP_TABLES.entries()) {
        setDone(index);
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
      setMessage('Đã tải. Cất tệp ở nơi riêng (có số tài khoản và doanh thu).');
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setDone(null);
    }
  };

  return (
    <div className={`${card} space-y-3`}>
      <p className="text-muted">
        Tải toàn bộ đơn, thực đơn và doanh thu về máy bạn. Nên làm mỗi tuần, lúc quán đã nghỉ.
      </p>
      <button
        type="button"
        className={`${btnPrimary} w-full`}
        disabled={busy}
        onClick={() => void download()}
      >
        Tải bản sao lưu
      </button>
      {busy && (
        <>
          <progress className="w-full" max={BACKUP_TABLES.length} value={done} />
          <p role="status">
            Đang tải {done + 1}/{BACKUP_TABLES.length}…
          </p>
        </>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
