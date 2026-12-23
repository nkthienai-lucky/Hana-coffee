import Cup, { cupTint } from './Cup';

/** Ảnh món; chưa có ảnh thì vẽ ly minh họa. */
export default function Thumb({
  name,
  imagePath,
  className,
}: {
  name: string;
  imagePath: string | null;
  className: string;
}) {
  if (imagePath)
    return <img src={imagePath} alt="" loading="lazy" className={`${className} object-cover`} />;
  return (
    <span
      className={`${className} grid place-items-center`}
      style={{ background: cupTint(name) }}
      aria-hidden="true"
    >
      <Cup name={name} className="h-[82%]" />
    </span>
  );
}
