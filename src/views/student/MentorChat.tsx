import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarCheck,
  Mail,
  MessageSquareHeart,
  RotateCcw,
  Send,
  Square,
} from 'lucide-react';
import { HeroBanner, RiskPill } from '../../components/ThemeComponents';
import { ACADALERT_ASSETS } from '../../components/AcadAlertBrand';
import { streamMentorChat } from '../../lib/api';
import type {
  AuthSession,
  MentorChatMessage,
  StudentOverallSummary,
  StudentSubjectSummary,
} from '../../types';

function classesNeededFor75(attended: number, held: number): number {
  if (held <= 0) return 0;
  if (attended / held >= 0.75) return 0;
  return Math.max(0, Math.ceil((0.75 * held - attended) / 0.25));
}

function renderInlineSegments(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-50">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      return (
        <code
          key={idx}
          className="font-mono-code text-xs px-1.5 py-0.5 rounded bg-slate-950/90 text-[#22D3EE] border border-slate-800"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{token}</React.Fragment>;
  });
}

function FormattedReply({ content }: { content: string }) {
  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: { ordered: boolean; items: string[] } | null = null;

  const flushList = (keyPrefix: string) => {
    if (!listItems) return;
    if (listItems.ordered) {
      blocks.push(
        <ol key={keyPrefix} className="list-decimal list-outside pl-5 space-y-1.5 my-2 text-slate-200">
          {listItems.items.map((item, i) => (
            <li key={i} className="leading-relaxed">
              {renderInlineSegments(item)}
            </li>
          ))}
        </ol>,
      );
    } else {
      blocks.push(
        <ul key={keyPrefix} className="list-disc list-outside pl-5 space-y-1.5 my-2 text-slate-200">
          {listItems.items.map((item, i) => (
            <li key={i} className="leading-relaxed">
              {renderInlineSegments(item)}
            </li>
          ))}
        </ul>,
      );
    }
    listItems = null;
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`list-${idx}`);
      return;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.*)$/);
    if (bulletMatch) {
      if (listItems && listItems.ordered) flushList(`list-${idx}`);
      if (!listItems) listItems = { ordered: false, items: [] };
      listItems.items.push(bulletMatch[1]);
      return;
    }

    const orderedMatch = line.match(/^\d+[.)]\s+(.*)$/);
    if (orderedMatch) {
      if (listItems && !listItems.ordered) flushList(`list-${idx}`);
      if (!listItems) listItems = { ordered: true, items: [] };
      listItems.items.push(orderedMatch[1]);
      return;
    }

    flushList(`list-${idx}`);

    const headingMatch = line.match(/^#{1,4}\s+(.*)$/);
    if (headingMatch) {
      blocks.push(
        <h4 key={`h-${idx}`} className="text-sm font-bold text-[#22D3EE] mt-3 mb-1">
          {renderInlineSegments(headingMatch[1])}
        </h4>,
      );
      return;
    }

    blocks.push(
      <p key={`p-${idx}`} className="leading-relaxed text-slate-200 my-1.5">
        {renderInlineSegments(line)}
      </p>,
    );
  });

  flushList('list-end');
  return <div className="text-sm space-y-0.5">{blocks}</div>;
}

export function MentorChat({
  auth,
  overallData,
  subjectData,
}: {
  auth: AuthSession;
  overallData: StudentOverallSummary[];
  subjectData: StudentSubjectSummary[];
}) {
  const summary = overallData[0];
  const lowAttSubjects = useMemo(
    () =>
      subjectData
        .filter((s) => s.flag_low_attendance || s.attendance_pct < 75)
        .sort((a, b) => a.attendance_pct - b.attendance_pct),
    [subjectData],
  );
  const weakMarkSubjects = useMemo(
    () =>
      subjectData
        .filter((s) => s.avg_marks_pct !== null && (s.flag_below_pass || s.avg_marks_pct < 60))
        .sort((a, b) => (a.avg_marks_pct ?? 100) - (b.avg_marks_pct ?? 100)),
    [subjectData],
  );

  const starterPrompts = useMemo(() => {
    const prompts: Array<{ label: string; prompt: string; icon: React.ReactNode }> = [];
    if (lowAttSubjects.length > 0) {
      const top = lowAttSubjects[0];
      prompts.push({
        label: `Recover ${top.subject_code} attendance`,
        prompt: `My attendance in ${top.subject_code} (${top.subject_name}) is ${top.attendance_pct.toFixed(1)}%. Exactly how many classes do I need to attend to reach 75%, and how should I manage my schedule?`,
        icon: <CalendarCheck size={14} />,
      });
    } else {
      prompts.push({
        label: 'Weekly study & attendance check-in',
        prompt: 'Review my current attendance and marks across all subjects and suggest a weekly routine to keep my standing strong.',
        icon: <CalendarCheck size={14} />,
      });
    }

    if (weakMarkSubjects.length > 0) {
      const weak = weakMarkSubjects[0];
      prompts.push({
        label: `7-day study plan for ${weak.subject_code}`,
        prompt: `Create a focused 7-day study and revision plan for ${weak.subject_code} (${weak.subject_name}), where my internal average is ${(weak.avg_marks_pct ?? 0).toFixed(1)}%.`,
        icon: <BookOpen size={14} />,
      });
    } else {
      prompts.push({
        label: 'Exam preparation strategy',
        prompt: 'Which of my subjects has the most room for improvement in internal marks, and what study strategy should I use before finals?',
        icon: <BookOpen size={14} />,
      });
    }

    prompts.push({
      label: 'Explain my top risk priorities',
      prompt: 'Summarize my academic risk standing right now and give me the top 3 concrete actions I should take this week.',
      icon: <MessageSquareHeart size={14} />,
    });

    prompts.push({
      label: 'Draft email to my faculty advisor',
      prompt: 'Help me draft a polite, concise email to my faculty advisor asking for guidance on catching up with coursework and assessments.',
      icon: <Mail size={14} />,
    });

    return prompts;
  }, [lowAttSubjects, weakMarkSubjects]);

  const [messages, setMessages] = useState<MentorChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  async function handleSend(rawText?: string) {
    const text = (rawText ?? input).trim();
    if (!text || isStreaming) return;

    setErrorMsg(null);
    if (!rawText) setInput('');

    const now = new Date().toISOString();
    const userMsg: MentorChatMessage = {
      id: `usr-${Date.now()}`,
      role: 'user',
      text,
      createdAt: now,
    };
    const modelMsgId = `mod-${Date.now() + 1}`;
    const placeholderModelMsg: MentorChatMessage = {
      id: modelMsgId,
      role: 'model',
      text: '',
      createdAt: now,
    };

    const historySnapshot = messages.map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, userMsg, placeholderModelMsg]);
    setIsStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await streamMentorChat({
        message: text,
        history: historySnapshot,
        signal: controller.signal,
        onDelta: (delta) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === modelMsgId ? { ...m, text: m.text + delta } : m)),
          );
        },
      });
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        return;
      }
      const message = err instanceof Error ? err.message : 'Unable to reach AI Mentor.';
      setErrorMsg(message);
      setMessages((prev) => prev.filter((m) => !(m.id === modelMsgId && !m.text.trim())));
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  }

  function handleStop() {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
  }

  function handleClear() {
    if (isStreaming) handleStop();
    setMessages([]);
    setErrorMsg(null);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  return (
    <div className="space-y-6">
      <HeroBanner
        eyebrow={`STUDENT MENTORSHIP • ${auth.profile.institutional_id} • PERSONALIZED GUIDANCE`}
        title="Academic Mentor & Study Assistant"
        subtitle="Ask for personalized attendance recovery plans, subject study schedules, concept walkthroughs, or advisor outreach based on your live records."
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Main Chat Workspace */}
        <section className="xl:col-span-8 glass-panel flex flex-col min-h-[560px] max-h-[720px] p-0 overflow-hidden">
          {/* Chat Header Bar */}
          <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-800/80 bg-slate-900/50">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-10 h-10 rounded-xl p-[1.5px] shrink-0"
                style={{
                  background: 'linear-gradient(135deg, #22D3EE, #F59E0B, #F43F5E)',
                }}
              >
                <img
                  src={ACADALERT_ASSETS.mentorMascot}
                  alt="AcadAlert Mentor Owl"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover rounded-[10px] bg-[#0F172A]"
                />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-100 truncate">
                  AcadAlert Mentor Owl
                </div>
                <div className="text-xs text-slate-400 truncate">
                  {auth.profile.full_name} · {auth.profile.department} · Semester {auth.profile.semester}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClear}
              disabled={messages.length === 0 && !errorMsg}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 bg-slate-800/70 hover:bg-slate-800 hover:text-white border border-slate-700/70 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw size={13} />
              <span>New Chat</span>
            </button>
          </div>

          {/* Messages Stream */}
          <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col justify-center max-w-2xl mx-auto py-4 space-y-5">
                <div className="flex flex-col sm:flex-row items-center gap-4 rounded-2xl bg-[#080D1A]/80 border border-slate-700/60 p-4">
                  <div
                    className="w-20 h-20 rounded-2xl p-[2px] shrink-0"
                    style={{
                      background: 'linear-gradient(135deg, #22D3EE, #10B981, #F59E0B)',
                    }}
                  >
                    <img
                      src={ACADALERT_ASSETS.mentorMascot}
                      alt="AcadAlert Professor Owl Mascot"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover rounded-[14px] bg-[#0F172A]"
                    />
                  </div>
                  <div className="space-y-1.5 text-center sm:text-left">
                    <h3 className="text-lg font-bold text-slate-50">
                      How can I help you stay on track today, {auth.profile.full_name.split(' ')[0]}?
                    </h3>
                    <p className="text-sm text-slate-300 leading-relaxed">
                      I have your live attendance counts, assessment averages, and subject risk standing ready. Pick a topic below or ask any study question!
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {starterPrompts.map((sp) => (
                    <button
                      key={sp.label}
                      type="button"
                      onClick={() => handleSend(sp.prompt)}
                      className="text-left flex items-start gap-2.5 p-3.5 rounded-xl bg-slate-900/75 hover:bg-slate-800/90 border border-slate-800 hover:border-[#22D3EE]/40 transition-colors cursor-pointer group"
                    >
                      <span className="mt-0.5 text-[#22D3EE] shrink-0">{sp.icon}</span>
                      <span className="text-xs font-medium text-slate-200 group-hover:text-white leading-snug">
                        {sp.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => {
                const isUser = msg.role === 'user';
                const isEmptyStreaming = !isUser && !msg.text && isStreaming;
                return (
                  <div
                    key={msg.id}
                    className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[88%] sm:max-w-[82%] rounded-2xl px-4 py-3 ${
                        isUser
                          ? 'bg-[#22D3EE]/15 border border-[#22D3EE]/30 text-slate-100'
                          : 'bg-slate-900/80 border border-slate-800 text-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-[11px] font-medium text-slate-400 mb-1">
                        <span>{isUser ? 'You' : 'Academic Mentor'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {new Date(msg.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      {isEmptyStreaming ? (
                        <div className="text-sm text-slate-400 py-1">
                          Reviewing your academic records and preparing guidance...
                        </div>
                      ) : isUser ? (
                        <div className="text-sm leading-relaxed whitespace-pre-wrap">{msg.text}</div>
                      ) : (
                        <FormattedReply content={msg.text} />
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {errorMsg && (
              <div className="flex items-start gap-2.5 rounded-xl bg-rose-500/10 border border-rose-500/35 px-4 py-3 text-sm text-rose-200">
                <AlertTriangle size={16} className="text-rose-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-medium text-rose-100">Mentor Response Unavailable</div>
                  <div className="text-xs text-rose-200/90 leading-relaxed">{errorMsg}</div>
                </div>
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>

          {/* Input Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="p-4 border-t border-slate-800/80 bg-slate-950/60"
          >
            <div className="flex items-end gap-2.5">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                rows={2}
                maxLength={4000}
                placeholder="Ask about attendance recovery, study schedules, difficult concepts, or exam prep..."
                className="flex-1 resize-none rounded-xl bg-slate-900/90 border border-slate-700/80 focus:border-[#22D3EE]/60 focus:outline-none px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500"
              />
              {isStreaming ? (
                <button
                  type="button"
                  onClick={handleStop}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-rose-500/20 text-rose-200 border border-rose-500/40 hover:bg-rose-500/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer h-[42px]"
                >
                  <Square size={13} />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim()}
                  className="btn-primary-glow inline-flex items-center gap-1.5 text-xs whitespace-nowrap shrink-0 h-[42px]"
                >
                  <Send size={14} />
                  <span>Send</span>
                </button>
              )}
            </div>
          </form>
        </section>

        {/* Live Academic Snapshot Context Panel */}
        <aside className="xl:col-span-4 glass-panel space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
            <div>
              <h3 className="text-sm font-bold text-slate-100">Your Academic Snapshot</h3>
              <p className="text-xs text-slate-400">Live context shared with your mentor</p>
            </div>
            {summary && <RiskPill tier={summary.risk_tier} />}
          </div>

          {summary ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-slate-900/70 border border-slate-800/90 p-3">
                  <div className="text-[11px] font-medium text-slate-400">Overall Attendance</div>
                  <div
                    className={`text-xl font-bold font-mono-code tabular-nums mt-1 ${
                      summary.overall_attendance_pct < 75 ? 'text-rose-400' : 'text-[#22D3EE]'
                    }`}
                  >
                    {summary.overall_attendance_pct.toFixed(1)}%
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                    Target: 75.0%
                  </div>
                </div>
                <div className="rounded-xl bg-slate-900/70 border border-slate-800/90 p-3">
                  <div className="text-[11px] font-medium text-slate-400">Internal Marks Avg</div>
                  <div
                    className={`text-xl font-bold font-mono-code tabular-nums mt-1 ${
                      summary.overall_marks_avg_pct < 40 ? 'text-rose-400' : 'text-violet-300'
                    }`}
                  >
                    {summary.overall_marks_avg_pct.toFixed(1)}%
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                    Missing: {summary.total_missing_assessments}
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <div className="text-xs font-semibold text-slate-300">
                  Subject Recovery Targets
                </div>
                <div className="divide-y divide-slate-800/80">
                  {subjectData.map((s) => {
                    const needed = classesNeededFor75(s.total_attended, s.total_held);
                    const isFlagged = s.flag_low_attendance || s.flag_below_pass;
                    return (
                      <div key={s.subject_id} className="py-2.5 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-100 truncate">
                            {s.subject_code} · {s.subject_name}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                            {s.total_attended}/{s.total_held} classes
                            {needed > 0 ? ` · Needs +${needed} for 75%` : ' · On track'}
                          </div>
                        </div>
                        <div className="text-right shrink-0 tabular-nums font-mono-code text-xs">
                          <div className={isFlagged ? 'text-amber-300 font-semibold' : 'text-emerald-300'}>
                            {s.attendance_pct.toFixed(1)}%
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {s.avg_marks_pct !== null ? `${s.avg_marks_pct.toFixed(0)}% mks` : 'N/A'}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <div className="text-xs text-slate-400 py-4">
              Academic summary records are not loaded for this account yet. You can still ask general study and exam preparation questions.
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
