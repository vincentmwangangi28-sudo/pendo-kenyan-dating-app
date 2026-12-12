import React, { useEffect, useState } from 'react';

interface SafeAvatarProps {
  src?: string | null;
  alt?: string;
  name?: string;
  className?: string;
  fallbackClassName?: string;
  loading?: 'lazy' | 'eager';
}

function getInitials(name?: string): string {
  const cleaned = (name || '').trim();
  if (!cleaned) return 'P';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

export const SafeAvatar: React.FC<SafeAvatarProps> = ({
  src,
  alt,
  name,
  className = 'w-full h-full object-cover',
  fallbackClassName = 'w-full h-full bg-gradient-to-br from-rose-600 to-slate-900 text-white font-extrabold flex items-center justify-center',
  loading = 'lazy',
}) => {
  const [hasError, setHasError] = useState(false);
  const resolvedAlt = alt || name || 'Member photo';

  useEffect(() => {
    setHasError(false);
  }, [src]);

  if (!src || hasError) {
    return (
      <div
        role="img"
        aria-label={resolvedAlt}
        className={`${fallbackClassName} select-none`}
      >
        <span>{getInitials(name || resolvedAlt)}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={resolvedAlt}
      loading={loading}
      onError={() => setHasError(true)}
      className={className}
    />
  );
};
