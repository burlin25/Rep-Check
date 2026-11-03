import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowLeft, ArrowUpRight, Heart, ImagePlus, MessageCircle, Send, Users } from 'lucide-react';
import type { SocialUser } from '../socialTypes';
import type { WorkoutPost } from '../types';
import Avatar from './Avatar';

interface FeedTabProps {
  posts: WorkoutPost[];
  currentUser: SocialUser;
  following: SocialUser[];
  onLike: (postId: string, liked: boolean) => Promise<void>;
  onComment: (postId: string, text: string) => Promise<void>;
  onPost: () => void;
  onDiscover: () => void;
  onViewUser: (userId: string) => void;
  focusedPostId: string | null;
  onClearFocus: () => void;
}

export function timeAgo(timestamp: string) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

interface PostCardProps {
  post: WorkoutPost;
  currentUser: SocialUser;
  onLike: FeedTabProps['onLike'];
  onComment: FeedTabProps['onComment'];
  onViewUser: FeedTabProps['onViewUser'];
}

function PostCard({ post, currentUser, onLike, onComment, onViewUser }: PostCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [comment, setComment] = useState('');
  const [pending, setPending] = useState<'like' | 'comment' | null>(null);
  const [error, setError] = useState('');
  const commentInput = useRef<HTMLInputElement>(null);
  const author = { name: post.buddyName, avatarColor: post.buddyAvatarColor };
  useEffect(() => { if (expanded) commentInput.current?.focus(); }, [expanded]);

  const toggleLike = async () => {
    if (pending) return;
    setPending('like'); setError('');
    try { await onLike(post.id, !post.hasFistBumped); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not like this post.'); }
    finally { setPending(null); }
  };

  const submitComment = async (event: FormEvent) => {
    event.preventDefault();
    if (!comment.trim() || pending) return;
    setPending('comment'); setError('');
    try { await onComment(post.id, comment.trim()); setComment(''); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not send this comment.'); }
    finally { setPending(null); }
  };

  return <article className="panel post-card" aria-label={`${post.buddyName}'s workout: ${post.exercise}`}>
    <header className="post-heading">
      <button className="person-link" onClick={() => onViewUser(post.buddyId)}>
        <Avatar user={author} />
        <span className="min-w-0 text-left"><strong className="block truncate">{post.buddyName}</strong><span className="muted text-xs">{post.buddyHandle}</span></span>
      </button>
      <time className="muted text-xs whitespace-nowrap" dateTime={post.timestamp}>{timeAgo(post.timestamp)}</time>
    </header>
    {post.dualImageFront && <div className="post-photo"><img src={post.dualImageFront} alt={`${post.exercise} workout shared by ${post.buddyName}`} loading="lazy" decoding="async" /><span className="photo-label">{post.exercise}</span></div>}
    <div className="post-body">
      <div className="post-actions">
        <button className={`post-action ${post.hasFistBumped ? 'is-liked' : ''}`} aria-pressed={post.hasFistBumped} aria-label={`${post.hasFistBumped ? 'Unlike' : 'Like'} ${post.buddyName}'s workout`} disabled={pending !== null} onClick={toggleLike}>
          <Heart size={22} fill={post.hasFistBumped ? 'currentColor' : 'none'} /><span>{post.fistBumps > 0 ? post.fistBumps : 'Like'}</span>
        </button>
        <button className="post-action" aria-expanded={expanded} aria-controls={`comments-${post.id}`} onClick={() => setExpanded(value => !value)}><MessageCircle size={22} /><span>{post.comments.length > 0 ? post.comments.length : 'Comment'}</span></button>
        <span className="workout-type">Workout</span>
      </div>
      {post.notes ? <p className="post-caption"><strong>{post.buddyName.split(' ')[0]}</strong> {post.notes}</p> : <p className="post-caption"><strong>{post.exercise}</strong></p>}
      {!expanded && post.comments.length > 0 && <button className="text-link muted mt-3" onClick={() => setExpanded(true)}>View {post.comments.length === 1 ? 'comment' : `all ${post.comments.length} comments`}</button>}
      {error && <p className="error-message mt-3" role="alert">{error}</p>}
      {expanded && <section id={`comments-${post.id}`} className="comments-section" aria-label="Comments">
        {post.comments.length === 0 && <p className="muted text-sm">Be the first to cheer them on.</p>}
        {post.comments.map(item => <div key={item.id} className="comment-row"><span className="comment-initial" aria-hidden="true">{item.buddyName[0]?.toUpperCase()}</span><div className="min-w-0"><p className="text-sm break-words"><strong>{item.buddyName}</strong> {item.text}</p><time className="muted text-xs" dateTime={item.timestamp}>{timeAgo(item.timestamp)}</time></div></div>)}
        <form onSubmit={submitComment} className="comment-form"><Avatar user={currentUser} size="sm" /><input ref={commentInput} className="field" aria-label="Write a comment" placeholder="Leave some encouragement…" value={comment} maxLength={500} onChange={e => setComment(e.target.value)} /><button className="icon-button" type="submit" disabled={!comment.trim() || pending !== null} aria-label="Send comment"><Send size={18} /></button></form>
      </section>}
    </div>
  </article>;
}

export default function FeedTab(props: FeedTabProps) {
  const { currentUser, posts, following, onPost, onDiscover, focusedPostId, onClearFocus } = props;
  const [filter, setFilter] = useState<'everyone' | 'following'>('everyone');
  const followed = new Set(following.map(user => user.id));
  const visiblePosts = focusedPostId ? posts.filter(post => post.id === focusedPostId) : posts.filter(post => filter === 'everyone' || post.buddyId === currentUser.id || followed.has(post.buddyId));
  return <div className="view-stack">
    <div className="view-heading"><div><p className="eyebrow">THE DAILY CHECK-IN</p><h1>Your feed<span className="accent">.</span></h1></div><button className="icon-button" onClick={onDiscover} aria-label="Find people"><Users size={21} /></button></div>
    <div className="panel feed-composer"><Avatar user={currentUser} /><button onClick={onPost} className="composer-prompt">What did you train today?</button><button className="icon-button accent" aria-label="Share a workout photo" onClick={onPost}><ImagePlus size={23} /></button></div>
    {focusedPostId ? <button className="text-link inline-flex items-center gap-2" onClick={onClearFocus}><ArrowLeft size={17} />Back to your feed</button> : <div className="feed-tabs" aria-label="Feed filters"><button className={filter === 'everyone' ? 'selected' : ''} aria-pressed={filter === 'everyone'} onClick={() => setFilter('everyone')}>Everyone</button><button className={filter === 'following' ? 'selected' : ''} aria-pressed={filter === 'following'} onClick={() => setFilter('following')}>Following</button><span className="muted text-xs">Latest workouts</span></div>}
    {visiblePosts.length === 0 ? <div className="panel feed-empty"><span className="empty-icon"><ImagePlus size={32} strokeWidth={1.5} /></span><p className="eyebrow">EVERY REP STARTS SOMEWHERE</p><h2>{focusedPostId ? 'This post isn’t available' : filter === 'following' ? 'Build your training circle' : 'Start the conversation'}</h2><p className="muted">{focusedPostId ? 'Head back to the feed to see the latest workouts.' : filter === 'following' ? 'Follow people to see their workouts here. A little encouragement goes a long way.' : 'Your feed is ready for its first workout. Share a photo, celebrate the effort, and give your people something to cheer on.'}</p><button className="button-primary" onClick={focusedPostId ? onClearFocus : filter === 'following' ? onDiscover : onPost}>{focusedPostId ? 'Back to feed' : filter === 'following' ? 'Find your people' : 'Share your first workout'}<ArrowUpRight size={18} /></button></div> : visiblePosts.map(post => <div key={post.id}><PostCard post={post} currentUser={currentUser} onLike={props.onLike} onComment={props.onComment} onViewUser={props.onViewUser} /></div>)}
  </div>;
}
