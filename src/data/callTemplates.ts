// Synthetic customer–driver call analyses, following the NURA Call Analyzer rules:
// who SUGGESTED cancelling, who PRESSED cancel and who CAUSED it are three separate fields.
// The AI only recommends; a human confirms. Nothing here applies a penalty.
import type { CallAnalysis, Driver, Party, Trip } from '../types';
import type { Rng } from '../utils/rng';

type Line = ['D' | 'C', string];
interface Tpl {
  cause: string;
  suggestedBy: Party | 'unknown';
  causedBy: Party | 'unknown';
  conf: [number, number];
  lines: Line[];
  evidence: { i: number; why: string }[];
}

const T: Record<string, Tpl[]> = {
  'Driver asked extra fare': [
    {
      cause: 'Driver asked for more than the app fare',
      suggestedBy: 'driver',
      causedBy: 'driver',
      conf: [0.86, 0.95],
      lines: [
        ['D', 'Hello madam, auto driver speaking. Where are you going?'],
        ['C', 'To {drop}. The app is showing {fare} rupees.'],
        ['D', 'That side is full traffic madam. Give {extra} extra, then I will come.'],
        ['C', 'Why extra? The fare is already fixed in the app.'],
        ['D', 'Then you cancel madam. I am not coming for {fare}.'],
        ['C', 'Okay, I am cancelling.'],
      ],
      evidence: [
        { i: 2, why: 'Driver asks for money above the app fare.' },
        { i: 4, why: 'Driver tells the customer to cancel when she refuses.' },
      ],
    },
  ],
  'Driver refused destination': [
    {
      cause: 'Driver refused to go to the booked destination',
      suggestedBy: 'driver',
      causedBy: 'driver',
      conf: [0.84, 0.93],
      lines: [
        ['D', 'Sir, where is the drop?'],
        ['C', '{drop}.'],
        ['D', 'No sir, I don’t go that side. Return I won’t get any ride.'],
        ['C', 'But you accepted the booking.'],
        ['D', 'Sorry sir, please cancel and book another auto.'],
      ],
      evidence: [
        { i: 2, why: 'Driver refuses the booked destination after accepting.' },
        { i: 4, why: 'Driver asks the customer to cancel.' },
      ],
    },
  ],
  'Customer changed plans': [
    {
      cause: 'Customer no longer needed the ride',
      suggestedBy: 'customer',
      causedBy: 'customer',
      conf: [0.88, 0.96],
      lines: [
        ['D', 'Hello, I am coming to {pickup}, five minutes.'],
        ['C', 'Anna, sorry, plan changed. I don’t need the auto now.'],
        ['D', 'Okay sir, you cancel from your side.'],
        ['C', 'Okay, I will cancel.'],
      ],
      evidence: [{ i: 1, why: 'Customer says the plan changed and the ride is not needed.' }],
    },
  ],
  'Booked by mistake': [
    {
      cause: 'Customer booked by mistake',
      suggestedBy: 'customer',
      causedBy: 'customer',
      conf: [0.86, 0.95],
      lines: [
        ['D', 'Madam, I accepted your ride to {drop}.'],
        ['C', 'Oh sorry, I booked by mistake. I wanted it for tomorrow.'],
        ['D', 'No problem madam, you cancel it.'],
      ],
      evidence: [{ i: 1, why: 'Customer says the booking was a mistake.' }],
    },
  ],
  'Wrong pickup location': [
    {
      cause: 'Customer set the wrong pickup location',
      suggestedBy: 'customer',
      causedBy: 'customer',
      conf: [0.74, 0.88],
      lines: [
        ['D', 'Sir, I am at {pickup}, where are you?'],
        ['C', 'I am not there, I am near the bus stand, two kilometres away. The pin was wrong.'],
        ['D', 'Sir, the pin is showing here only. Coming there will take fifteen minutes.'],
        ['C', 'Forget it, I will cancel and book again.'],
      ],
      evidence: [
        { i: 1, why: 'Customer admits the pickup pin was wrong.' },
        { i: 3, why: 'Customer decides to cancel.' },
      ],
    },
  ],
  'Long pickup ETA': [
    {
      cause: 'Pickup was taking too long because of traffic',
      suggestedBy: 'customer',
      causedBy: 'neither',
      conf: [0.72, 0.85],
      lines: [
        ['C', 'Anna, the app shows you are still far. How long?'],
        ['D', 'Sorry madam, there is a big jam at the signal. At least fifteen minutes.'],
        ['C', 'I can’t wait that long, I am getting late. I will cancel.'],
        ['D', 'Okay madam, sorry.'],
      ],
      evidence: [
        { i: 1, why: 'Driver reports heavy traffic; no refusal or misconduct.' },
        { i: 2, why: 'Customer cancels because of the delay.' },
      ],
    },
  ],
  'Customer not reachable': [
    {
      cause: 'Customer did not come to the pickup point',
      suggestedBy: 'driver',
      causedBy: 'customer',
      conf: [0.66, 0.8],
      lines: [
        ['D', 'Hello sir, I am waiting at {pickup} for ten minutes.'],
        ['C', 'Yes, yes, coming... give me some more time.'],
        ['D', 'Sir, already ten minutes. I will wait five more minutes, then I have to cancel.'],
        ['C', '...'],
      ],
      evidence: [
        { i: 0, why: 'Driver says he waited ten minutes at the pickup (driver-reported, not verified).' },
        { i: 2, why: 'Driver gives a final time limit before cancelling.' },
      ],
    },
  ],
  'Vehicle issue': [
    {
      cause: 'Vehicle problem on the way to pickup',
      suggestedBy: 'driver',
      causedBy: 'neither',
      conf: [0.8, 0.9],
      lines: [
        ['D', 'Madam, very sorry, my auto is showing a battery warning. It stopped.'],
        ['C', 'Oh, what to do now?'],
        ['D', 'I will cancel, please book another one. Sorry madam.'],
      ],
      evidence: [{ i: 0, why: 'Driver reports a breakdown — not caused by either person.' }],
    },
  ],
  'Road blocked': [
    {
      cause: 'Road closed on the way',
      suggestedBy: 'driver',
      causedBy: 'neither',
      conf: [0.8, 0.9],
      lines: [
        ['D', 'Sir, police have closed the road near the junction for a function.'],
        ['C', 'Is there another way?'],
        ['D', 'All side jam sir. It will take forty minutes.'],
        ['C', 'Then leave it, cancel it.'],
      ],
      evidence: [{ i: 0, why: 'External road closure stops the pickup.' }],
    },
  ],
};

const UNCLEAR: Tpl = {
  cause: 'Unclear — call cut off',
  suggestedBy: 'unknown',
  causedBy: 'unknown',
  conf: [0.38, 0.52],
  lines: [
    ['D', 'Hello? Hello madam, I am... [inaudible]'],
    ['C', 'Can’t hear... where... [line breaks]'],
    ['D', '...cancel... [call drops]'],
  ],
  evidence: [{ i: 2, why: 'Only a fragment; not enough to know who caused it.' }],
};

const REVIEWERS = ['Priya S. (Customer Support)', 'Arjun M. (Operations Manager)', 'Divya R. (Customer Support)'];

export function buildCallAnalysis(rng: Rng, id: string, tr: Trip, drv: Driver, now: number, n: number): CallAnalysis {
  const unclear = n % 13 === 5;
  const tpl = unclear ? UNCLEAR : rng.pick(T[tr.cancelReason ?? 'Customer changed plans'] ?? T['Customer changed plans']);
  const fill = (s: string) =>
    s
      .replace(/\{drop\}/g, tr.drop.label)
      .replace(/\{pickup\}/g, tr.pickup.label)
      .replace(/\{fare\}/g, String(tr.estimatedFare))
      .replace(/\{extra\}/g, String(rng.pick([30, 40, 50, 60])));
  const startT = tr.assignedAt ?? tr.requestedAt;
  let sec = 0;
  const transcript = tpl.lines.map(([who, text]) => {
    const t = `00:${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
    sec += rng.int(4, 11);
    return { t, speaker: (who === 'D' ? 'Driver' : 'Customer') as 'Driver' | 'Customer', text: fill(text) };
  });
  const conf = Math.round(rng.range(tpl.conf[0], tpl.conf[1]) * 100) / 100;
  const causedBy = conf < 0.7 && tpl.causedBy !== 'neither' ? ('unknown' as const) : tpl.causedBy;
  const linked = n % 11 !== 3; // a few recordings could not be matched to a booking
  const analysedAt = (tr.endedAt ?? startT) + rng.range(3, 40) * 60_000;
  const age = now - analysedAt;
  let review: CallAnalysis['review'] = { status: 'Pending review' };
  if (age > 36 * 3600_000 && rng.chance(0.85)) {
    const override = rng.chance(0.12) && causedBy !== 'unknown';
    review = {
      status: override ? 'Overridden' : 'Confirmed',
      reviewer: rng.pick(REVIEWERS),
      at: analysedAt + rng.range(2, 30) * 3600_000,
      finalCause: override ? 'neither' : causedBy,
      note: override ? 'Heard the full recording: traffic diversion, not the driver’s fault.' : 'Agree with the AI recommendation after listening.',
    };
  }
  const blame = causedBy === 'customer' || causedBy === 'driver';
  return {
    id,
    bookingId: linked ? tr.id : null,
    recordingRef: `REC-${tr.id.slice(3)}-${drv.id.slice(4)}`,
    durationSec: sec + rng.int(5, 20),
    analysedAt,
    transcript,
    speakerConfidence: Math.round(rng.range(unclear ? 0.55 : 0.86, unclear ? 0.7 : 0.98) * 100) / 100,
    rootCause: tpl.cause,
    suggestedBy: tpl.suggestedBy,
    cancelledBy: linked ? (tr.cancelledBy ?? 'unknown') : 'unknown',
    causedBy,
    evidence: tpl.evidence.map((e) => ({ t: transcript[e.i].t, quote: transcript[e.i].text, why: e.why })),
    confidence: conf,
    penaltyEligible: !blame ? 'Not applicable' : linked ? 'Eligible' : 'Pending verification',
    review,
  };
}
