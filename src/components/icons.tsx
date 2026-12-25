// Small pixel-art icons (12×12 grid, currentColor) that match the pixel font.
// Use these — not emoji — for icons (see AGENTS.md).

type IconProps = { className?: string };

const base = "inline-block shrink-0";

function Pixel({ d, className = "h-3.5 w-3.5" }: { d: string; className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      className={`${base} ${className}`}
      fill="currentColor"
    >
      <path d={d} />
    </svg>
  );
}

/** Padlock. */
export const LockIcon = ({ className }: IconProps) => (
  <Pixel className={className} d="M4 1h4v1H4zM3 2h1v3H3zM8 2h1v3H8zM2 5h8v6H2zM5 7v2h2V7z" />
);

/** Document with a folded corner (PDF / file). */
export const FileIcon = ({ className }: IconProps) => (
  <Pixel
    className={className}
    d="M2 1h5v1H2zM7 2h1v1H7zM8 3h1v1H8zM2 2h1v9H2zM9 4h1v7H9zM3 10h6v1H3zM7 1h1v3h2v1H7zM4 6h4v1H4zM4 8h4v1H4z"
  />
);

/** Paperclip. */
export const ClipIcon = ({ className }: IconProps) => (
  <Pixel
    className={className}
    d="M5 1h3v1H5zM4 2h1v7H4zM8 2h1v7H8zM5 9h3v1H5zM6 3h1v5H6zM3 9h1v1H3zM2 5h1v4H2zM3 10h4v1H3z"
  />
);

/** Four-point sparkle (AI). */
export const SparkleIcon = ({ className }: IconProps) => (
  <Pixel
    className={className}
    d="M5 1h2v2H5zM5 3h2v2H5zM1 5h2v2H1zM3 5h6v2H3zM9 5h2v2H9zM5 7h2v2H5zM5 9h2v2H5zM4 4h1v1H4zM7 4h1v1H7zM4 7h1v1H4zM7 7h1v1H7z"
  />
);
