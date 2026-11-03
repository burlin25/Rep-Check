import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Compass, Dumbbell, LoaderCircle, LogOut, MessageCircle, Plus, UserRound } from 'lucide-react';
import AuthView from './components/AuthView';
import ChatsTab from './components/ChatsTab';
import DiscoverTab from './components/DiscoverTab';
import FeedTab from './components/FeedTab';
import MobileFrame from './components/MobileFrame';
import PostTab from './components/PostTab';
import ProfileTab from './components/ProfileTab';
import { api, ApiError } from './lib/api';
import type { GroupChat, PersonalPR } from './types';
import type { PostInput, SocialState, TabName } from './socialTypes';

const tabs: Array<{ id: TabName; label: string; icon: typeof Dumbbell }> = [
  { id: 'feed', label: 'Feed', icon: Dumbbell },
  { id: 'discover', label: 'People', icon: Compass },
  { id: 'post', label: 'Post', icon: Plus },
  { id: 'chats', label: 'Chats', icon: MessageCircle },
  { id: 'profile', label: 'Profile', icon: UserRound },
];

export default function App() {
  const [state, setState] = useState<SocialState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const refreshState = useCallback(async () => {
    const next = await api<SocialState>('/state');
    setState(next);
    setLoadError('');
  }, []);

  useEffect(() => {
    refreshState().catch((error) => {
      if (error instanceof ApiError && error.status === 401) return;
      console.error(error);
      setLoadError('RepCheck could not reach the community right now.');
    }).finally(() => setLoading(false));
  }, [refreshState]);

  const handleAuthenticated = async () => { await refreshState(); };
  const handleLogout = useCallback(() => setState(null), []);
  if (loading) return <AppShell><div className="loading-state"><LoaderCircle className="animate-spin" size={26} /><span>Loading RepCheck…</span></div></AppShell>;
  if (loadError && !state) return <AppShell><section className="panel auth-card form-panel connection-error" role="alert"><p className="eyebrow">TEMPORARY CONNECTION ISSUE</p><h1>We couldn’t load RepCheck.</h1><p className="muted">Check that the app server is running, then try again.</p><button className="button-primary mt-5" onClick={() => { setLoading(true); setLoadError(''); refreshState().catch(() => setLoadError('RepCheck could not reach the community right now.')).finally(() => setLoading(false)); }}><span>Try again</span></button></section></AppShell>;
  if (!state) return <AppShell><AuthView onAuthenticated={handleAuthenticated} /></AppShell>;
  return <AppShell><SocialApp initialState={state} refreshState={refreshState} onLogout={handleLogout} /></AppShell>;
}

function AppShell({ children }: { children: ReactNode }) {
  return <MobileFrame><div className="site-shell">{children}</div></MobileFrame>;
}

interface SocialAppProps {
  initialState: SocialState;
  refreshState: () => Promise<void>;
  onLogout: () => void;
}

function SocialApp({ initialState, refreshState, onLogout }: SocialAppProps) {
  const [state, setState] = useState(initialState);
  const [activeTab, setActiveTab] = useState<TabName>('feed');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [focusedPostId, setFocusedPostId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const refreshInFlight = useRef(false);

  useEffect(() => { setState(initialState); }, [initialState]);

  // Keep the community feed current for people who are already signed in.
  // Visibility changes refresh immediately; the interval is a lightweight
  // fallback for another device posting while this tab stays open.
  useEffect(() => {
    let disposed = false;
    const refreshCommunity = async () => {
      if (disposed || document.visibilityState === 'hidden' || refreshInFlight.current) return;
      refreshInFlight.current = true;
      try {
        await refreshState();
      } catch (pollError) {
        if (pollError instanceof ApiError && pollError.status === 401) onLogout();
        else console.error(pollError);
      } finally {
        refreshInFlight.current = false;
      }
    };
    const interval = window.setInterval(refreshCommunity, 15_000);
    document.addEventListener('visibilitychange', refreshCommunity);
    return () => {
      disposed = true;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', refreshCommunity);
    };
  }, [onLogout, refreshState]);

  const sync = async (action: () => Promise<unknown>) => {
    setBusy(true); setError('');
    try { await action(); await refreshState(); }
    catch (actionError) { setError(actionError instanceof Error ? actionError.message : 'Could not save that change.'); throw actionError; }
    finally { setBusy(false); }
  };

  const goTo = (tab: TabName) => { setActiveTab(tab); if (tab !== 'discover') setSelectedUserId(null); if (tab !== 'feed') setFocusedPostId(null); };
  const follow = async (id: string, following: boolean) => { await sync(() => api(`/follow/${id}`, { method: 'POST', body: { following } })); };
  const like = async (id: string, liked: boolean) => { await sync(() => api(`/posts/${id}/like`, { method: 'POST', body: { liked } })); };
  const comment = async (id: string, text: string) => { await sync(() => api(`/posts/${id}/comments`, { method: 'POST', body: { text } })); };
  const createPost = async (input: PostInput) => { await sync(() => api('/posts', { method: 'POST', body: input })); goTo('feed'); };
  const updateProfile = async (input: { name: string; handle: string; bio: string }) => { await sync(() => api('/profile', { method: 'PATCH', body: input })); };
  const savePrs = async (prs: PersonalPR[]) => { await sync(() => api('/prs', { method: 'PUT', body: { prs } })); };
  const createGroup = async (input: { name: string; description: string; icon: string; memberIds: string[] }) => {
    let created: GroupChat;
    await sync(async () => { created = await api<GroupChat>('/groups', { method: 'POST', body: input }); });
    return created!;
  };
  const sendMessage = async (groupId: string, text: string) => { await sync(() => api(`/groups/${groupId}/messages`, { method: 'POST', body: { text } })); };
  const logout = async () => { setBusy(true); try { await api('/auth/logout', { method: 'POST', body: {} }); } finally { onLogout(); setBusy(false); } };
  const openProfile = (userId: string) => { setSelectedUserId(userId); setActiveTab('discover'); };
  const openPost = (postId: string) => { setFocusedPostId(postId); setActiveTab('feed'); };
  const currentUser = state.user;

  return <div className="app-frame">
    <header className="app-header">
      <button className="brand" onClick={() => goTo('feed')} aria-label="Go to your feed"><span>repcheck</span><i>.</i></button>
      <div className="header-actions"><span className="live-state"><span />Live community</span><button className="icon-button" onClick={logout} disabled={busy} aria-label="Sign out"><LogOut size={18} /></button></div>
    </header>
    <main className="app-content" aria-live="polite">
      {error && <div className="error-message global-error" role="alert">{error}<button onClick={() => setError('')} aria-label="Dismiss error">×</button></div>}
      {activeTab === 'feed' && <FeedTab posts={state.posts} currentUser={currentUser} following={state.following} onLike={like} onComment={comment} onPost={() => goTo('post')} onDiscover={() => goTo('discover')} onViewUser={openProfile} focusedPostId={focusedPostId} onClearFocus={() => setFocusedPostId(null)} />}
      {activeTab === 'discover' && <DiscoverTab users={state.users} posts={state.posts} currentUser={currentUser} onFollow={follow} selectedUserId={selectedUserId} onSelectUser={setSelectedUserId} onOpenPost={openPost} />}
      {activeTab === 'post' && <PostTab currentUser={currentUser} onPost={createPost} onCancel={() => goTo('feed')} />}
      {activeTab === 'chats' && <ChatsTab currentUser={currentUser} following={state.following} groups={state.groups} messages={state.groupMessages} onCreateGroup={createGroup} onSendMessage={sendMessage} onDiscover={() => goTo('discover')} />}
      {activeTab === 'profile' && <ProfileTab currentUser={currentUser} posts={state.posts} following={state.following} prs={state.prs} workoutDates={state.workoutDates} onPost={() => goTo('post')} onUpdateProfile={updateProfile} onSavePrs={savePrs} onLogout={logout} onDiscover={() => goTo('discover')} onOpenPost={openPost} />}
    </main>
    <nav className="bottom-nav" aria-label="Main navigation">
      {tabs.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          className={id === 'post' ? 'nav-post' : activeTab === id ? 'active' : ''}
          onClick={() => goTo(id)}
          aria-current={activeTab === id ? 'page' : undefined}
          aria-label={id === 'post' ? 'Share a workout' : undefined}
          title={id === 'post' ? 'Share a workout' : undefined}
        >
          {id === 'post' ? <span><Icon size={28} aria-hidden="true" /></span> : <><Icon size={19} aria-hidden="true" /><small>{label}</small></>}
        </button>
      ))}
    </nav>
    {busy && <div className="saving-indicator"><LoaderCircle size={14} className="animate-spin" /> Saving</div>}
  </div>;
}
