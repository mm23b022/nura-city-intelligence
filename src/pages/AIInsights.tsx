import { useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Brain, CalendarRange, CircleAlert, Database, FileText, Printer, Send, Sparkles, Square, User } from 'lucide-react';
import { useApp } from '../hooks/useApp';
import { PageHeader } from '../components/layout/PageHeader';
import { Badge, Button, Card, Modal, cx, inputCls } from '../components/common/ui';
import { ExportButton } from '../components/common/ExportButton';
import { buildTools, routeQuestion, type ToolResult } from '../services/aiTools';
import { REPORT_TYPES, buildReport, reportCsv, reportHtml, type Report } from '../services/reports';
import { go } from '../hooks/useRoute';
import { fmtDateTime } from '../utils/format';

const EXAMPLES = [
  'Which autos generated the highest revenue this week?',
  'Which vehicles have critical battery levels?',
  'Which drivers have the most idle time?',
  'Which zones have the highest cancellation rates?',
  'What are the most common customer complaints?',
  'Which vehicles need servicing?',
  'Which areas have too few available autos?',
  'How did fleet utilisation change this month?',
];

interface Msg {
  role: 'user' | 'assistant';
  text: string;
  results?: ToolResult[];
  mode?: 'claude' | 'builtin';
  error?: string;
  pending?: boolean;
}

const RULES = `You are the operations assistant inside NURA City Intelligence, a fleet dashboard for electric autos in Chennai.
This is a DEMO: all data is synthetic, for a fictional fleet.
Rules:
- Answer ONLY from the results of the tools provided. Call the tools you need first. Never invent or estimate numbers.
- If no tool covers the question, say so briefly and list what you can answer (revenue by auto, low battery, idle drivers, cancellations by zone, complaints, servicing, under-supplied zones, utilisation change, fleet status, revenue summary).
- Write in simple, plain English: 2–5 short sentences or a short list. Mention the date range. Mention one limitation if it matters.
- Do not output JSON or tables; the page shows the records under your answer.
- Never recommend penalties; for driver questions remind that zone and shift affect results.`;

export function AIPage() {
  const { repo, tick } = useApp();
  const tools = useMemo(() => buildTools(repo), [repo, tick]);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [sampler, setSampler] = useState<any | null | undefined>(undefined); // undefined = checking
  const [canTools, setCanTools] = useState(false);
  const ctl = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const [report, setReport] = useState<Report | null>(null);

  useEffect(() => {
    let alive = true;
    const c = (window as any).claude;
    if (!c?.use) {
      setSampler(null);
      return;
    }
    Promise.race([c.use('sample'), new Promise((r) => setTimeout(() => r(null), 11000))])
      .then(async (s: any) => {
        if (!alive) return;
        if (s) {
          const lim = await s.limits().catch(() => null);
          setCanTools(!!lim?.tools);
        }
        setSampler(s ?? null);
      })
      .catch(() => alive && setSampler(null));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (msgs.length) endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [msgs]);

  const builtin = (question: string): Msg => {
    const plan = routeQuestion(question);
    if (!plan.length)
      return { role: 'assistant', mode: 'builtin', text: 'I can answer questions about: highest-revenue autos, low battery, driver idle time, cancellations by zone, complaints, servicing, zones short of autos, utilisation change, fleet status and revenue. Try one of the examples.' };
    const results = plan.map((p) => tools[p.tool].run(p.input));
    const text = results
      .map((r) => {
        const top = r.records.slice(0, 3).map((x) => `${x.label}: ${x.value}`).join('; ');
        return `${r.title} (${r.dateRange}). ${top ? `Top: ${top}.` : ''} ${r.explanation}`;
      })
      .join('\n\n');
    return { role: 'assistant', mode: 'builtin', text, results };
  };

  const ask = async (question: string) => {
    const text = question.trim();
    if (!text || busy) return;
    setQ('');
    const history = msgs.filter((m) => !m.pending && !m.error).slice(-6);
    setMsgs((m) => [...m, { role: 'user', text }, { role: 'assistant', text: '', pending: true }]);
    if (!sampler || !canTools) {
      await new Promise((r) => setTimeout(r, 350));
      setMsgs((m) => [...m.slice(0, -1), builtin(text)]);
      return;
    }
    setBusy(true);
    const captured: ToolResult[] = [];
    ctl.current = new AbortController();
    const turns = [{ role: 'user', content: RULES }, ...history.map((m) => ({ role: m.role, content: m.text || '(no text)' })), { role: 'user', content: text }];
    // Turns must alternate sensibly; the platform reads consecutive same-role turns as one.
    const sampleTools = Object.entries(tools).map(([name, t]) => ({
      name,
      description: t.description,
      inputSchema: (t.schema as any) ?? { type: 'object', properties: {} },
      execute: (input: Record<string, unknown>) => {
        const r = t.run(input ?? {});
        captured.push(r);
        setMsgs((m) => [...m.slice(0, -1), { ...m[m.length - 1], results: [...captured] }]);
        return { title: r.title, metric: r.metric, dateRange: r.dateRange, records: r.records.slice(0, 12).map(({ label, value }) => ({ label, value })), explanation: r.explanation, limitations: r.limitations };
      },
    }));
    try {
      const res = await sampler(turns, {
        tools: sampleTools,
        signal: ctl.current.signal,
        onText: ({ text: t }: { text: string }) => setMsgs((m) => [...m.slice(0, -1), { ...m[m.length - 1], text: t, pending: true }]),
      });
      setMsgs((m) => [...m.slice(0, -1), { role: 'assistant', mode: 'claude', text: res.text, results: captured, pending: false }]);
    } catch (e: any) {
      if (e?.code === 'not_granted' || e?.code === 'sampling_disabled' || e?.code === 'tools_unavailable' || e?.code === 'capability_disabled') {
        setSampler(null);
        const b = builtin(text);
        setMsgs((m) => [...m.slice(0, -1), { ...b, error: 'Claude is not available here, so this answer comes from the built-in data functions.' }]);
      } else if (e?.code === 'cancelled') {
        setMsgs((m) => [...m.slice(0, -1), { role: 'assistant', mode: 'claude', text: e.text ?? '', results: captured, error: 'Stopped.' }]);
      } else {
        setMsgs((m) => [...m.slice(0, -1), { role: 'assistant', mode: 'claude', text: e?.text ?? '', results: captured, error: e?.code === 'rate_limited' ? 'Too many requests right now. Try again in a little while.' : 'Something went wrong. Try again.' }]);
      }
    } finally {
      setBusy(false);
    }
  };

  const modeLabel = sampler === undefined ? 'Checking for Claude…' : sampler && canTools ? 'Claude · answers only from dashboard data' : 'Built-in answers from dashboard data';

  return (
    <div className="animate-fadein">
      <PageHeader title="AI Insights & Reports" subtitle="Ask questions about the fleet. The assistant can only answer through functions that query this dashboard's data, and shows the records behind every answer." />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card pad={false} className="flex h-[calc(100vh-200px)] min-h-[560px] flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-em/15 text-em">
                <Brain className="h-4 w-4" />
              </span>
              <div>
                <p className="text-[13px] font-semibold text-ink">AI Operations Assistant</p>
                <p className="text-[11px] text-ink-2">{modeLabel}</p>
              </div>
            </div>
            {msgs.length > 0 && (
              <Button size="sm" variant="ghost" onClick={() => setMsgs([])} disabled={busy}>
                Clear
              </Button>
            )}
          </div>
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {!msgs.length && (
              <div className="py-6 text-center">
                <Sparkles className="mx-auto h-6 w-6 text-em" />
                <p className="mt-3 text-sm font-medium text-ink">Ask about revenue, batteries, drivers, zones or servicing</p>
                <p className="mx-auto mt-1 max-w-md text-xs text-ink-2">Every answer lists the metric used, the date range, the records it is based on, and its limits.{sampler && canTools ? ' The first question asks you to allow Claude; it uses your own Claude usage.' : ''}</p>
                <div className="mx-auto mt-5 flex max-w-2xl flex-wrap justify-center gap-2">
                  {EXAMPLES.map((e) => (
                    <button key={e} onClick={() => ask(e)} className="rounded-lg border border-line bg-card-up px-3 py-2 text-left text-xs text-ink transition hover:border-em/40">
                      {e}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={cx('flex gap-3', m.role === 'user' && 'flex-row-reverse')}>
                <span className={cx('grid h-7 w-7 shrink-0 place-items-center rounded-full', m.role === 'user' ? 'bg-white/[0.06] text-ink-2' : 'bg-em/15 text-em')}>{m.role === 'user' ? <User className="h-3.5 w-3.5" /> : <Bot className="h-3.5 w-3.5" />}</span>
                <div className={cx('min-w-0 max-w-[92%]', m.role === 'user' && 'text-right')}>
                  <div className={cx('inline-block rounded-2xl px-4 py-2.5 text-left text-[13px] leading-relaxed', m.role === 'user' ? 'bg-em/[0.12] text-ink' : 'border border-line bg-bg-2/70 text-ink')}>
                    {m.pending && !m.text ? (
                      <span className="text-ink-2">{m.results?.length ? `Checked ${m.results.map((r) => r.title.toLowerCase()).join(', ')}… writing the answer` : 'Thinking…'}</span>
                    ) : (
                      <p className="whitespace-pre-wrap">{m.text.replace(/\*\*/g, '')}</p>
                    )}
                    {m.error && (
                      <p className="mt-2 flex items-center gap-1.5 text-xs text-warn">
                        <CircleAlert className="h-3.5 w-3.5" /> {m.error}
                      </p>
                    )}
                  </div>
                  {m.role === 'assistant' && !!m.results?.length && (
                    <div className="mt-2 space-y-2">
                      {m.results.map((r, k) => (
                        <Evidence key={k} r={r} />
                      ))}
                      <p className="text-[10.5px] text-ink-2">
                        {m.mode === 'claude' ? 'Answer written by Claude from the records above. Confidence: the records are exact counts from the demo data; the wording may simplify them.' : 'Built-in answer: assembled directly from the records above.'}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ))}
            <div ref={endRef} />
          </div>
          <form
            className="flex gap-2 border-t border-line p-3"
            onSubmit={(e) => {
              e.preventDefault();
              ask(q);
            }}
          >
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask about the fleet…" className={cx(inputCls, 'h-10 flex-1')} aria-label="Question" disabled={busy} />
            {busy ? (
              <Button variant="secondary" icon={Square} onClick={() => ctl.current?.abort()}>
                Stop
              </Button>
            ) : (
              <Button variant="primary" type="submit" icon={Send} disabled={!q.trim()}>
                Ask
              </Button>
            )}
          </form>
        </Card>

        <div className="space-y-4">
          <Card title="Automated reports" sub="Built from the same data. Download as CSV or as a printable page.">
            <ul className="space-y-2">
              {REPORT_TYPES.map((r) => (
                <li key={r.id}>
                  <button onClick={() => setReport(buildReport(repo, r.id))} className="flex w-full items-start gap-3 rounded-xl border border-line px-3.5 py-3 text-left transition hover:border-em/40 hover:bg-card-up">
                    <FileText className="mt-0.5 h-4 w-4 shrink-0 text-em" />
                    <span className="min-w-0">
                      <span className="block text-[13px] font-medium text-ink">{r.title}</span>
                      <span className="block text-[11px] text-ink-2">{r.desc}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="How the assistant works">
            <ul className="space-y-2 text-xs text-ink-2">
              <li className="flex gap-2">
                <Database className="mt-0.5 h-3.5 w-3.5 shrink-0 text-em" /> It can only read data through ten query functions (revenue, battery, idle time, cancellations, complaints, servicing, supply, utilisation, status, revenue summary).
              </li>
              <li className="flex gap-2">
                <CalendarRange className="mt-0.5 h-3.5 w-3.5 shrink-0 text-em" /> Each answer shows the metric, date range, records and limitations it used.
              </li>
              <li className="flex gap-2">
                <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-em" /> It cannot change data or apply penalties.
              </li>
            </ul>
          </Card>
        </div>
      </div>
      {report && <ReportModal report={report} onClose={() => setReport(null)} />}
    </div>
  );
}

function Evidence({ r }: { r: ToolResult }) {
  const [all, setAll] = useState(false);
  const recs = all ? r.records : r.records.slice(0, 6);
  return (
    <div className="rounded-xl border border-line bg-card px-3.5 py-3 text-left">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-ink">{r.title}</p>
        <Badge tone="green">{r.dateRange}</Badge>
      </div>
      <p className="mt-1 text-[11px] text-ink-2">Metric: {r.metric}</p>
      {recs.length > 0 && (
        <ul className="mt-2 divide-y divide-line/60">
          {recs.map((x) => (
            <li key={x.id} className="flex items-center justify-between gap-3 py-1.5 text-xs">
              {x.link ? (
                <button onClick={() => go(x.link!)} className="truncate text-left text-ink hover:text-em hover:underline">
                  {x.label}
                </button>
              ) : (
                <span className="truncate text-ink">{x.label}</span>
              )}
              <span className="shrink-0 tabular-nums text-ink">{x.value}</span>
            </li>
          ))}
        </ul>
      )}
      {r.records.length > 6 && (
        <button className="mt-1 text-[11px] text-em hover:underline" onClick={() => setAll((a) => !a)}>
          {all ? 'Show fewer' : `Show all ${r.records.length}`}
        </button>
      )}
      <p className="mt-2 text-[11px] text-ink">{r.explanation}</p>
      <p className="mt-0.5 text-[11px] text-ink-2">Limitations: {r.limitations}</p>
    </div>
  );
}

function ReportModal({ report, onClose }: { report: Report; onClose: () => void }) {
  const hosted = !!(window as any).claude?.use;
  const slug = report.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return (
    <Modal
      open
      onClose={onClose}
      wide
      title={report.title}
      footer={
        <>
          <ExportButton filename={`nura-${slug}.csv`} text={() => reportCsv(report)} label="Download CSV" size="md" />
          <ExportButton filename={`nura-${slug}.html`} text={() => reportHtml(report)} mime="text/html" label="Download printable page" size="md" />
          {!hosted && (
            <Button
              icon={Printer}
              onClick={() => {
                const w = window.open('', '_blank');
                if (w) {
                  w.document.write(reportHtml(report));
                  w.document.close();
                  setTimeout(() => w.print(), 300);
                }
              }}
            >
              Print
            </Button>
          )}
        </>
      }
    >
      <p className="text-xs text-ink-2">
        {report.period} · generated {fmtDateTime(report.generatedAt)}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {report.kpis.map(([k, v]) => (
          <div key={k} className="rounded-lg border border-line bg-bg-2/60 px-3 py-2">
            <p className="text-[11px] text-ink-2">{k}</p>
            <p className="text-sm font-semibold tabular-nums text-ink">{v}</p>
          </div>
        ))}
      </div>
      {report.tables.map((t) => (
        <div key={t.title} className="mt-4">
          <p className="mb-1.5 text-xs font-semibold text-ink">
            {t.title} <span className="font-normal text-ink-2">· {t.rows.length} rows</span>
          </p>
          <div className="overflow-x-auto rounded-lg border border-line">
            <table className="w-full text-[11.5px]">
              <thead>
                <tr>
                  {t.columns.map((c) => (
                    <th key={c} className="whitespace-nowrap border-b border-line bg-[#0F1712] px-2.5 py-1.5 text-left font-medium text-ink-2">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {t.rows.slice(0, 12).map((row, i) => (
                  <tr key={i}>
                    {row.map((c, j) => (
                      <td key={j} className="whitespace-nowrap border-b border-line/50 px-2.5 py-1.5 text-ink">
                        {c}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {t.rows.length > 12 && <p className="mt-1 text-[11px] text-ink-2">{t.rows.length - 12} more rows in the download.</p>}
        </div>
      ))}
      <div className="mt-4 space-y-1 text-[11px] text-ink-2">
        {report.notes.map((n) => (
          <p key={n}>{n}</p>
        ))}
      </div>
    </Modal>
  );
}
