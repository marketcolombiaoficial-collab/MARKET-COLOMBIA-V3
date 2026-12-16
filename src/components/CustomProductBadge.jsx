import React from 'react';

export default function CustomProductBadge({
  text,
  bgColor = '#123B5D',
  textColor = '#FFFFFF',
  glow = 'soft',
}) {
  if (!text || !String(text).trim()) return null;

  const glowStyle =
    glow === 'high'
      ? { boxShadow: `0 0 16px ${bgColor}b3` }
      : glow === 'soft'
        ? { boxShadow: `0 0 8px ${bgColor}66` }
        : {};

  return (
    <span
      style={{
        backgroundColor: bgColor,
        color: textColor,
        ...glowStyle,
      }}
      className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-extrabold tracking-wide shadow-sm select-none"
    >
      {text.trim()}
    </span>
  );
}
