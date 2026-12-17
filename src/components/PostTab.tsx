import { useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { ArrowLeft, ImagePlus, LoaderCircle, X } from 'lucide-react';
import type { SocialUser, PostInput } from '../socialTypes';
import { getLocalDateKey } from '../lib/date';
import Avatar from './Avatar';

export default function PostTab({ currentUser, onPost, onCancel }: { currentUser: SocialUser; onPost: (input: PostInput) => Promise<void>; onCancel: () => void }) {
  const [exercise, setExercise] = useState('');
  const [notes, setNotes] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [optimizing, setOptimizing] = useState(false);
  const [error, setError] = useState('');
  const submitting = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const readDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
    const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error('That image could not be read.')); reader.readAsDataURL(blob);
  });
  const optimize = async (file: File) => {
    const url = URL.createObjectURL(file);
    try {
      const image = await new Promise<HTMLImageElement>((resolve, reject) => { const item = new Image(); item.onload = () => resolve(item); item.onerror = () => reject(new Error('That image could not be opened.')); item.src = url; });
      const scale = Math.min(1, 1440 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(image.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d'); if (!context) throw new Error('Image processing is unavailable in this browser.');
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.8));
      if (!blob) throw new Error('Could not prepare that image.');
      const result = await readDataUrl(blob);
      if (result.length > 2_800_000) throw new Error('Choose a smaller photo. This image is still too large to share.');
      return result;
    } finally { URL.revokeObjectURL(url); }
  };
  const choosePhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    if (submitting.current) return;
    const file = event.target.files?.[0]; if (!file) return;
    if (!file.type.match(/^image\/(jpeg|png|webp)$/)) { setError('Choose a JPEG, PNG, or WebP image.'); return; }
    if (file.size > 12 * 1024 * 1024) { setError('Choose an image under 12 MB.'); return; }
    setOptimizing(true); setError('');
    try { setPhoto(await optimize(file)); } catch (err) { setError(err instanceof Error ? err.message : 'Could not prepare that image.'); } finally { setOptimizing(false); }
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting.current || optimizing) return;
    if (!photo) { setError('Add a workout photo before sharing.'); return; }
    if (!exercise.trim()) { setError('Add the workout or muscle group you trained.'); return; }
    submitting.current = true;
    setBusy(true); setError('');
    try { await onPost({ exercise: exercise.trim(), notes: notes.trim(), photo, date: getLocalDateKey() }); setExercise(''); setNotes(''); setPhoto(null); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not share your workout.'); }
    finally { submitting.current = false; setBusy(false); }
  };
  return <div className="view-stack composer-view"><button className="text-link inline-flex items-center gap-2" disabled={busy} onClick={onCancel}><ArrowLeft size={18} />Back to feed</button><div className="view-heading"><div><p className="eyebrow">SHARE THE WORK</p><h1>New workout<span className="accent">.</span></h1></div></div><form className="panel form-panel" onSubmit={submit} aria-busy={busy}><fieldset disabled={busy} className="contents"><div className="composer-author"><Avatar user={currentUser} /><div><strong>{currentUser.name}</strong><span className="muted">{currentUser.handle}</span></div></div><label className="field-label" htmlFor="post-exercise">What did you train?</label><input id="post-exercise" className="field" maxLength={100} value={exercise} onChange={event => setExercise(event.target.value)} placeholder="Push day, deadlifts, 5K…" required /><div className="chip-row">{['Push day', 'Pull day', 'Legs', 'Full body', 'Cardio'].map(chip => <button type="button" key={chip} onClick={() => setExercise(chip)}>{chip}</button>)}</div><label className="field-label mt-5" htmlFor="post-notes">Caption <span className="muted">(optional)</span></label><textarea id="post-notes" className="field min-h-28 resize-none" maxLength={500} value={notes} onChange={event => setNotes(event.target.value)} placeholder="How did the session feel?" /><div className="field-label mt-5">Workout photo</div><input ref={inputRef} className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" onChange={choosePhoto} /><div className={'photo-picker ' + (photo ? 'has-photo' : '')}>{optimizing ? <div className="photo-placeholder"><LoaderCircle className="animate-spin" size={28} /><strong>Preparing your photo…</strong></div> : photo ? <div className="photo-preview"><img src={photo} alt="Workout preview" /><button type="button" onClick={() => { setPhoto(null); if (inputRef.current) inputRef.current.value = ''; }} aria-label="Remove photo"><X size={18} /></button></div> : <button type="button" className="photo-placeholder" onClick={() => inputRef.current?.click()}><ImagePlus size={30} /><strong>Add a workout photo</strong><span>JPEG, PNG, or WebP · resized before upload</span></button>}</div>{error && <p className="error-message mt-4" role="alert">{error}</p>}<div className="share-note"><span>Public on RepCheck</span><span className="muted">Anyone in the community can see this post.</span></div><button className="button-primary mt-5 w-full" type="submit" disabled={busy || optimizing || !photo}>{busy ? <LoaderCircle className="animate-spin" size={17} /> : <ImagePlus size={17} />}{busy ? 'Sharing…' : 'Share workout'}</button></fieldset></form></div>;
}
