import type { UserProfile } from '../types';

export default function Avatar({ user, size = 'md' }: { user: Pick<UserProfile, 'name' | 'avatarColor'>; size?: 'sm' | 'md' | 'lg' }) {
  const sizes = { sm: 'h-9 w-9 text-xs', md: 'h-11 w-11 text-sm', lg: 'h-20 w-20 text-2xl' };
  const initials = user.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  return <span aria-hidden="true" className={`avatar ${sizes[size]} ${user.avatarColor || 'bg-red-500 text-white'}`}>{initials || 'R'}</span>;
}
