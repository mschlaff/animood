import { UserRound } from 'lucide-react';

export const AVATAR_COLORS = ['#1b2a4a', '#3b82c4', '#6cb8e8', '#8b7cc8', '#d9719a', '#e49a4a', '#4aa88a', '#d95f5f'];

export function displayName(profile, email) {
  return profile?.name?.trim() || (email ? email.split('@')[0] : '');
}

/** Initial on a coloured disc; a person icon when there is no name yet. */
export default function Avatar({ name, color, size = 32 }) {
  const initial = name?.trim()?.[0]?.toUpperCase();
  return (
    <span className="avatar" style={{ width: size, height: size, background: color || AVATAR_COLORS[0], fontSize: size * 0.45 }} aria-hidden="true">
      {initial || <UserRound size={size * 0.55} />}
    </span>
  );
}
