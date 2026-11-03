import { useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowUpRight, Edit3, Flame, Plus, Save, Trash2, Trophy, Users } from 'lucide-react';
import type { PersonalPR, WorkoutPost } from '../types';
import type { SocialUser } from '../socialTypes';
import Avatar from './Avatar';
import StreaksTab from './StreaksTab';

interface Props {
  currentUser: SocialUser;
  posts: WorkoutPost[];
  following: SocialUser[];
  prs: PersonalPR[];
  workoutDates: string[];
  onPost: () => void;
  onUpdateProfile: (input: { name: string; handle: string; bio: string }) => Promise<void>;
  onSavePrs: (prs: PersonalPR[]) => Promise<void>;
  onLogout: () => Promise<void>;
  onDiscover: () => void;
  onOpenPost: (id: string) => void;
}

export default function ProfileTab({ currentUser, posts, following, prs, workoutDates, onPost, onUpdateProfile, onSavePrs, onDiscover, onOpenPost }: Props) {
  const [section, setSection] = useState<'overview' | 'streaks'>('overview');
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(currentUser.name);
  const [handle, setHandle] = useState(currentUser.handle.replace(/^@/, ''));
  const [bio, setBio] = useState(currentUser.bio);
  const [prOpen, setPrOpen] = useState(false);
  const [exercise, setExercise] = useState('Bench press');
  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('5');
  const [error, setError] = useState('');
  const myPosts = posts.filter(post => post.buddyId === currentUser.id);

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || !/^[a-zA-Z0-9_][a-zA-Z0-9_.]{2,23}$/.test(handle.trim())) { setError('Use a name and a handle with 3–24 letters, numbers, underscores, or dots.'); return; }
    setError('');
    try { await onUpdateProfile({ name: name.trim(), handle: handle.trim().toLowerCase(), bio: bio.trim() }); setEditing(false); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not update your profile.'); }
  };

  const addPr = async (event: FormEvent) => {
    event.preventDefault();
    const parsedWeight = Number(weight); const parsedReps = Number(reps);
    if (!exercise.trim() || !Number.isFinite(parsedWeight) || parsedWeight <= 0 || !Number.isInteger(parsedReps) || parsedReps < 1) { setError('Add a valid exercise, weight, and rep count.'); return; }
    setError('');
    try { await onSavePrs([{ id: crypto.randomUUID(), exercise: exercise.trim(), weight: parsedWeight, reps: parsedReps, date: new Date().toISOString().slice(0, 10) }, ...prs]); setPrOpen(false); setWeight(''); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not save that personal record.'); }
  };

  const deletePr = async (id: string) => { try { await onSavePrs(prs.filter(pr => pr.id !== id)); } catch (err) { setError(err instanceof Error ? err.message : 'Could not delete that record.'); } };

  return <div className="view-stack profile-view">
    <section className="panel profile-card"><div className="profile-cover" /><div className="profile-body"><Avatar user={currentUser} size="lg" /><div className="profile-intro"><div><h1>{currentUser.name}</h1><p className="muted">{currentUser.handle}</p></div><button className="button-secondary" onClick={() => { setEditing(true); setError(''); }}><Edit3 size={15} />Edit profile</button></div>{currentUser.bio && <p className="profile-bio">{currentUser.bio}</p>}<div className="social-counts"><span><strong>{currentUser.postCount}</strong> posts</span><span><strong>{currentUser.followerCount}</strong> followers</span><span><strong>{currentUser.followingCount}</strong> following</span></div></div></section>
    {editing && <form className="panel form-panel" onSubmit={saveProfile}><div className="form-heading"><div><p className="eyebrow">YOUR PROFILE</p><h2>Edit your details</h2></div><button type="button" className="icon-button" aria-label="Close edit profile" onClick={() => setEditing(false)}>×</button></div><label className="field-label" htmlFor="profile-name">Name</label><input id="profile-name" className="field" value={name} maxLength={60} onChange={event => setName(event.target.value)} /><label className="field-label mt-4" htmlFor="profile-handle">Username</label><input id="profile-handle" className="field" value={handle} maxLength={30} onChange={event => setHandle(event.target.value.replace(/^@/, ''))} /><label className="field-label mt-4" htmlFor="profile-bio">Bio</label><textarea id="profile-bio" className="field min-h-24 resize-none" value={bio} maxLength={240} onChange={event => setBio(event.target.value)} placeholder="What are you working toward?" /><button type="submit" className="button-primary mt-5"><Save size={16} />Save changes</button></form>}
    {error && <p className="error-message" role="alert">{error}</p>}
    <div className="profile-sections" role="group" aria-label="Profile sections">
      <button type="button" aria-pressed={section === 'overview'} onClick={() => setSection('overview')}>Overview</button>
      <button type="button" aria-pressed={section === 'streaks'} onClick={() => setSection('streaks')}><Flame size={16} aria-hidden="true" />Streaks</button>
    </div>
    {section === 'streaks' ? <StreaksTab currentUser={currentUser} following={following} workoutDates={workoutDates} onPost={onPost} /> : <>
    <div className="section-heading"><h2>Following</h2><button className="text-link" onClick={onDiscover}>Find more people <ArrowUpRight size={14} /></button></div>{following.length === 0 ? <div className="panel inline-empty"><Users size={18} /><span>You’re not following anyone yet.</span><button className="button-secondary" onClick={onDiscover}>Discover people</button></div> : <div className="panel following-strip">{following.map(user => <button key={user.id} className="following-person" onClick={onDiscover}><Avatar user={user} size="sm" /><span>{user.name}</span></button>)}</div>}
    <div className="section-heading"><h2>Your workouts</h2><span className="muted text-sm">{myPosts.length} shared</span></div>{myPosts.length === 0 ? <div className="panel inline-empty"><Trophy size={18} /><span>Your first workout will show up here.</span></div> : <div className="workout-grid">{myPosts.map(post => <button key={post.id} onClick={() => onOpenPost(post.id)} aria-label={'View ' + post.exercise}><img src={post.dualImageFront} alt={post.exercise} loading="lazy" /><span>{post.exercise}</span></button>)}</div>}
    <div className="section-heading"><h2>Personal records</h2><button className="button-secondary" onClick={() => setPrOpen(value => !value)}><Plus size={16} />Add PR</button></div>{prOpen && <form className="panel form-panel pr-form" onSubmit={addPr}><label className="field-label" htmlFor="pr-exercise">Exercise</label><input id="pr-exercise" className="field" value={exercise} maxLength={100} onChange={event => setExercise(event.target.value)} /><div className="pr-inputs"><div><label className="field-label" htmlFor="pr-weight">Weight</label><input id="pr-weight" className="field" type="number" min="0.1" step="0.1" value={weight} onChange={event => setWeight(event.target.value)} /></div><div><label className="field-label" htmlFor="pr-reps">Reps</label><input id="pr-reps" className="field" type="number" min="1" step="1" value={reps} onChange={event => setReps(event.target.value)} /></div></div><button className="button-primary mt-4" type="submit">Save record</button></form>}{prs.length === 0 ? <div className="panel inline-empty"><span className="muted">Track a lift you’re proud of.</span></div> : <div className="panel pr-list">{prs.map(pr => <div className="pr-row" key={pr.id}><span className="pr-icon"><Trophy size={16} /></span><div><strong>{pr.exercise}</strong><small className="muted">{pr.reps} reps · {pr.date}</small></div><strong className="pr-weight">{pr.weight} lb</strong><button className="icon-button small-danger" aria-label={'Delete ' + pr.exercise} onClick={() => deletePr(pr.id)}><Trash2 size={15} /></button></div>)}</div>}
    </>}
  </div>;
}
