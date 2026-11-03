import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowLeft, MessageCircle, Plus, Send, Users } from 'lucide-react';
import type { GroupChat, GroupMessage } from '../types';
import type { SocialUser } from '../socialTypes';
import Avatar from './Avatar';
import { timeAgo } from './FeedTab';

interface Props {
  currentUser: SocialUser;
  following: SocialUser[];
  groups: GroupChat[];
  messages: GroupMessage[];
  onCreateGroup: (input: { name: string; description: string; icon: string; memberIds: string[] }) => Promise<GroupChat>;
  onSendMessage: (groupId: string, text: string) => Promise<void>;
  onDiscover: () => void;
}

export default function ChatsTab({ currentUser, following, groups, messages, onCreateGroup, onSendMessage, onDiscover }: Props) {
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState('💪');
  const [selected, setSelected] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const active = groups.find(group => group.id === activeGroupId) ?? null;
  const activeMessages = useMemo(() => messages.filter(message => message.groupId === activeGroupId), [messages, activeGroupId]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [activeMessages.length, activeGroupId]);

  const submitGroup = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || selected.length === 0) { setError('Choose a name and at least one person you follow.'); return; }
    setError('');
    try {
      const created = await onCreateGroup({ name: name.trim(), description: description.trim(), icon, memberIds: selected });
      setName(''); setDescription(''); setIcon('💪'); setSelected([]); setCreating(false); setActiveGroupId(created.id);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not create this group.'); }
  };

  const submitMessage = async (event: FormEvent) => {
    event.preventDefault();
    if (!active || !text.trim()) return;
    const outgoing = text.trim(); setText('');
    try { await onSendMessage(active.id, outgoing); } catch (err) { setText(outgoing); setError(err instanceof Error ? err.message : 'Could not send that message.'); }
  };

  if (creating) return <div className="view-stack"><button className="text-link inline-flex items-center gap-2" onClick={() => setCreating(false)}><ArrowLeft size={18} />Back to chats</button><div className="view-heading"><div><p className="eyebrow">PRIVATE CONVERSATION</p><h1>Start a group<span className="accent">.</span></h1></div></div><form className="panel form-panel" onSubmit={submitGroup}><div className="emoji-picker"><p className="field-label">Group icon</p>{['💪', '🔥', '🏋️', '🏃', '⚡', '🥗'].map(value => <button type="button" key={value} className={icon === value ? 'chosen' : ''} onClick={() => setIcon(value)} aria-label={'Use ' + value + ' as group icon'}>{value}</button>)}</div><label className="field-label" htmlFor="group-name">Group name</label><input id="group-name" className="field" value={name} maxLength={60} onChange={event => setName(event.target.value)} placeholder="The 6am crew" required /><label className="field-label mt-4" htmlFor="group-description">What are you training for?</label><textarea id="group-description" className="field min-h-24 resize-none" value={description} maxLength={240} onChange={event => setDescription(event.target.value)} placeholder="Share the plan…" /><p className="field-label mt-5">Invite people you follow</p>{following.length === 0 ? <div className="invite-empty"><Users size={20} /><p>You’re not following anyone yet. Find your people first.</p><button type="button" className="button-secondary" onClick={onDiscover}>Discover people</button></div> : <div className="invite-list">{following.map(user => <label className="invite-row" key={user.id}><Avatar user={user} size="sm" /><span><strong>{user.name}</strong><small className="muted">{user.handle}</small></span><input type="checkbox" checked={selected.includes(user.id)} onChange={() => setSelected(list => list.includes(user.id) ? list.filter(id => id !== user.id) : [...list, user.id])} /></label>)}</div>}{error && <p className="error-message mt-4" role="alert">{error}</p>}<button className="button-primary mt-5 w-full" type="submit" disabled={selected.length === 0}><Plus size={17} />Create group</button></form></div>;

  if (active) return <div className="chat-view"><div className="chat-header"><button className="icon-button" onClick={() => setActiveGroupId(null)} aria-label="Back to chats"><ArrowLeft size={19} /></button><span className="chat-icon">{active.icon}</span><div className="min-w-0"><h1>{active.name}</h1><p className="muted">{active.memberIds.length} members · {active.description}</p></div></div><div className="chat-messages">{activeMessages.length === 0 ? <div className="chat-empty"><MessageCircle size={28} /><p>Say hello to the group.</p></div> : activeMessages.map(message => <div key={message.id} className={'message ' + (message.buddyId === currentUser.id ? 'mine' : '')}><Avatar user={{ name: message.buddyName, avatarColor: message.buddyAvatarColor }} size="sm" /><div><p className="message-author">{message.buddyId === currentUser.id ? 'You' : message.buddyName}</p><div className="message-bubble">{message.text}</div><time className="muted">{timeAgo(message.timestamp)}</time></div></div>)}<div ref={endRef} /></div><form className="chat-composer" onSubmit={submitMessage}><input className="field" aria-label="Message group" maxLength={2000} value={text} onChange={event => setText(event.target.value)} placeholder="Write to your group…" /><button className="icon-button accent" type="submit" disabled={!text.trim()} aria-label="Send message"><Send size={18} /></button></form>{error && <p className="error-message m-3" role="alert">{error}</p>}</div>;

  return <div className="view-stack"><div className="view-heading"><div><p className="eyebrow">YOUR PEOPLE</p><h1>Chats<span className="accent">.</span></h1></div><button className="button-primary" onClick={() => setCreating(true)}><Plus size={17} />New group</button></div>{groups.length === 0 ? <div className="panel feed-empty"><span className="empty-icon"><MessageCircle size={30} /></span><h2>Your conversations live here</h2><p className="muted">Create a group with people you follow. Messages are shared with the actual members of that group.</p><button className="button-primary" onClick={() => setCreating(true)}><Plus size={17} />Start a group</button></div> : <div className="panel chat-list">{groups.map(group => { const latest = messages.filter(message => message.groupId === group.id).at(-1); return <button className="chat-list-row" key={group.id} onClick={() => setActiveGroupId(group.id)}><span className="chat-icon">{group.icon}</span><span className="min-w-0 text-left"><strong className="block truncate">{group.name}</strong><small className="muted block truncate">{latest ? latest.buddyName + ': ' + latest.text : group.description}</small></span><span className="muted text-xs whitespace-nowrap">{latest ? timeAgo(latest.timestamp) : group.memberIds.length + ' members'}</span></button>; })}</div>}</div>;
}
