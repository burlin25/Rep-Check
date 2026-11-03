import { useState } from 'react';
import { ArrowLeft, Search, UserCheck, UserPlus, Users } from 'lucide-react';
import type { SocialUser } from '../socialTypes';
import type { WorkoutPost } from '../types';
import Avatar from './Avatar';

interface Props {
  users: SocialUser[];
  posts: WorkoutPost[];
  currentUser: SocialUser;
  onFollow: (id: string, following: boolean) => Promise<void>;
  selectedUserId: string | null;
  onSelectUser: (id: string | null) => void;
  onOpenPost: (id: string) => void;
}

export function FollowButton({ user, onFollow }: { user: SocialUser; onFollow: Props['onFollow'] }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const follow = async () => {
    setBusy(true); setError('');
    try { await onFollow(user.id, !user.isFollowing); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not update follow.'); }
    finally { setBusy(false); }
  };
  return <div className="follow-control"><button disabled={busy} className={user.isFollowing ? 'button-secondary' : 'button-primary'} aria-label={`${user.isFollowing ? 'Unfollow' : 'Follow'} ${user.name}`} onClick={follow}>{user.isFollowing ? <UserCheck size={15} /> : <UserPlus size={15} />}{busy ? 'Saving…' : user.isFollowing ? 'Following' : 'Follow'}</button>{error && <p className="error-message" role="alert">{error}</p>}</div>;
}

export default function DiscoverTab({ users, posts, currentUser, onFollow, selectedUserId, onSelectUser, onOpenPost }: Props) {
  const [query, setQuery] = useState('');
  const others = users.filter(user => user.id !== currentUser.id);
  const matching = others.filter(user => `${user.name} ${user.handle}`.toLowerCase().includes(query.trim().toLowerCase()));
  const selected = others.find(user => user.id === selectedUserId);
  if (selected) {
    const workouts = posts.filter(post => post.buddyId === selected.id);
    return <div className="view-stack"><button className="text-link inline-flex items-center gap-2" onClick={() => onSelectUser(null)}><ArrowLeft size={18} />Back to people</button><section className="panel people-profile"><div className="profile-cover" /><div className="people-profile-body"><Avatar user={selected} size="lg" /><div className="flex flex-wrap justify-between items-center gap-4 mt-4"><div><h1 className="text-2xl font-bold">{selected.name}</h1><p className="muted mt-1">{selected.handle}</p></div><FollowButton user={selected} onFollow={onFollow} /></div>{selected.bio && <p className="mt-5 whitespace-pre-wrap break-words">{selected.bio}</p>}<div className="social-counts"><span><strong>{selected.postCount}</strong> posts</span><span><strong>{selected.followerCount}</strong> followers</span><span><strong>{selected.followingCount}</strong> following</span></div></div></section><h2 className="text-lg font-bold">Workouts</h2>{workouts.length === 0 ? <div className="panel p-8 text-center muted">No workouts shared yet.</div> : <div className="workout-grid">{workouts.map(post => <button key={post.id} onClick={() => onOpenPost(post.id)} aria-label={`View ${post.exercise}`}><img src={post.dualImageFront} alt={post.exercise} loading="lazy" /><span>{post.exercise}</span></button>)}</div>}</div>;
  }
  return <div className="view-stack"><div className="view-heading"><div><p className="eyebrow">BETTER TOGETHER</p><h1>Find your people<span className="accent">.</span></h1></div></div><label className="search-field"><Search size={20} /><input aria-label="Search registered users" placeholder="Search by name or @handle" maxLength={80} value={query} onChange={e => setQuery(e.target.value)} /></label><div className="flex justify-between items-center"><h2 className="text-sm font-semibold">{query ? 'Search results' : 'The RepCheck community'}</h2><span className="muted text-xs">{matching.length} {matching.length === 1 ? 'person' : 'people'}</span></div>{matching.length === 0 ? <div className="panel feed-empty"><span className="empty-icon"><Users size={30} /></span><h2>{query ? 'No matching accounts' : 'Your community starts here'}</h2><p className="muted">{query ? 'Try a different name or handle. You can only follow people who have registered on RepCheck.' : 'When someone creates an account on this RepCheck server, they’ll appear here. Ask your training partner to sign up, then find their handle.'}</p></div> : <div className="panel divide-y divide-white/5">{matching.map(user => <div className="person-row" key={user.id}><button className="person-link min-w-0" onClick={() => onSelectUser(user.id)}><Avatar user={user} /><span className="min-w-0 text-left"><strong className="block truncate">{user.name}</strong><span className="muted text-sm block truncate">{user.handle}</span>{user.bio && <span className="muted text-xs block truncate mt-1 max-w-56">{user.bio}</span>}</span></button><FollowButton user={user} onFollow={onFollow} /></div>)}</div>}</div>;
}
