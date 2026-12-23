import { useId } from 'react';

type Extra = 'peach' | 'pearl' | 'foam' | 'leaf' | null;

/** Màu ly đoán theo tên món; chỉ để minh họa khi món chưa có ảnh. */
const STYLES: [RegExp, string, string, string, Extra][] = [
  [/muối/i, '#9a6238', '#35180c', '#efdfd0', 'foam'],
  [/bạc x|sữa chua/i, '#f0d9bd', '#b98458', '#f5ece0', 'foam'],
  [/trà sữa/i, '#e8c49a', '#b07a4c', '#f5e6d3', 'pearl'],
  [/cà ?phê|cafe|coffee|cacao|socola/i, '#c08a5c', '#4a2414', '#efdfd0', null],
  [/đào|cam|xoài|quất/i, '#ffc56b', '#e2621b', '#ffe9cf', 'peach'],
  [/vải|dâu|nhãn/i, '#ffd9d6', '#e98a8f', '#ffe4e2', 'leaf'],
  [/sen|kem|vàng/i, '#f7e3a1', '#c8912f', '#fbf0cf', 'foam'],
  [/chanh|matcha|xanh|bạc hà/i, '#e6f3b0', '#8fb83f', '#eef5d8', 'leaf'],
];

const styleOf = (name: string) =>
  STYLES.find(([pattern]) => pattern.test(name)) ?? [/./, '#f3c27a', '#a85a22', '#f7e6d2', null];

export const cupTint = (name: string) => styleOf(name)[3];

export default function Cup({ name, className }: { name: string; className?: string }) {
  const id = useId();
  const [, top, bottom, , extra] = styleOf(name);
  return (
    <svg viewBox="0 0 120 130" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset=".15" stopColor={top} />
          <stop offset=".85" stopColor={bottom} />
        </linearGradient>
      </defs>
      <ellipse cx="60" cy="121" rx="34" ry="6" opacity=".14" />
      <path d="M70 4 L79 6 L66 52 L59 50Z" fill="#8a1620" />
      <path d="M27 32 H93 L84 115 Q83 121 76 121 H44 Q37 121 36 115Z" fill="#fff" opacity=".55" />
      <path d="M30 42 H90 L82 113 Q81 117 76 117 H44 Q39 117 38 113Z" fill={`url(#${id})`} />
      <g fill="#fff" opacity=".38">
        <rect x="40" y="47" width="17" height="17" rx="4" transform="rotate(-14 48 55)" />
        <rect x="62" y="52" width="16" height="16" rx="4" transform="rotate(18 70 60)" />
        <rect x="50" y="66" width="14" height="14" rx="4" transform="rotate(8 57 73)" />
      </g>
      {extra === 'peach' && (
        <>
          <path d="M62 80 a14 14 0 0 1 20 6 l-20 4z" fill="#ffb45e" />
          <circle cx="48" cy="96" r="10" fill="#ffd45e" stroke="#f08a1d" strokeWidth="3" />
        </>
      )}
      {extra === 'pearl' && (
        <g fill="#3a1f14">
          {[
            [46, 108],
            [57, 110],
            [68, 108],
            [75, 103],
            [51, 101],
            [63, 102],
          ].map(([x, y]) => (
            <circle key={`${String(x)}-${String(y)}`} cx={x} cy={y} r="5" />
          ))}
        </g>
      )}
      {extra === 'foam' && <path d="M30 42 H90 L88 58 Q75 66 60 59 Q45 53 32 60Z" fill="#fff6e3" />}
      {extra === 'leaf' && (
        <>
          <path d="M42 90 q12 -16 24 -2 q-12 14 -24 2z" fill="#3f7d3a" />
          <circle cx="72" cy="100" r="9" fill="#fdfbf0" />
        </>
      )}
      <path d="M38 46 L45 110" stroke="#fff" strokeWidth="4" opacity=".5" strokeLinecap="round" />
      <rect x="23" y="27" width="74" height="9" rx="4" fill="#f3ece2" />
    </svg>
  );
}
