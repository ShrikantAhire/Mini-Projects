// Minimal inline icon set (stroke icons, 24px grid).
const I = ({ d, size = 18, fill = 'none', children, ...p }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}>
    {d ? <path d={d} /> : children}
  </svg>
);
export const Play = (p) => <I {...p} fill="currentColor" stroke="none" d="M7 4.5v15l13-7.5z" />;
export const Pause = (p) => <I {...p} fill="currentColor" stroke="none" d="M6 4h4v16H6zM14 4h4v16h-4z" />;
export const Undo = (p) => <I {...p} d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />;
export const Redo = (p) => <I {...p} d="m15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />;
export const Scissors = (p) => (
  <I {...p}>
    <circle cx="6" cy="6" r="3" />
    <circle cx="6" cy="18" r="3" />
    <path d="M20 4 8.12 15.88M14.47 14.48 20 20M8.12 8.12 12 12" />
  </I>
);
export const Trash = (p) => <I {...p} d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />;
export const ZoomIn = (p) => <I {...p} d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-4.3-4.3M11 8v6M8 11h6" />;
export const ZoomOut = (p) => <I {...p} d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-4.3-4.3M8 11h6" />;
export const Film = (p) => <I {...p} d="M4 4h16v16H4zM8 4v16M16 4v16M4 8h4M4 12h4M4 16h4M16 8h4M16 12h4M16 16h4" />;
export const Type = (p) => <I {...p} d="M4 7V4h16v3M9 20h6M12 4v16" />;
export const Smile = (p) => (
  <I {...p}>
    <circle cx="12" cy="12" r="10" />
    <path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01" />
  </I>
);
export const Captions = (p) => <I {...p} d="M3 5h18v14H3zM7 15h4M13 15h4M7 11h10" />;
export const Wave = (p) => <I {...p} d="M2 12h2M6 8v8M10 5v14M14 9v6M18 7v10M22 12h-2" />;
export const Download = (p) => <I {...p} d="M12 3v12M7 10l5 5 5-5M4 19h16" />;
export const Upload = (p) => <I {...p} d="M12 21V9M7 14l5-5 5 5M4 5h16" />;
export const ImageIcon = (p) => <I {...p} d="M3 4h18v16H3zM3 16l5-5 4 4 3-3 6 6M15 9h.01" />;
export const X = (p) => <I {...p} d="M18 6 6 18M6 6l12 12" />;
export const Sparkles = (p) => <I {...p} d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z" />;
export const Volume = (p) => <I {...p} d="M11 5 6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" />;
export const Mute = (p) => <I {...p} d="M11 5 6 9H2v6h4l5 4zM22 9l-6 6M16 9l6 6" />;
export const Plus = (p) => <I {...p} d="M12 5v14M5 12h14" />;
export const Maximize = (p) => <I {...p} d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />;
export const Keyboard = (p) => <I {...p} d="M2 6h20v12H2zM6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10" />;
export const SkipBack = (p) => <I {...p} d="M19 20 9 12l10-8zM5 19V5" />;
