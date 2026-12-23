const PATHS = {
  orders: 'M5 4h14v16l-3-2-4 2-4-2-3 2zM9 9h6M9 13h6',
  plus: 'M12 5v14M5 12h14',
  table: 'M3 9h18M5 9l-1 11M19 9l1 11M12 9v11M7 5h10l4 4H3z',
  menu: 'M4 6h16M4 12h16M4 18h10',
  bell: 'M6 16V10a6 6 0 0112 0v6l2 2H4zM10 21h4',
  scan: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M4 12h16',
  print: 'M7 9V3h10v6M7 18H4V9h16v9h-3M7 14h10v7H7z',
};

export default function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-6 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
