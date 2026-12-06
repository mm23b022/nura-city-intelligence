import { useState } from 'react';
import { ArrowLeft, CheckCircle2, FileAudio, Gavel, Lock, PencilLine, ShieldCheck } from 'lucide-react';
import { useApp } from '../hooks/useApp';
import { Badge, Button, Card, DL, DemoTag, Empty, Field, LinkText, Meter, PageSkeleton, cx, inputCls, useDelayed } from '../components/common/ui';
import { fmtDateTime } from '../utils/format';
import { go } from '../hooks/useRoute';
import { partyLabel } from '../services/repo';
import { causeTone, reviewTone } from './Quality';
import type { Party } from '../types';

export function CallDetailPage({ id }: { id: string }) {
  const { repo, can, user, changed, toast, tick } = useApp();
  const ready = useDelayed(180);
  const c = repo.calls().find((x) => x.id === id);
  const [mode, setMode] = useState<'idle' | 'override'>('idle');
  const [cause, setCause] = useState<Party | 'unknown'>('neither');
  const [note, setNote] = useState('');
  void tick;
  if (!c)
    return (
      <Card>
        <Empty title={`No call analysis “${id}”`} action={<Button onClick={() => go('quality')}>Back</Button>} />
      </Card>
    );
  if (!ready) return <PageSkeleton />;
  const trip = c.bookingId ? repo.trip(c.bookingId) : null;
  const d = trip ? repo.driver(trip.driverId) : null;
  const allowed = can('playRecordings');
  const canReview = can('reviewCalls');
  const pending = c.review.status === 'Pending review';
  const confirm = () => {
    repo.reviewCall(c.id, 'Confirmed', c.causedBy, note.trim() || 'Agree with the AI recommendation after listening.', user.name);
    changed();
    toast(`${c.id} confirmed. No penalty is applied automatically — apply any penalty through the normal process.`);
  };
  const override = () => {
    if (!note.trim()) return toast('Write a short reason for the override.', 'err');
    repo.reviewCall(c.id, 'Overridden', cause, note.trim(), user.name);
    changed();
    setMode('idle');
    toast(`${c.id} overridden: caused by ${partyLabel(cause).toLowerCase()}.`);
  };

  return (
    <div className="animate-fadein">
      <button onClick={() => go('quality')} className="mb-4 inline-flex items-center gap-1.5 text-xs text-ink-2 hover:text-em">
        <ArrowLeft className="h-3.5 w-3.5" /> Customer & Service Quality
      </button>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-ink">{c.id}</h1>
        <Badge tone={reviewTone(c.review.status)}>{c.review.status}</Badge>
        <DemoTag />
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card title="Three separate questions" sub="Pressing cancel is not the same as causing the cancellation">
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                ['1. Who suggested cancelling?', c.suggestedBy, 'From the conversation'],
                ['2. Who pressed cancel?', c.cancelledBy, c.bookingId ? 'From the booking record' : 'Booking not linked'],
                ['3. Who caused it?', c.review.finalCause ?? c.causedBy, c.review.status === 'Pending review' ? 'AI recommendation' : 'After human review'],
              ].map(([q, p, s]) => (
                <div key={q} className="rounded-xl border border-line bg-bg-2/60 p-3.5">
                  <p className="text-[11px] text-ink-2">{q}</p>
                  <p className="mt-1">
                    <Badge tone={causeTone(p)} className="text-[13px]">
                      {partyLabel(p as Party)}
                    </Badge>
                  </p>
                  <p className="mt-1.5 text-[11px] text-ink-2">{s}</p>
                </div>
              ))}
            </div>
            <div className="mt-4">
              <div className="mb-1 flex justify-between text-xs">
                <span className="text-ink-2">AI confidence</span>
                <span className="tabular-nums text-ink">{Math.round(c.confidence * 100)}%</span>
              </div>
              <Meter value={c.confidence * 100} color={c.confidence < 0.7 ? '#F5B942' : '#00D084'} />
              {c.confidence < 0.7 && <p className="mt-1.5 text-[11px] text-warn">Below 70%: the AI marks the cause as Unknown and a person must decide.</p>}
            </div>
          </Card>
          <Card title="Transcript" sub={`Speaker identification confidence ${Math.round(c.speakerConfidence * 100)}%`}>
            {allowed ? (
              <ol className="space-y-2.5">
                {c.transcript.map((l, i) => {
                  const ev = c.evidence.some((e) => e.t === l.t);
                  return (
                    <li key={i} className={cx('flex gap-3 rounded-lg px-2 py-1.5', ev && 'bg-em/[0.06] ring-1 ring-em/20')}>
                      <span className="w-14 shrink-0 font-mono text-[11px] text-ink-2">{l.t}</span>
                      <span className={cx('w-16 shrink-0 text-[11px] font-semibold', l.speaker === 'Driver' ? 'text-info' : 'text-warn')}>{l.speaker}</span>
                      <span className="text-[13px] text-ink">{l.text}</span>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="flex items-center gap-2 text-[13px] text-ink-2">
                <Lock className="h-4 w-4" /> Your role ({user.role}) cannot view call transcripts or recordings.
              </p>
            )}
          </Card>
          <Card title="Evidence" sub="Quotes the AI relied on (highlighted in the transcript)">
            {allowed ? (
              <ul className="space-y-3">
                {c.evidence.map((e, i) => (
                  <li key={i} className="rounded-lg border border-line p-3">
                    <p className="text-[13px] text-ink">“{e.quote}”</p>
                    <p className="mt-1 text-[11px] text-ink-2">
                      {e.t} · {e.why}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13px] text-ink-2">Hidden for your role.</p>
            )}
          </Card>
        </div>
        <div className="space-y-4">
          <Card title="Call details">
            <DL
              cols={1}
              items={[
                ['Booking', c.bookingId ? <LinkText to={`trip-${c.bookingId}`}>{c.bookingId}</LinkText> : 'Not linked to a booking'],
                ['Recording reference', allowed ? <span className="inline-flex items-center gap-1.5"><FileAudio className="h-3.5 w-3.5 text-em" />{c.recordingRef}</span> : 'Restricted'],
                ['Duration', `${c.durationSec} s`],
                ['Driver', d ? <LinkText to={`driver-${d.id}`}>{d.name}</LinkText> : '—'],
                ['Auto', trip?.vehicleId ? <LinkText to={`vehicle-${trip.vehicleId}`}>{trip.vehicleId}</LinkText> : '—'],
                ['Root cause', c.rootCause],
                ['Analysed', fmtDateTime(c.analysedAt)],
              ]}
            />
            <p className="mt-3 text-[11px] text-ink-2">Audio is not included in this demo; only the reference is shown.</p>
          </Card>
          <Card title="Penalty eligibility" sub="Separate from who caused it">
            <Badge tone={c.penaltyEligible === 'Eligible' ? 'amber' : c.penaltyEligible === 'Pending verification' ? 'blue' : 'grey'}>{c.penaltyEligible}</Badge>
            <p className="mt-2 text-xs leading-relaxed text-ink-2">
              {c.penaltyEligible === 'Not applicable'
                ? 'Nobody is responsible (or it is unclear), so no penalty applies.'
                : c.penaltyEligible === 'Pending verification'
                  ? 'The call points to a cause, but the booking record could not be matched. Verify before any penalty.'
                  : 'A penalty may be considered after human review, under the cancellation policy.'}{' '}
              The system never applies a penalty by itself.
            </p>
          </Card>
          <Card title="Human review">
            {!pending && (
              <div className="mb-3 rounded-lg border border-line bg-bg-2/60 p-3 text-xs">
                <p className="flex items-center gap-1.5 font-medium text-ink">
                  <ShieldCheck className="h-3.5 w-3.5 text-em" /> {c.review.status} by {c.review.reviewer}
                </p>
                <p className="mt-1 text-ink-2">
                  {c.review.at ? fmtDateTime(c.review.at) : ''} · final cause: {partyLabel(c.review.finalCause)}
                </p>
                {c.review.note && <p className="mt-1 text-ink">“{c.review.note}”</p>}
              </div>
            )}
            {!canReview ? (
              <p className="flex items-center gap-2 text-xs text-ink-2">
                <Lock className="h-3.5 w-3.5" /> Your role cannot review calls.
              </p>
            ) : mode === 'override' ? (
              <div className="space-y-3">
                <Field label="Final cause">
                  <select className={inputCls} value={cause} onChange={(e) => setCause(e.target.value as Party)}>
                    {(['driver', 'customer', 'neither', 'unknown'] as const).map((p) => (
                      <option key={p} value={p} className="bg-[#111914]">
                        {partyLabel(p)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Reason (required)">
                  <textarea className={`${inputCls} h-20 py-2`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What did you hear that the AI missed?" />
                </Field>
                <div className="flex gap-2">
                  <Button variant="ghost" onClick={() => setMode('idle')}>
                    Cancel
                  </Button>
                  <Button variant="primary" icon={Gavel} onClick={override}>
                    Save override
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <Field label="Note (optional)">
                  <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note for the record" />
                </Field>
                <div className="flex flex-wrap gap-2">
                  <Button variant="primary" icon={CheckCircle2} onClick={confirm} disabled={c.causedBy === 'unknown'} title={c.causedBy === 'unknown' ? 'The AI could not decide; use Override to set the cause' : undefined}>
                    {pending ? 'Confirm AI recommendation' : 'Re-confirm'}
                  </Button>
                  <Button icon={PencilLine} onClick={() => setMode('override')}>
                    Override
                  </Button>
                </div>
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
