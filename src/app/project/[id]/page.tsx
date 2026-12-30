'use client';

import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useParams } from 'next/navigation';
import { Header } from '@/components/layout/Header';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import type { Observation, Harm, Criterion, Strategy } from '@/lib/types';
import { db } from '@/lib/firebase';
import { postAsUser } from '@/lib/auth-fetch';
import {
  getProject,
  updateProject,
  getObservations,
  createObservation,
  newObservationId,
  updateObservation,
  updateObservationOrder,
  deleteObservation,
  getHarms,
  createHarm,
  deleteHarm,
  updateHarm,
  getCriteria,
  createCriterion,
  updateCriterion,
  deleteCriterion,
  getStrategies,
  createStrategy,
  updateStrategy,
  deleteStrategy,
} from '@/lib/firestore';
import { defaultPrompts, getPrompts, type Prompts } from '@/lib/prompts';
import { MAX_PROJECT_CONTEXT_LENGTH } from '@/lib/suggestion-prompt';
import { describeItems, parseNotes, type FeedbackItem, type FeedbackNote } from '@/lib/column-feedback';
import { parseCoaching, type Coaching } from '@/lib/coaching';
import { parseStrategyLine } from '@/lib/strategy-approach';
import { useSuggestions, VISIBLE_SUGGESTIONS, type SuggestionList } from '@/lib/use-suggestions';
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import type { DragEndEvent } from '@dnd-kit/core';
import { SortableContext, useSortable, rectSortingStrategy, arrayMove } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

// Detail panel item type
interface DetailItem {
  type: 'observation' | 'harm' | 'criterion';
  id: string;
}

// Makes a typed strategy start with "How might we", however the user began it
function asHowMightWe(text: string): string {
  const rest = text.trim().replace(/^(hmw|how might we)\b[\s:,.…]*/i, '');
  // Lowercase the first word, unless it looks like an acronym or stands alone ("I")
  return `How might we ${/^[A-Z][a-z]/.test(rest) ? rest[0].toLowerCase() + rest.slice(1) : rest}`.trim();
}

// Where a card sits on the board. Must match the sort in getObservations.
function orderOf(obs: Observation): number {
  return obs.order ?? obs.createdAt.getTime();
}

// API call to generate suggestions
async function fetchSuggestions(
  type: keyof Prompts,
  context: { observations?: string; observation?: string; harm?: string; criterion?: string; items?: string; projectContext?: string; exclude?: string[] }
): Promise<string[]> {
  // Customized prompts only take effect for the app owner; the server ignores anyone else's
  const custom = getPrompts()[type];
  const prompt = custom === defaultPrompts[type] ? undefined : custom;

  const response = await postAsUser('/api/suggestions', { type, prompt, context });

  if (!response.ok) {
    throw new Error('Failed to generate suggestions');
  }

  const data = await response.json();
  return data.suggestions;
}

// X icon component
// Speech bubble
function FeedbackIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}

function XIcon({ size = 16 }: { size?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 6 6 18" /><path d="m6 6 12 12" />
    </svg>
  );
}

// Expand icon component
function ExpandIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M15 3h6v6" /><path d="M9 21H3v-6" /><path d="M21 3l-7 7" /><path d="M3 21l7-7" />
    </svg>
  );
}

// Back arrow icon
// Plus icon
function PlusIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h14" /><path d="M12 5v14" />
    </svg>
  );
}

// Duplicate/copy icon
function DuplicateIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

// Settings gear icon
function SettingsIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/>
      <circle cx="12" cy="12" r="3"/>
    </svg>
  );
}

// Archive icon
function ArchiveIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="3" width="20" height="5" rx="1" />
      <path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8" />
      <path d="M10 12h4" />
    </svg>
  );
}

// Column header with colored left border
const columnColors = {
  blue: { border: 'border-l-blue-400', text: 'text-blue-900' },
  orange: { border: 'border-l-orange-400', text: 'text-orange-900' },
  green: { border: 'border-l-green-400', text: 'text-green-900' },
  purple: { border: 'border-l-purple-400', text: 'text-purple-900' },
};

function ColumnHeader({ label, color }: { label: string; color: 'blue' | 'orange' | 'green' | 'purple' }) {
  return (
    <div className={`border-l-4 ${columnColors[color].border} pl-3 py-1`}>
      <h3 className={`text-sm font-medium ${columnColors[color].text}`}>{label}</h3>
    </div>
  );
}

// Content block with colored background, optional delete, and click-to-edit
function ContentBlock({ content, color, onDelete, onSave, suffix, startEditing = false, placeholder }: {
  content: string;
  color: 'blue' | 'orange' | 'green' | 'purple';
  onDelete?: () => void;
  onSave?: (content: string) => void;
  suffix?: React.ReactNode;
  startEditing?: boolean;
  placeholder?: string;
}) {
  const [editing, setEditing] = useState(startEditing);
  const [value, setValue] = useState(content);

  useEffect(() => { setValue(content); }, [content]);
  useEffect(() => { if (startEditing) setEditing(true); }, [startEditing]);

  const bgColors = {
    blue: 'bg-blue-50 border-blue-100',
    orange: 'bg-orange-50 border-orange-100',
    green: 'bg-green-50 border-green-100',
    purple: 'bg-purple-50 border-purple-100',
  };
  const deleteColors = {
    blue: 'text-blue-400 hover:text-blue-600',
    orange: 'text-orange-400 hover:text-orange-600',
    green: 'text-green-400 hover:text-green-600',
    purple: 'text-purple-400 hover:text-purple-600',
  };

  const placeholderColors = {
    blue: 'placeholder:text-blue-300',
    orange: 'placeholder:text-orange-300',
    green: 'placeholder:text-green-300',
    purple: 'placeholder:text-purple-300',
  };

  const commitEdit = () => {
    setEditing(false);
    const trimmed = value.trim();
    // Clearing the text keeps the old version; removing an item is done with its X or Archive
    if (onSave && trimmed && trimmed !== content) {
      onSave(trimmed);
    } else {
      setValue(content);
    }
  };

  const editGlow = {
    blue: 'shadow-[inset_0_0_8px_rgba(59,130,246,0.25)]',
    orange: 'shadow-[inset_0_0_8px_rgba(249,115,22,0.25)]',
    green: 'shadow-[inset_0_0_8px_rgba(34,197,94,0.25)]',
    purple: 'shadow-[inset_0_0_8px_rgba(168,85,247,0.25)]',
  };

  // When content is empty and we have a placeholder, show the input-style view
  if (editing || (!content && placeholder && onSave)) {
    return (
      <div className={`px-3 py-2 rounded-md border ${bgColors[color]} ${editGlow[color]} transition-shadow`}>
        <Textarea
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onBlur={commitEdit}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commitEdit(); }
            if (e.key === 'Escape') { setEditing(false); setValue(content); }
          }}
          autoFocus={editing}
          placeholder={placeholder}
          className={`text-sm ${columnColors[color].text} field-sizing-content min-h-[2rem] resize-none bg-transparent border-0 p-0 focus-visible:ring-0 shadow-none ${placeholderColors[color]}`}
        />
      </div>
    );
  }

  return (
    <div className={`px-3 py-2 rounded-md border ${bgColors[color]} group/block`}>
      <div className="flex items-start justify-between gap-2">
        <p
          className={`text-sm ${columnColors[color].text} ${onSave ? 'cursor-text' : ''}`}
          onClick={onSave ? () => setEditing(true) : undefined}
        >
          {content}
          {suffix}
        </p>
        {onDelete && (
          <button
            onClick={onDelete}
            aria-label="Delete"
            className={`opacity-0 group-hover/block:opacity-100 focus-visible:opacity-100 transition-opacity ${deleteColors[color]} shrink-0`}
          >
            <XIcon size={12} />
          </button>
        )}
      </div>
    </div>
  );
}

// Stacked block wrapper — shows layered paper effect when count > 1
// Optional background on the project: a one-line preview that opens an editor
function ProjectContext({ context, onSave }: { context: string; onSave: (context: string) => Promise<void> }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const close = () => { setDraft(null); setFailed(false); };
  const tooLong = (draft ?? '').trim().length > MAX_PROJECT_CONTEXT_LENGTH;

  const save = async () => {
    if (draft === null || tooLong) return;
    setSaving(true);
    setFailed(false);
    try {
      await onSave(draft.trim());
      close();
    } catch (error) {
      console.error('Error saving project context:', error);
      setFailed(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <button
        onClick={() => setDraft(context)}
        className="mt-1 block max-w-[min(44rem,100%)] text-left text-sm text-muted-foreground hover:text-foreground transition-colors"
      >
        <span className="line-clamp-2 [overflow-wrap:anywhere]">{context || '+ Add project context'}</span>
      </button>
      {draft !== null && (
        // Clicking outside only closes it when nothing would be lost
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
          onMouseDown={(e) => { if (e.target === e.currentTarget && draft === context && !saving) close(); }}
        >
          <div role="dialog" aria-label="Project context" className="bg-background rounded-lg border shadow-lg p-6 w-full max-w-lg mx-4 space-y-4">
            <h3 className="text-lg font-semibold">Project context</h3>
            <p className="text-sm text-muted-foreground">
              Optional. A few sentences help the AI suggest things that fit this project.
            </p>
            <Textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={"What's the goal?\nWho is it for?\nWhat are you assuming?"}
              className="min-h-[200px] max-h-[50vh]"
              autoFocus
            />
            <p className="text-xs text-muted-foreground">
              This is saved with your project and sent to the AI with each request. Leave out names, fees and anything confidential.
            </p>
            {tooLong && (
              <p className="text-xs text-red-600">
                That&apos;s too long by {((draft.trim().length) - MAX_PROJECT_CONTEXT_LENGTH).toLocaleString()} characters. A short summary works best.
              </p>
            )}
            {failed && <p className="text-xs text-red-600">Couldn&apos;t save. Check your connection and try again.</p>}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={close} disabled={saving}>Cancel</Button>
              <Button size="sm" onClick={save} disabled={saving || tooLong}>{saving ? 'Saving...' : 'Save'}</Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// The empty box at the end of each column. Enter adds what was typed, and so does clicking
// away, so that nothing is left behind unsaved. Escape clears it.
function AddBox({ color, placeholder, value, onChange, onSubmit, focusKey, onFocus, onLeave, onPaste, leaveDelay = 0 }: {
  color: 'blue' | 'orange' | 'green' | 'purple';
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  focusKey: string;
  onFocus?: () => void;
  onLeave?: (focusKey: string) => void;
  onPaste?: (e: React.ClipboardEvent<HTMLTextAreaElement>) => void;
  // Waits this long (ms) before adding when someone clicks away, for boxes whose new items move the page
  leaveDelay?: number;
}) {
  const cancelled = useRef(false);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const colors = {
    blue: { box: 'bg-blue-50 border-blue-100 shadow-[inset_0_0_8px_rgba(59,130,246,0.25)]', text: 'text-blue-900 placeholder:text-blue-300' },
    orange: { box: 'bg-orange-50 border-orange-100 shadow-[inset_0_0_8px_rgba(249,115,22,0.25)]', text: 'text-orange-900 placeholder:text-orange-300' },
    green: { box: 'bg-green-50 border-green-100 shadow-[inset_0_0_8px_rgba(34,197,94,0.25)]', text: 'text-green-900 placeholder:text-green-300' },
    purple: { box: 'bg-purple-50 border-purple-100 shadow-[inset_0_0_8px_rgba(168,85,247,0.25)]', text: 'text-purple-900 placeholder:text-purple-300' },
  }[color];

  return (
    <div className="space-y-1">
      <div className={`px-3 py-2 rounded-md border transition-shadow ${colors.box}`}>
        <Textarea
          data-add-box={focusKey}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              onSubmit();
            } else if (e.key === 'Escape') {
              cancelled.current = true;
              onChange('');
              e.currentTarget.blur();
            }
          }}
          onPaste={onPaste}
          onFocus={() => { cancelled.current = false; clearTimeout(leaveTimer.current); onFocus?.(); }}
          onBlur={(e) => {
            // Switching to another window also blurs the box, but it stays the active element: keep the draft
            if (document.activeElement === e.currentTarget) return;
            if (!cancelled.current && value.trim()) {
              if (leaveDelay) leaveTimer.current = setTimeout(onSubmit, leaveDelay);
              else onSubmit();
            }
            onLeave?.(focusKey);
          }}
          className={`text-sm field-sizing-content min-h-[2rem] resize-none bg-transparent border-0 p-0 focus-visible:ring-0 shadow-none ${colors.text}`}
        />
      </div>
      {value.trim() && (
        <p className="text-xs text-muted-foreground">Enter to add</p>
      )}
    </div>
  );
}

// The first card on the board. Each line typed or pasted here becomes a card of its own;
// the icon opens a card in the full view instead, with anything typed so far.
function NewInsightCard({ onAdd, onOpen }: {
  onAdd: (lines: string[]) => Promise<string[]>; // resolves to the lines that couldn't be saved
  onOpen: (content: string) => Promise<boolean>; // resolves to false if the card couldn't be made
}) {
  const [draft, setDraft] = useState('');
  const cardRef = useRef<HTMLDivElement>(null);

  const add = async (text: string) => {
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
    if (lines.length === 0) return;
    setDraft('');
    const failed = await onAdd(lines);
    // Put back what didn't save, along with anything typed since
    if (failed.length > 0) setDraft(prev => [...failed, prev].filter(Boolean).join('\n'));
  };

  return (
    <Card
      ref={cardRef}
      className="border-dashed cursor-text hover:border-foreground/30 transition-colors"
      // Keeps the cursor in the box when the rest of the card is clicked
      onMouseDown={(e) => { if (!(e.target as HTMLElement).closest('textarea')) e.preventDefault(); }}
      onClick={(e) => { if (!(e.target as HTMLElement).closest('button')) cardRef.current?.querySelector('textarea')?.focus(); }}
    >
      <CardContent className="pt-4 pb-4 space-y-3">
        <div className="flex items-center justify-between text-muted-foreground">
          <div className="flex items-center gap-2">
            <PlusIcon />
            <span className="text-sm font-medium">New Insight</span>
          </div>
          <button
            onClick={async () => { if (await onOpen(draft.trim())) setDraft(''); }}
            className="hover:text-foreground transition-colors shrink-0 p-1"
            title="Open a new card"
            aria-label="Open a new card"
          >
            <ExpandIcon />
          </button>
        </div>
        <AddBox
          color="blue"
          placeholder="What did you see or hear?"
          value={draft}
          onChange={setDraft}
          onSubmit={() => add(draft)}
          focusKey="new-insight"
          leaveDelay={250}
          onPaste={(e) => {
            const text = e.clipboardData.getData('text');
            if (draft.trim() || !text.trim().includes('\n')) return;
            e.preventDefault();
            add(text);
          }}
        />
      </CardContent>
    </Card>
  );
}

// Shows which harm or criterion the items below it belong to
function LinkLabel({ content, color, blank }: { content: string; color: 'orange' | 'green'; blank: string }) {
  const colors = color === 'orange' ? 'text-orange-600 border-orange-300' : 'text-green-700 border-green-300';
  return (
    <p className={`text-xs font-medium border-l-2 pl-2 ${colors}`} title={content}>
      <span className="line-clamp-2">{content.trim() || blank}</span>
    </p>
  );
}

function StackedBlock({ count, color, children }: {
  count: number;
  color: 'blue' | 'orange' | 'green' | 'purple';
  children: React.ReactNode;
}) {
  if (count <= 1) return <>{children}</>;

  const stackColors = {
    blue: 'bg-blue-50 border-blue-200',
    orange: 'bg-orange-50 border-orange-200',
    green: 'bg-green-50 border-green-200',
    purple: 'bg-purple-50 border-purple-200',
  };

  return (
    <div className={`relative ${count >= 3 ? 'mb-4' : 'mb-3'}`}>
      {count >= 3 && (
        <div className={`absolute left-1.5 right-1.5 -bottom-3 h-3 rounded-b-md border border-t-0 ${stackColors[color]}`} />
      )}
      <div className={`absolute left-0.5 right-0.5 -bottom-1.5 h-2 rounded-b-md border border-t-0 ${stackColors[color]}`} />
      <div className="relative z-10">{children}</div>
    </div>
  );
}

// Coaching/suggestion wrapper
function CoachingArea({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-amber-50/60 rounded-md px-3 py-2 text-sm">
      {children}
    </div>
  );
}

const quietLink = 'text-xs text-muted-foreground/60 hover:text-muted-foreground transition-colors';

function FeedbackLink({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className={`flex items-center gap-1.5 ${quietLink}`}>
      <FeedbackIcon />
      Get feedback
    </button>
  );
}

function FeedbackPanel({ notes, loading, failed, onHide, onRefresh }: {
  notes: FeedbackNote[];
  loading: boolean;
  failed: boolean;
  onHide: () => void;
  onRefresh?: () => void;
}) {
  const links = (
    <div className="flex gap-3">
      {loading && <p className="text-xs text-muted-foreground animate-pulse">Thinking...</p>}
      <button onClick={onHide} className={quietLink}>{notes.length > 0 || loading || failed ? 'Hide' : 'Hide feedback'}</button>
      {!loading && onRefresh && <button onClick={onRefresh} className={quietLink}>↻ {failed ? 'try again' : 'new feedback'}</button>}
    </div>
  );
  // Nothing to say here: it's still loading, or all the notes are under the boxes above
  if (loading || (!failed && notes.length === 0)) return links;
  return (
    <CoachingArea>
      <div className="space-y-2 text-xs text-amber-800">
        {failed ? <p>Couldn&apos;t get feedback right now.</p> : notes.map((note, i) => <p key={i}>{note.text}</p>)}
        {links}
      </div>
    </CoachingArea>
  );
}

// The notes now showing in a column, for the boxes inside it
const ColumnNotes = createContext<FeedbackNote[]>([]);

// A box with any feedback about it right underneath
function WithNote({ id, children }: { id: string; children: React.ReactNode }) {
  const notes = useContext(ColumnNotes).filter(note => note.about === id);
  if (notes.length === 0) return children;
  return (
    <div className="space-y-1.5">
      {children}
      <CoachingArea>
        {notes.map((note, i) => <p key={i} className="text-xs text-amber-800">{note.text}</p>)}
      </CoachingArea>
    </div>
  );
}

// Wraps a column to offer feedback on everything in it, on request. Notes on one item show
// under its box, and a note on several items together at the bottom. It stays up while the items are being
// reworked, so that no note is lost halfway, and offers a fresh look once something changed.
function ColumnFeedback({ type, observation, items, children }: {
  type: 'harmFeedback' | 'criterionFeedback' | 'strategyFeedback';
  observation?: string;
  items: FeedbackItem[];
  children: React.ReactNode;
}) {
  const [feedback, setFeedback] = useState<{ basis: string; loading: boolean; failed: boolean; notes: FeedbackNote[] } | null>(null);
  const [open, setOpen] = useState(false);
  const described = describeItems(items);
  const basis = `${observation ?? ''}\n${described}`;
  const outdated = feedback?.basis !== basis;

  const load = async () => {
    setOpen(true);
    setFeedback({ basis, loading: true, failed: false, notes: [] });
    // Ignores the answer if newer feedback was asked for in the meantime
    const finish = (result: { failed: boolean; notes: FeedbackNote[] }) =>
      setFeedback(prev => (prev?.basis === basis ? { basis, loading: false, ...result } : prev));
    try {
      const lines = await fetchSuggestions(type, { observation, items: described });
      const notes = parseNotes(lines, items);
      finish({ failed: notes.length === 0, notes });
    } catch (error) {
      console.error('Error fetching feedback:', error);
      finish({ failed: true, notes: [] });
    }
  };

  const showing = open ? feedback : null;
  return (
    <ColumnNotes.Provider value={showing?.notes ?? []}>
      {children}
      {showing ? (
        <FeedbackPanel
          notes={showing.notes.filter(note => !note.about)}
          loading={showing.loading}
          failed={showing.failed}
          onHide={() => setOpen(false)}
          onRefresh={(outdated || showing.failed) && items.length > 0 ? load : undefined}
        />
      ) : items.length > 0 && (
        <FeedbackLink onClick={() => (feedback && !outdated && !feedback.failed ? setOpen(true) : load())} />
      )}
    </ColumnNotes.Provider>
  );
}

function ProjectContent() {
  const params = useParams();
  const projectId = params.id as string;

  const [loading, setLoading] = useState(true);
  const [projectName, setProjectName] = useState('Untitled Project');
  const [isEditingName, setIsEditingName] = useState(false);
  const [projectContext, setProjectContext] = useState('');
  const [isArchived, setIsArchived] = useState(false);
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pasteLoading, setPasteLoading] = useState(false);
  const pasteInputRef = useRef<HTMLTextAreaElement>(null);
  const [archivedDialogOpen, setArchivedDialogOpen] = useState(false);

  // Core data
  const [observations, setObservations] = useState<Observation[]>([]);
  const [harms, setHarms] = useState<Harm[]>([]);
  const [criteria, setCriteria] = useState<Criterion[]>([]);
  const [strategies, setStrategies] = useState<Strategy[]>([]);

  // Detail panel state
  const [detailItem, setDetailItem] = useState<DetailItem | null>(null);
  const [newlyCreatedObsId, setNewlyCreatedObsId] = useState<string | null>(null);

  // The open card is kept in the address (?card=...), so the browser's Back button
  // closes the card, and refreshing keeps it open
  const openCard = (id: string) => {
    const url = `${window.location.pathname}?card=${encodeURIComponent(id)}`;
    if (new URLSearchParams(window.location.search).has('card')) {
      window.history.replaceState({ ...window.history.state }, '', url);
    } else {
      window.history.pushState({ openedFromBoard: true }, '', url);
    }
    setDetailItem({ type: 'observation', id });
  };

  const closeCard = () => {
    setDetailItem(null);
    if (!new URLSearchParams(window.location.search).has('card')) return;
    if (window.history.state?.openedFromBoard) {
      window.history.back();
    } else {
      window.history.replaceState(null, '', window.location.pathname);
    }
  };

  useEffect(() => {
    const showCardInAddress = () => {
      const id = new URLSearchParams(window.location.search).get('card');
      setDetailItem(id ? { type: 'observation', id } : null);
    };
    window.addEventListener('popstate', showCardInAddress);
    return () => window.removeEventListener('popstate', showCardInAddress);
  }, []);

  // Observation coaching state
  const [coaching, setCoaching] = useState<Coaching | null>(null);
  const [coachingOpen, setCoachingOpen] = useState(false);
  const [loadingCoaching, setLoadingCoaching] = useState(false);
  const [coachingFailed, setCoachingFailed] = useState(false);
  const coachingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load project data on mount
  useEffect(() => {
    async function loadProjectData() {
      if (!db || !projectId) {
        setLoading(false);
        return;
      }

      try {
        const [project, obs, hrms, crits, strats] = await Promise.all([
          getProject(projectId),
          getObservations(projectId),
          getHarms(projectId),
          getCriteria(projectId),
          getStrategies(projectId),
        ]);

        if (project) {
          setProjectName(project.name);
          setProjectContext(project.context ?? '');
          setIsArchived(project.archived);
        }
        setObservations(obs);
        setHarms(hrms);
        setCriteria(crits);
        setStrategies(strats);

        // Reopen the card that was open before a refresh
        const cardId = new URLSearchParams(window.location.search).get('card');
        if (cardId && obs.some(o => o.id === cardId && !o.archived)) {
          setDetailItem({ type: 'observation', id: cardId });
        } else if (cardId) {
          window.history.replaceState(null, '', window.location.pathname);
        }
      } catch (error) {
        console.error('Error loading project:', error);
      } finally {
        setLoading(false);
      }
    }

    loadProjectData();
  }, [projectId]);

  // AI suggestions: harms by observation, criteria by harm, strategies by criterion
  const harmSuggestions = useSuggestions();
  const criterionSuggestions = useSuggestions();
  const strategySuggestions = useSuggestions();



  const [titleSuggestions, setTitleSuggestions] = useState<Record<string, string[]>>({});

  // Loading states for suggestions



  const [loadingTitleSuggestions, setLoadingTitleSuggestions] = useState<Record<string, boolean>>({});
  const [titleSuggestionsFailed, setTitleSuggestionsFailed] = useState<Record<string, boolean>>({});

  // Error message state
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showError = useCallback((msg: string, error?: unknown) => {
    const detail = error instanceof Error ? error.message : '';
    setErrorMessage(detail ? `${msg} (${detail})` : msg);
    setTimeout(() => setErrorMessage(null), 8000);
  }, []);

  // Custom input state
  const [customHarmInputs, setCustomHarmInputs] = useState<Record<string, string>>({});
  const [customCriterionInputs, setCustomCriterionInputs] = useState<Record<string, string>>({});
  const [customStrategyInputs, setCustomStrategyInputs] = useState<Record<string, string>>({});

  // (focusedInputId removed — 4-column layout shows all suggestion panels simultaneously)

  // Inline add state: tracks which card has an inline input open and what type
  // e.g. { parentId: 'obs-123', type: 'harm' } or { parentId: 'harm-456', type: 'criterion' }
  const [inlineAdd, setInlineAdd] = useState<{ parentId: string; type: StepType } | null>(null);

  // Detail view: track which input is focused so we only show suggestions when relevant
  const [detailFocusedInput, setDetailFocusedInput] = useState<string | null>(null);
  // Hides a box's suggestions once it loses focus, unless another box has taken over
  const leaveBox = (focusKey: string) => {
    setTimeout(() => setDetailFocusedInput(prev => (prev === focusKey ? null : prev)), 200);
  };

  // Observation coaching — debounced AI feedback
  const coachingAbortRef = useRef<AbortController | null>(null);

  const cancelCoaching = useCallback(() => {
    if (coachingTimerRef.current) {
      clearTimeout(coachingTimerRef.current);
      coachingTimerRef.current = null;
    }
    if (coachingAbortRef.current) {
      coachingAbortRef.current.abort();
      coachingAbortRef.current = null;
    }
    setCoaching(null);
    setCoachingOpen(false);
    setCoachingFailed(false);
    setLoadingCoaching(false);
  }, []);

  const loadCoaching = async (text: string) => {
    const abortController = new AbortController();
    coachingAbortRef.current = abortController;
    setCoachingFailed(false);
    setLoadingCoaching(true);
    try {
      const result = parseCoaching(await fetchSuggestions('observationCoaching', { observation: text.trim() }));
      if (abortController.signal.aborted) return;
      setCoaching(result);
      // Only speak up unasked when the observation is really off
      if (result.level === 'rethink') setCoachingOpen(true);
    } catch (error) {
      if (abortController.signal.aborted) return;
      console.error('Error fetching coaching:', error);
      setCoachingFailed(true);
    } finally {
      if (!abortController.signal.aborted) setLoadingCoaching(false);
    }
  };

  // Checks quietly after an observation is saved
  const handleObservationCoaching = (text: string) => {
    cancelCoaching();
    if (text.trim().length < 10) return;
    coachingTimerRef.current = setTimeout(() => {
      coachingTimerRef.current = null;
      loadCoaching(text);
    }, 800);
  };

  // Someone asked: show what's ready, wait for what's on its way, or fetch it now
  const showCoaching = (text: string) => {
    setCoachingOpen(true);
    if (coaching || loadingCoaching) return;
    if (coachingTimerRef.current) {
      clearTimeout(coachingTimerRef.current);
      coachingTimerRef.current = null;
    }
    loadCoaching(text);
  };

  // Cleanup coaching timer
  useEffect(() => {
    return () => {
      if (coachingTimerRef.current) clearTimeout(coachingTimerRef.current);
    };
  }, []);

  // What to ask the AI for each column
  const asPlain = (lines: string[]) => lines.map(content => ({ content }));

  const fetchHarms = (obsId: string) => (exclude: string[]) =>
    fetchSuggestions('harms', { observations: observations.find(o => o.id === obsId)?.content ?? '', projectContext, exclude }).then(asPlain);

  const fetchCriteria = (harmId: string) => (exclude: string[]) => {
    const harm = harms.find(h => h.id === harmId);
    return fetchSuggestions('criteria', {
      harm: harm?.content ?? '',
      observations: observations.filter(o => harm?.observationIds.includes(o.id)).map(o => o.content).join('\n'),
      projectContext,
      exclude,
    }).then(asPlain);
  };

  const fetchStrategies = (criterionId: string) => (exclude: string[]) => {
    const crit = criteria.find(c => c.id === criterionId);
    return fetchSuggestions('strategies', {
      criterion: crit?.content ?? '',
      harm: harms.find(h => h.id === crit?.harmId)?.content ?? '',
      projectContext,
      exclude,
    }).then(lines => lines.map(parseStrategyLine));
  };

  // Load a column's first suggestions, once there is something to base them on
  const loadHarmSuggestions = (obsId: string) => {
    if (observations.find(o => o.id === obsId)?.content.trim()) harmSuggestions.load(obsId, fetchHarms(obsId));
  };
  const loadCriterionSuggestions = (harmId: string) => {
    criterionSuggestions.load(harmId, fetchCriteria(harmId));
  };
  const loadStrategySuggestions = (criterionId: string) => {
    if (criteria.find(c => c.id === criterionId)?.content.trim()) strategySuggestions.load(criterionId, fetchStrategies(criterionId));
  };

  // When a card with no harms opens, get the first step's suggestions ready.
  // Later columns load when their box is clicked, so opening a card stays cheap.
  useEffect(() => {
    if (detailItem && !harms.some(h => h.observationIds.includes(detailItem.id))) {
      loadHarmSuggestions(detailItem.id);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailItem]);

  // ============ CRUD OPERATIONS ============

  // Adds observations to the front of the board, in the order given, without opening them.
  // They show right away; any that can't be saved are taken off again and returned.
  const handleAddObservations = async (lines: string[]): Promise<string[]> => {
    const first = Math.min(-Date.now(), ...observations.map(o => orderOf(o) - 1));
    const added = lines.map((content, i): Observation => ({
      id: db ? newObservationId() : crypto.randomUUID(),
      projectId,
      content,
      order: first - (lines.length - 1 - i),
      createdAt: new Date(),
    }));
    setObservations(prev => [...added, ...prev]);
    if (!db) return [];

    const results = await Promise.allSettled(added.map(o => createObservation(projectId, o.content, undefined, o.order, o.id)));
    const failed = added.filter((_, i) => results[i].status === 'rejected');
    if (failed.length > 0) {
      const error = results.find((r): r is PromiseRejectedResult => r.status === 'rejected')?.reason;
      console.error('Error adding observations:', error);
      showError(failed.length > 1 ? 'Failed to add some observations' : 'Failed to add observation', error);
      setObservations(prev => prev.filter(o => !failed.some(f => f.id === o.id)));
    }
    return failed.map(o => o.content);
  };

  const handleCreateAndOpenDetail = async (content = ''): Promise<boolean> => {
    const order = -Date.now(); // negative order so it sorts to the front

    if (db) {
      try {
        const id = await createObservation(projectId, content, undefined, order);
        const observation: Observation = {
          id,
          projectId,
          content,
          order,
          createdAt: new Date(),
        };
        setObservations(prev => [observation, ...prev]);
        setNewlyCreatedObsId(id);
        openCard(id);
      } catch (error) {
        console.error('Error creating observation:', error);
        showError('Failed to create observation', error);
        return false;
      }
    } else {
      const id = crypto.randomUUID();
      const observation: Observation = {
        id,
        projectId,
        content,
        order,
        createdAt: new Date(),
      };
      setObservations(prev => [observation, ...prev]);
      setNewlyCreatedObsId(id);
      openCard(id);
    }
    return true;
  };

  // The first criterion and strategy boxes are replaced once the step before them is saved.
  // If someone is already in one, carry them and their draft over to the new box.
  const openObsId = detailItem?.id;
  const firstHarmId = harms.find(h => openObsId && h.observationIds.includes(openObsId))?.id;
  const firstCriterionId = criteria.find(c => harms.some(h => h.id === c.harmId && openObsId && h.observationIds.includes(openObsId)))?.id;
  useEffect(() => {
    const move = (from: string, to: string, draftKey: string, newKey: string, setDrafts: typeof setCustomCriterionInputs) => {
      if (detailFocusedInput !== from) return;
      setDrafts(prev => ({ ...prev, [newKey]: prev[draftKey] || prev[newKey] || '', [draftKey]: '' }));
      const box = document.querySelector<HTMLTextAreaElement>(`[data-add-box="${to}"]`);
      // After the draft is in place, so the cursor lands at its end
      setTimeout(() => { box?.focus(); box?.setSelectionRange(box.value.length, box.value.length); });
    };
    const draftKey = `standalone-${openObsId}`;
    if (firstHarmId) move(`crit-${draftKey}`, `crit-${firstHarmId}`, draftKey, firstHarmId, setCustomCriterionInputs);
    if (firstCriterionId) move(`strat-${draftKey}`, `strat-${firstCriterionId}`, draftKey, firstCriterionId, setCustomStrategyInputs);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstHarmId, firstCriterionId]);

  // Tidy up whenever the open card changes or closes, whether by Done, Archive, Duplicate or Back
  useEffect(() => {
    if (!detailItem) setDetailFocusedInput(null);
    cancelCoaching();
    if (newlyCreatedObsId && detailItem?.id !== newlyCreatedObsId) {
      const obs = observations.find(o => o.id === newlyCreatedObsId);
      if (obs && !isWritten(obs) && !savingHarm.current[obs.id]) {
        if (db) {
          deleteObservation(newlyCreatedObsId).catch(e => console.error('Error deleting empty observation:', e));
        }
        setObservations(prev => prev.filter(o => o.id !== newlyCreatedObsId));
      }
      setNewlyCreatedObsId(null);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailItem]);

  // Branch: duplicate an observation's content into a new card, inserted after the source
  const handleAddObservationFromBranch = async (sourceObsId: string, content: string): Promise<string | null> => {
    const idx = observations.findIndex(o => o.id === sourceObsId);
    // Place the copy between the source and the next card
    const sourceOrder = orderOf(observations[idx]);
    const nextOrder = idx + 1 < observations.length ? orderOf(observations[idx + 1]) : sourceOrder + 1;
    const branchOrder = (sourceOrder + nextOrder) / 2;

    const insertAfter = (obs: Observation) => {
      setObservations(prev => {
        const next = [...prev];
        next.splice(next.findIndex(o => o.id === sourceObsId) + 1, 0, obs);
        return next;
      });
    };

    if (db) {
      try {
        const id = await createObservation(projectId, content, undefined, branchOrder);
        const observation: Observation = {
          id,
          projectId,
          content,
          order: branchOrder,
          createdAt: new Date(),
        };
        insertAfter(observation);
        return id;
      } catch (error) {
        console.error('Error branching observation:', error);
        showError('Failed to branch observation', error);
        return null;
      }
    } else {
      const id = crypto.randomUUID();
      const observation: Observation = {
        id,
        projectId,
        content,
        order: branchOrder,
        createdAt: new Date(),
      };
      insertAfter(observation);
      return id;
    }
  };

  const handleDeleteObservation = async (obsId: string) => {
    if (db) {
      try {
        await deleteObservation(obsId);
      } catch (error) {
        console.error('Error deleting observation:', error);
        return;
      }
    }
    setObservations(observations.filter(o => o.id !== obsId));
  };

  const handleDeleteHarm = async (harmId: string) => {
    if (db) {
      try {
        await deleteHarm(harmId);
      } catch (error) {
        console.error('Error deleting harm:', error);
        return;
      }
    }
    setHarms(harms.filter(h => h.id !== harmId));
  };

  const handleDeleteCriterion = async (criterionId: string) => {
    if (db) {
      try {
        await deleteCriterion(criterionId);
      } catch (error) {
        console.error('Error deleting criterion:', error);
        return;
      }
    }
    setCriteria(criteria.filter(c => c.id !== criterionId));
  };

  const handleDeleteStrategy = async (strategyId: string) => {
    if (db) {
      try {
        await deleteStrategy(strategyId);
      } catch (error) {
        console.error('Error deleting strategy:', error);
        return;
      }
    }
    setStrategies(strategies.filter(s => s.id !== strategyId));
  };

  const addSuggestedHarm = async (obsId: string, suggestionId: string) => {
    const suggestion = harmSuggestions.lists[obsId]?.items?.find(s => s.id === suggestionId);
    if (!suggestion || suggestion.selected) return;
    harmSuggestions.setSelected(obsId, suggestionId, true);
    const id = await addCustomHarmWithContent(obsId, suggestion.content);
    if (!id) harmSuggestions.setSelected(obsId, suggestionId, false);
  };

  const addCustomHarm = async (obsId: string): Promise<string | null> => {
    const content = customHarmInputs[obsId]?.trim();
    if (!content) return null;
    setCustomHarmInputs(prev => ({ ...prev, [obsId]: '' }));
    const id = await addCustomHarmWithContent(obsId, content);
    if (!id) setCustomHarmInputs(prev => ({ ...prev, [obsId]: content }));
    return id;
  };

  const addCriterion = (harmId: string, content: string): Promise<string | null> => {
    const saving = saveNewCriterion(harmId, content);
    savingCriterion.current[harmId] = saving;
    setSavingStep(true);
    return saving.finally(() => {
      setSavingStep(false);
      if (savingCriterion.current[harmId] === saving) delete savingCriterion.current[harmId];
    });
  };

  const saveNewCriterion = async (harmId: string, content: string): Promise<string | null> => {
    const blank = criteria.find(c => c.harmId === harmId && isBlank(c));
    if (blank) {
      if (content) handleSaveCriterionContent(blank.id, content);
      return blank.id;
    }
    let id: string = crypto.randomUUID();
    if (db) {
      try {
        id = await createCriterion(projectId, harmId, content);
      } catch (error) {
        console.error('Error creating criterion:', error);
        showError('Failed to save criterion', error);
        return null;
      }
    }
    setCriteria(prev => [...prev, { id, projectId, harmId, content }]);
    // Suggest a title once the insight has its first criterion
    if (content) maybeGenerateTitleSuggestions(harmId, content);
    return id;
  };

  const addSuggestedCriterion = async (harmId: string, suggestionId: string) => {
    const suggestion = criterionSuggestions.lists[harmId]?.items?.find(s => s.id === suggestionId);
    if (!suggestion || suggestion.selected) return;
    criterionSuggestions.setSelected(harmId, suggestionId, true);
    const id = await addCriterion(harmId, suggestion.content);
    if (!id) criterionSuggestions.setSelected(harmId, suggestionId, false);
  };

  const addCustomCriterion = async (harmId: string) => {
    const content = customCriterionInputs[harmId]?.trim();
    if (!content) return;
    setCustomCriterionInputs(prev => ({ ...prev, [harmId]: '' }));
    const id = await addCriterion(harmId, content);
    if (!id) setCustomCriterionInputs(prev => ({ ...prev, [harmId]: content }));
  };

  const addStrategy = async (criterionId: string, content: string, approach?: Strategy['approach']): Promise<string | null> => {
    let id: string = crypto.randomUUID();
    if (db) {
      try {
        id = await createStrategy(projectId, criterionId, content, approach);
      } catch (error) {
        console.error('Error creating strategy:', error);
        showError('Failed to save strategy', error);
        return null;
      }
    }
    setStrategies(prev => [...prev, { id, projectId, criterionId, content, approach }]);
    return id;
  };

  const addSuggestedStrategy = async (criterionId: string, suggestionId: string) => {
    const suggestion = strategySuggestions.lists[criterionId]?.items?.find(s => s.id === suggestionId);
    if (!suggestion || suggestion.selected) return;
    strategySuggestions.setSelected(criterionId, suggestionId, true);
    const id = await addStrategy(criterionId, suggestion.content, suggestion.approach);
    if (!id) strategySuggestions.setSelected(criterionId, suggestionId, false);
  };

  const addCustomStrategy = async (criterionId: string) => {
    const content = customStrategyInputs[criterionId]?.trim();
    if (!content) return;
    setCustomStrategyInputs(prev => ({ ...prev, [criterionId]: '' }));
    const id = await addStrategy(criterionId, asHowMightWe(content));
    if (!id) setCustomStrategyInputs(prev => ({ ...prev, [criterionId]: content }));
  };

  // Add a criterion when no harm exists yet — auto-creates a placeholder harm
  const addStandaloneCriterion = async (obsId: string) => {
    const content = customCriterionInputs[`standalone-${obsId}`]?.trim();
    if (!content) return;
    setCustomCriterionInputs(prev => ({ ...prev, [`standalone-${obsId}`]: '' }));

    // Auto-create harm first
    const harmId = await (savingHarm.current[obsId] ?? addCustomHarmWithContent(obsId, ''));
    if (!harmId) return;

    await addCriterion(harmId, content);
  };

  // Add a strategy when no criterion exists yet — auto-creates harm + criterion
  const addStandaloneStrategy = async (obsId: string) => {
    const content = customStrategyInputs[`standalone-${obsId}`]?.trim();
    if (!content) return;
    const finalContent = asHowMightWe(content);
    setCustomStrategyInputs(prev => ({ ...prev, [`standalone-${obsId}`]: '' }));

    // Auto-create harm
    let harmId: string | null = null;
    const obsHarms = harms.filter(h => h.observationIds.includes(obsId));
    if (obsHarms.length > 0) {
      harmId = obsHarms[0].id;
    } else {
      harmId = await (savingHarm.current[obsId] ?? addCustomHarmWithContent(obsId, ''));
    }
    if (!harmId) return;

    // Auto-create criterion
    let criterionId: string | null = null;
    const harmCriteria = criteria.filter(c => c.harmId === harmId);
    if (harmCriteria.length > 0) {
      criterionId = harmCriteria[0].id;
    } else {
      criterionId = await (savingCriterion.current[harmId] ?? addCriterion(harmId, ''));
    }
    if (!criterionId) return;

    await addStrategy(criterionId, finalContent);
  };

  // Helper: create a harm with specific content (used by standalone functions)
  // Saves still on their way, by observation (harms) or harm (criteria). A later step waits for
  // the one before it instead of creating a blank one.
  const savingHarm = useRef<Record<string, Promise<string | null>>>({});
  const savingCriterion = useRef<Record<string, Promise<string | null>>>({});
  const [savingStep, setSavingStep] = useState(false);

  const addCustomHarmWithContent = (obsId: string, content: string): Promise<string | null> => {
    const saving = saveNewHarm(obsId, content);
    savingHarm.current[obsId] = saving;
    setSavingStep(true);
    return saving.finally(() => {
      setSavingStep(false);
      if (savingHarm.current[obsId] === saving) delete savingHarm.current[obsId];
    });
  };

  const saveNewHarm = async (obsId: string, content: string): Promise<string | null> => {
    const blank = harms.find(h => h.observationIds.includes(obsId) && isBlank(h));
    if (blank) {
      if (content) handleSaveHarmContent(blank.id, content);
      return blank.id;
    }
    if (db) {
      try {
        const id = await createHarm(projectId, [obsId], content);
        setHarms(prev => [...prev, { id, projectId, observationIds: [obsId], content, createdAt: new Date() }]);
        return id;
      } catch (error) {
        console.error('Error creating harm:', error);
        showError('Failed to save harm', error);
        return null;
      }
    } else {
      const id = crypto.randomUUID();
      setHarms(prev => [...prev, { id, projectId, observationIds: [obsId], content, createdAt: new Date() }]);
      return id;
    }
  };

  // ============ TITLE GENERATION ============

  const maybeGenerateTitleSuggestions = useCallback(async (harmId: string, criterionContent: string) => {
    // Find the observation that owns this harm
    const harm = harms.find(h => h.id === harmId);
    if (!harm) return;
    const obs = observations.find(o => harm.observationIds.includes(o.id));
    if (!obs || obs.title) return; // Already has a title
    if (titleSuggestions[obs.id] || loadingTitleSuggestions[obs.id]) return; // Already loaded

    setLoadingTitleSuggestions(prev => ({ ...prev, [obs.id]: true }));
    try {
      const results = await fetchSuggestions('insightTitle', {
        observation: obs.content,
        harm: harm.content,
        criterion: criterionContent,
      });
      setTitleSuggestions(prev => ({ ...prev, [obs.id]: results.map(r => r.trim()).filter(Boolean) }));
    } catch (error) {
      console.error('Error generating title suggestions:', error);
    } finally {
      setLoadingTitleSuggestions(prev => ({ ...prev, [obs.id]: false }));
    }
  }, [harms, observations, titleSuggestions, loadingTitleSuggestions]);

  // Fetch title suggestions on focus (lazy loading by obsId)
  const handleTitleFocus = useCallback(async (obsId: string) => {
    if (titleSuggestions[obsId] || loadingTitleSuggestions[obsId]) return;
    const obs = observations.find(o => o.id === obsId);
    if (!obs || obs.title || !obs.content.trim()) return;

    const obsHarms = harms.filter(h => h.observationIds.includes(obsId));
    const topHarm = obsHarms[0];
    const topCrit = topHarm ? criteria.find(c => c.harmId === topHarm.id) : undefined;

    setTitleSuggestionsFailed(prev => ({ ...prev, [obsId]: false }));
    setLoadingTitleSuggestions(prev => ({ ...prev, [obsId]: true }));
    try {
      const results = await fetchSuggestions('insightTitle', {
        observation: obs.content,
        harm: topHarm?.content || '',
        criterion: topCrit?.content || '',
      });
      setTitleSuggestions(prev => ({ ...prev, [obsId]: results.map(r => r.trim()).filter(Boolean) }));
    } catch (error) {
      console.error('Error generating title suggestions:', error);
      setTitleSuggestionsFailed(prev => ({ ...prev, [obsId]: true }));
    } finally {
      setLoadingTitleSuggestions(prev => ({ ...prev, [obsId]: false }));
    }
  }, [titleSuggestions, loadingTitleSuggestions, observations, harms, criteria]);

  // ============ HELPERS ============

  const getHarmsForObservation = (obsId: string) => harms.filter(h => h.observationIds.includes(obsId));
  const getCriteriaForHarm = (harmId: string) => criteria.filter(c => c.harmId === harmId);
  const getStrategiesForCriterion = (criterionId: string) => strategies.filter(s => s.criterionId === criterionId);

  // Skipping a step saves a blank harm or criterion to hang the later step on.
  // Blank ones are never shown, counted or copied, and get filled in when that step is written.
  const isBlank = (item: { content: string }) => !item.content.trim();

  // Hides observations that were started but never written, unless work is attached to them
  const isWritten = (obs: Observation) => !isBlank(obs) || harms.some(h => h.observationIds.includes(obs.id));
  const boardObservations = observations.filter(o => !o.archived && isWritten(o));

  // Everything reachable from the board: leaves out archived cards and leftovers of deleted items
  const boardHarms = harms.filter(h => boardObservations.some(o => h.observationIds.includes(o.id)));
  const boardCriteria = criteria.filter(c => boardHarms.some(h => h.id === c.harmId));
  const boardStrategies = strategies.filter(s => boardCriteria.some(c => c.id === s.criterionId));
  const writtenHarms = boardHarms.filter(h => !isBlank(h));
  const writtenCriteria = boardCriteria.filter(c => !isBlank(c));
  const getObservationForHarm = (harm: Harm) => observations.find(o => harm.observationIds.includes(o.id));

  // Throws if it couldn't be saved, so the dialog can stay open and say so
  const handleSaveProjectContext = async (context: string) => {
    if (db) await updateProject(projectId, { context });
    setProjectContext(context);
    // Suggestions made with the old background no longer fit
    harmSuggestions.invalidateAll();
    criterionSuggestions.invalidateAll();
    strategySuggestions.invalidateAll();
  };

  const handleSaveProjectName = async () => {
    setIsEditingName(false);
    if (db) {
      try { await updateProject(projectId, { name: projectName }); }
      catch (error) { console.error('Error updating project name:', error); }
    }
  };

  const handleToggleArchive = async () => {
    const newArchived = !isArchived;
    setIsArchived(newArchived);
    if (db) {
      try { await updateProject(projectId, { archived: newArchived }); }
      catch (error) { console.error('Error updating archive status:', error); setIsArchived(!newArchived); }
    }
  };

  const handleArchiveObservation = async (obsId: string) => {
    setObservations(prev => prev.map(o => o.id === obsId ? { ...o, archived: true } : o));
    closeCard();
    setToastMessage('Insight archived');
    setTimeout(() => setToastMessage(null), 3000);
    if (db) {
      try { await updateObservation(obsId, { archived: true }); }
      catch (error) { console.error('Error archiving:', error); setObservations(prev => prev.map(o => o.id === obsId ? { ...o, archived: false } : o)); }
    }
  };

  const handleUnarchiveObservation = async (obsId: string) => {
    setObservations(prev => prev.map(o => o.id === obsId ? { ...o, archived: false } : o));
    if (db) {
      try { await updateObservation(obsId, { archived: false }); }
      catch (error) { console.error('Error unarchiving:', error); setObservations(prev => prev.map(o => o.id === obsId ? { ...o, archived: true } : o)); }
    }
  };

  const handlePasteObservations = async () => {
    const lines = pasteText.split('\n').map(l => l.trim()).filter(Boolean);
    if (lines.length === 0) return;
    setPasteLoading(true);
    try {
      const newObs: Observation[] = [];
      const lastOrder = observations.length > 0 ? Math.max(...observations.map(orderOf)) : Date.now();
      for (const [i, line] of lines.entries()) {
        const order = lastOrder + 1 + i;
        if (db) {
          const id = await createObservation(projectId, line, undefined, order);
          newObs.push({ id, projectId, content: line, order, createdAt: new Date() });
        } else {
          const id = crypto.randomUUID();
          newObs.push({ id, projectId, content: line, order, createdAt: new Date() });
        }
      }
      setObservations(prev => [...prev, ...newObs]);
      setPasteText('');
      setPasteModalOpen(false);
    } catch (error) {
      console.error('Error pasting observations:', error);
      showError('Failed to paste observations', error);
    } finally {
      setPasteLoading(false);
    }
  };

  const handleSaveObservationTitle = async (obsId: string, title: string) => {
    setObservations(prev => prev.map(o => o.id === obsId ? { ...o, title } : o));
    // If title was cleared, invalidate cached suggestions so they regenerate on next focus
    if (!title.trim()) {
      setTitleSuggestions(prev => {
        const next = { ...prev };
        delete next[obsId];
        return next;
      });
    }
    if (db) {
      updateObservation(obsId, { title }).catch(e => console.error('Failed to save title:', e));
    }
  };

  const handleSaveObservationContent = async (obsId: string, content: string) => {
    setObservations(prev => prev.map(o => o.id === obsId ? { ...o, content } : o));
    // Suggestions based on the old wording no longer fit
    harmSuggestions.invalidate(obsId);
    harms.filter(h => h.observationIds.includes(obsId)).forEach(h => criterionSuggestions.invalidate(h.id));
    if (db) {
      updateObservation(obsId, { content }).catch(e => console.error('Failed to save observation:', e));
    }
  };

  const handleSaveObservationContentWithCoaching = async (obsId: string, content: string) => {
    handleSaveObservationContent(obsId, content);
    handleObservationCoaching(content);
  };

  const handleSaveHarmContent = async (harmId: string, content: string) => {
    setHarms(prev => prev.map(h => h.id === harmId ? { ...h, content } : h));
    criterionSuggestions.invalidate(harmId);
    criteria.filter(c => c.harmId === harmId).forEach(c => strategySuggestions.invalidate(c.id));
    if (db) {
      updateHarm(harmId, { content }).catch(e => console.error('Failed to save harm:', e));
    }
  };

  const handleSaveCriterionContent = async (criterionId: string, content: string) => {
    setCriteria(prev => prev.map(c => c.id === criterionId ? { ...c, content } : c));
    strategySuggestions.invalidate(criterionId);
    if (db) {
      updateCriterion(criterionId, { content }).catch(e => console.error('Failed to save criterion:', e));
    }
  };

  const handleSaveStrategyContent = async (strategyId: string, content: string) => {
    setStrategies(prev => prev.map(s => s.id === strategyId ? { ...s, content } : s));
    if (db) {
      updateStrategy(strategyId, { content }).catch(e => console.error('Failed to save strategy:', e));
    }
  };

  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopyFeedback(label);
    setTimeout(() => setCopyFeedback(null), 2000);
  };

  const handleCopyAll = () => {
    let text = `# ${projectName}\n\n`;
    if (boardObservations.length > 0) {
      text += `## Observations\n`;
      boardObservations.forEach((obs, i) => {
        text += `${i + 1}. ${obs.title ? `**${obs.title}**: ` : ''}${obs.content}\n`;
      });
      text += `\n`;
    }
    if (writtenHarms.length > 0) {
      text += `## Harms\n`;
      writtenHarms.forEach((harm, i) => {
        const obs = getObservationForHarm(harm);
        text += `${i + 1}. ${harm.content}\n`;
        if (obs) text += `   From: "${obs.content.slice(0, 50)}..."\n`;
      });
      text += `\n`;
    }
    if (writtenCriteria.length > 0) {
      text += `## Criteria\n`;
      writtenCriteria.forEach((crit, i) => { text += `${i + 1}. ${crit.content}\n`; });
      text += `\n`;
    }
    if (boardStrategies.length > 0) {
      text += `## Strategies (How Might We)\n`;
      boardStrategies.forEach((strat, i) => {
        text += `${i + 1}. ${strat.content}${strat.approach ? ` (${strat.approach})` : ''}\n`;
      });
    }
    copyToClipboard(text, 'Copied all');
  };

  const handleCopyMatrix = () => {
    const rows: string[][] = [['Observation', 'Harm', 'Solution Criteria', 'Strategy']];
    for (const obs of boardObservations) {
      const obsHarms = getHarmsForObservation(obs.id);
      if (obsHarms.length === 0) {
        rows.push([obs.content, '', '', '']);
        continue;
      }
      for (const harm of obsHarms) {
        const harmCriteria = getCriteriaForHarm(harm.id);
        if (harmCriteria.length === 0) {
          rows.push([obs.content, harm.content, '', '']);
          continue;
        }
        for (const crit of harmCriteria) {
          const critStrategies = getStrategiesForCriterion(crit.id);
          if (critStrategies.length === 0) {
            rows.push([obs.content, harm.content, crit.content, '']);
            continue;
          }
          for (const strat of critStrategies) {
            rows.push([obs.content, harm.content, crit.content, strat.content]);
          }
        }
      }
    }

    const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const headerRow = rows[0].map(c => `<th style="border:1px solid #ccc;padding:6px;background:#f5f5f5;font-weight:bold;text-align:left">${escape(c)}</th>`).join('');
    const bodyRows = rows.slice(1).map(row =>
      '<tr>' + row.map(c => `<td style="border:1px solid #ccc;padding:6px;vertical-align:top">${escape(c)}</td>`).join('') + '</tr>'
    ).join('');
    const html = `<table style="border-collapse:collapse"><thead><tr>${headerRow}</tr></thead><tbody>${bodyRows}</tbody></table>`;
    const plain = rows.map(row => row.join('\t')).join('\n');

    navigator.clipboard.write([
      new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([plain], { type: 'text/plain' }),
      })
    ]);
    setCopyFeedback('Copied matrix');
    setTimeout(() => setCopyFeedback(null), 2000);
  };

  const handleCopyType = (type: 'observations' | 'harms' | 'criteria' | 'strategies') => {
    let items: string[] = [];
    switch (type) {
      case 'observations':
        items = boardObservations.map(o => o.title ? `${o.title}: ${o.content}` : o.content);
        break;
      case 'harms':
        items = writtenHarms.map(h => h.content);
        break;
      case 'criteria':
        items = writtenCriteria.map(c => c.content);
        break;
      case 'strategies':
        items = boardStrategies.map(s => s.content);
        break;
    }
    copyToClipboard(items.join('\n'), `Copied ${type}`);
  };

  // ============ DRAG AND DROP ============

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = observations.findIndex(o => o.id === active.id);
    const newIndex = observations.findIndex(o => o.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = arrayMove(observations, oldIndex, newIndex).map((obs, i) => ({ ...obs, order: i }));
    setObservations(reordered);

    // Persist new order to Firestore (fire-and-forget)
    if (db) {
      const updates = reordered.map(({ id, order }) => ({ id, order }));
      updateObservationOrder(updates).catch(e =>
        console.error('Failed to persist observation order:', e)
      );
    }
  };

  // ============ RENDER ============

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Header projectName="Loading..." />
        <div className="flex items-center justify-center min-h-[50vh]">
          <div className="animate-pulse text-muted-foreground">Loading project...</div>
        </div>
      </div>
    );
  }

  // Look up the observation for the detail panel
  const detailObs = detailItem ? observations.find(o => o.id === detailItem.id) : null;

  return (
    <div className="min-h-screen bg-background">
      <Header projectName={projectName} onProjectClick={detailItem ? closeCard : undefined} />

      <main className="max-w-screen-xl mx-auto p-6">
        {/* Error Banner */}
        {errorMessage && (
          <div className="mb-4 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm flex items-center justify-between">
            <span>{errorMessage}</span>
            <button onClick={() => setErrorMessage(null)} className="text-red-500 hover:text-red-700 ml-4 shrink-0">
              <XIcon />
            </button>
          </div>
        )}
        {toastMessage && (
          <div className="mb-4 px-4 py-3 rounded-lg bg-muted border text-sm flex items-center justify-between">
            <span>{toastMessage}</span>
            <button onClick={() => setToastMessage(null)} className="text-muted-foreground hover:text-foreground ml-4 shrink-0">
              <XIcon />
            </button>
          </div>
        )}

        {detailItem && detailObs ? (
          /* ============ DETAIL PANEL — 4-COLUMN CHAIN VIEW ============ */
          <div className="w-full">
            {/* Insight title + actions */}
            <div className="mb-6">
              <div className="flex items-center justify-between">
                <InsightTitle
                  title={detailObs.title}
                  onSave={(title) => handleSaveObservationTitle(detailObs.id, title)}
                  onFocus={() => handleTitleFocus(detailObs.id)}
                  className="text-2xl"
                />
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={async () => {
                      const id = await handleAddObservationFromBranch(detailObs.id, detailObs.content);
                      if (id) {
                        openCard(id);
                      }
                    }}
                    className="gap-1 text-muted-foreground"
                  >
                    <DuplicateIcon /> Duplicate
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleArchiveObservation(detailObs.id)}
                    className="gap-1 text-muted-foreground"
                  >
                    <ArchiveIcon /> Archive
                  </Button>
                  <Button
                    variant="default"
                    size="sm"
                    onClick={closeCard}
                  >
                    Done
                  </Button>
                </div>
              </div>

              {/* Title suggestions */}
              {!detailObs.title && titleSuggestionsFailed[detailObs.id] && !titleSuggestions[detailObs.id] && !loadingTitleSuggestions[detailObs.id] && (
                <p className="mt-2 text-xs text-muted-foreground">Couldn&apos;t suggest a title right now. You can still type your own.</p>
              )}
              {!detailObs.title && (titleSuggestions[detailObs.id] || loadingTitleSuggestions[detailObs.id]) && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {loadingTitleSuggestions[detailObs.id] ? (
                    <p className="text-xs text-muted-foreground animate-pulse">Generating title suggestions...</p>
                  ) : (
                    <>
                      <span className="text-xs text-muted-foreground">Suggested titles:</span>
                      {titleSuggestions[detailObs.id]?.map((title, i) => (
                        <button
                          key={i}
                          onClick={() => {
                            handleSaveObservationTitle(detailObs.id, title);
                            setTitleSuggestions(prev => {
                              const next = { ...prev };
                              delete next[detailObs.id];
                              return next;
                            });
                          }}
                          className="text-xs px-2 py-1 rounded-md border border-border bg-muted/50 hover:bg-muted text-foreground transition-colors cursor-pointer"
                        >
                          {title}
                        </button>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* 4-column grid */}
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">

              {/* Column 1: Observation (blue) */}
              <div className="space-y-3">
                <ColumnHeader label="Observation" color="blue" />
                <ContentBlock
                  content={detailObs.content}
                  color="blue"
                  onSave={(c) => handleSaveObservationContentWithCoaching(detailObs.id, c)}
                  startEditing={!!newlyCreatedObsId && newlyCreatedObsId === detailObs.id && !detailObs.content}
                  placeholder="What did you see?"
                />
                {coachingOpen ? (
                  <FeedbackPanel notes={coaching ? [{ text: coaching.text }] : []} loading={loadingCoaching} failed={coachingFailed} onHide={() => setCoachingOpen(false)} />
                ) : detailObs.content.trim() && (
                  <FeedbackLink onClick={() => showCoaching(detailObs.content)} />
                )}
              </div>

              {/* Column 2: Harms (orange) — multiple per observation */}
              <div className="space-y-3">
                <ColumnHeader label="Harm or Opportunity" color="orange" />
                <ColumnFeedback
                  key={`harms-${detailObs.id}`}
                  type="harmFeedback"
                  observation={detailObs.content}
                  items={getHarmsForObservation(detailObs.id).filter(h => !isBlank(h)).map(h => ({ id: h.id, text: h.content }))}
                >

                {/* All existing harms */}
                {getHarmsForObservation(detailObs.id).filter(h => !isBlank(h)).map((harm) => (
                  <WithNote key={harm.id} id={harm.id}>
                    <ContentBlock
                      content={harm.content}
                      color="orange"
                      onDelete={() => handleDeleteHarm(harm.id)}
                      onSave={(c) => handleSaveHarmContent(harm.id, c)}
                      placeholder="What harm or opportunity do you see?"
                    />
                  </WithNote>
                ))}

                {/* Always show add-harm input */}
                <AddBox
                  color="orange"
                  placeholder="What harm or opportunity do you see?"
                  value={customHarmInputs[detailObs.id] || ''}
                  onChange={(v) => setCustomHarmInputs(prev => ({ ...prev, [detailObs.id]: v }))}
                  onSubmit={() => addCustomHarm(detailObs.id)}
                  focusKey={`harm-${detailObs.id}`}
                  onFocus={() => { loadHarmSuggestions(detailObs.id); setDetailFocusedInput(`harm-${detailObs.id}`); }}
                  onLeave={leaveBox}
                />

                {/* Suggestion panel — only when input is focused */}
                {detailFocusedInput === `harm-${detailObs.id}` && (
                  <CoachingArea>
                    <SuggestionPanel
                      list={harmSuggestions.lists[detailObs.id]}
                      onAdd={(sid) => addSuggestedHarm(detailObs.id, sid)}
                      onGenerateMore={() => harmSuggestions.more(detailObs.id, fetchHarms(detailObs.id))}
                    />
                  </CoachingArea>
                )}
                </ColumnFeedback>
              </div>

              {/* Column 3: Solution Criteria (green) — grouped by harm */}
              <div className="space-y-3">
                <ColumnHeader label="Solution Criteria" color="green" />
                <ColumnFeedback
                  key={`criteria-${detailObs.id}`}
                  type="criterionFeedback"
                  items={getHarmsForObservation(detailObs.id).flatMap(h =>
                    getCriteriaForHarm(h.id).filter(c => !isBlank(c)).map(c => ({ id: c.id, text: c.content, harm: h.content }))
                  )}
                >
                {(() => {
                  const obsHarms = getHarmsForObservation(detailObs.id);

                  return (
                    <>
                      {obsHarms.map((harm, i) => {
                        const harmCriteria = getCriteriaForHarm(harm.id);
                        return (
                          <div key={harm.id} className={`space-y-2 ${i > 0 ? 'pt-3' : ''}`}>
                            {/* Which harm these criteria belong to. Hidden if the only harm was skipped */}
                            {(obsHarms.length > 1 || !isBlank(harm)) && (
                              <LinkLabel content={harm.content} color="orange" blank="(no harm or opportunity yet)" />
                            )}

                            {/* Existing criteria for this harm */}
                            {harmCriteria.filter(c => !isBlank(c)).map((crit) => (
                              <WithNote key={crit.id} id={crit.id}>
                                <ContentBlock
                                  content={crit.content}
                                  color="green"
                                  onDelete={() => handleDeleteCriterion(crit.id)}
                                  onSave={(c) => handleSaveCriterionContent(crit.id, c)}
                                />
                              </WithNote>
                            ))}

                            {/* Add criterion input for this harm */}
                            <AddBox
                              color="green"
                              placeholder="The solution should..."
                              value={customCriterionInputs[harm.id] || ''}
                              onChange={(v) => setCustomCriterionInputs(prev => ({ ...prev, [harm.id]: v }))}
                              onSubmit={() => addCustomCriterion(harm.id)}
                              focusKey={`crit-${harm.id}`}
                              onFocus={() => { loadCriterionSuggestions(harm.id); setDetailFocusedInput(`crit-${harm.id}`); }}
                              onLeave={leaveBox}
                            />

                            {/* Suggestion panel — only when input is focused */}
                            {detailFocusedInput === `crit-${harm.id}` && (
                              <CoachingArea>
                                <SuggestionPanel
                                  list={criterionSuggestions.lists[harm.id]}
                                  onAdd={(sid) => addSuggestedCriterion(harm.id, sid)}
                                  onGenerateMore={() => criterionSuggestions.more(harm.id, fetchCriteria(harm.id))}
                                />
                              </CoachingArea>
                            )}
                          </div>
                        );
                      })}

                      {/* Standalone criterion input when no harms exist */}
                      {obsHarms.length === 0 && (
                        <div className="space-y-2">
                          <AddBox
                            color="green"
                            placeholder="The solution should..."
                            value={customCriterionInputs[`standalone-${detailObs.id}`] || ''}
                            onChange={(v) => setCustomCriterionInputs(prev => ({ ...prev, [`standalone-${detailObs.id}`]: v }))}
                            onSubmit={() => addStandaloneCriterion(detailObs.id)}
                            focusKey={`crit-standalone-${detailObs.id}`}
                            onFocus={() => setDetailFocusedInput(`crit-standalone-${detailObs.id}`)}
                            onLeave={leaveBox}
                          />
                          {detailFocusedInput === `crit-standalone-${detailObs.id}` && (
                            <p className="text-xs text-muted-foreground">{savingStep ? 'Saving...' : 'Add a harm or opportunity first to get suggestions.'}</p>
                          )}
                        </div>
                      )}
                    </>
                  );
                })()}
                </ColumnFeedback>
              </div>

              {/* Column 4: Strategies (purple) — grouped by harm → criterion */}
              <div className="space-y-3">
                <ColumnHeader label="Strategies" color="purple" />
                <ColumnFeedback
                  key={`strategies-${detailObs.id}`}
                  type="strategyFeedback"
                  items={getHarmsForObservation(detailObs.id).flatMap(h =>
                    getCriteriaForHarm(h.id).flatMap(c =>
                      getStrategiesForCriterion(c.id).map(s => ({ id: s.id, text: s.content, harm: h.content, criterion: c.content }))
                    )
                  )}
                >
                {(() => {
                  const obsHarms = getHarmsForObservation(detailObs.id);
                  const allCriteria = obsHarms.flatMap(h => getCriteriaForHarm(h.id));
                  const harmsWithCriteria = obsHarms.filter(h => getCriteriaForHarm(h.id).length > 0);

                  return (
                    <>
                      {/* Existing strategies grouped by harm → criterion */}
                      {harmsWithCriteria.map((harm, i) => {
                        const harmCriteria = getCriteriaForHarm(harm.id);
                        return (
                          <div key={harm.id} className={`space-y-2 ${i > 0 ? 'pt-3' : ''}`}>
                            {/* Harm label when multiple harms have criteria */}
                            {harmsWithCriteria.length > 1 && (
                              <LinkLabel content={harm.content} color="orange" blank="(no harm or opportunity yet)" />
                            )}

                            {harmCriteria.map((crit, j) => {
                              const critStrategies = getStrategiesForCriterion(crit.id);
                              return (
                                <div key={crit.id} className={`space-y-2 ${j > 0 ? 'pt-3' : ''}`}>
                                  {/* Which criterion these strategies belong to. Hidden if the only criterion was skipped */}
                                  {(allCriteria.length > 1 || !isBlank(crit)) && (
                                    <LinkLabel content={crit.content} color="green" blank="(no criterion yet)" />
                                  )}

                                  {critStrategies.map((strat) => (
                                    <WithNote key={strat.id} id={strat.id}>
                                      <ContentBlock
                                        content={strat.content}
                                        color="purple"
                                        onDelete={() => handleDeleteStrategy(strat.id)}
                                        onSave={(c) => handleSaveStrategyContent(strat.id, c)}
                                        suffix={strat.approach ? (
                                          <span className="text-xs text-purple-400 ml-1">({strat.approach})</span>
                                        ) : undefined}
                                      />
                                    </WithNote>
                                  ))}

                                  <AddBox
                                    color="purple"
                                    placeholder="How might we...?"
                                    value={customStrategyInputs[crit.id] || ''}
                                    onChange={(v) => setCustomStrategyInputs(prev => ({ ...prev, [crit.id]: v }))}
                                    onSubmit={() => addCustomStrategy(crit.id)}
                                    focusKey={`strat-${crit.id}`}
                                    onFocus={() => { loadStrategySuggestions(crit.id); setDetailFocusedInput(`strat-${crit.id}`); }}
                                    onLeave={leaveBox}
                                  />

                                  {/* Suggestion panel — only when input is focused */}
                                  {detailFocusedInput === `strat-${crit.id}` && (
                                    <CoachingArea>
                                      <SuggestionPanel
                                        list={strategySuggestions.lists[crit.id]}
                                        onAdd={(sid) => addSuggestedStrategy(crit.id, sid)}
                                        onGenerateMore={() => strategySuggestions.more(crit.id, fetchStrategies(crit.id))}
                                      />
                                    </CoachingArea>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}

                      {/* Standalone strategy input when no criteria exist */}
                      {allCriteria.length === 0 && (
                        <div className="space-y-2">
                          <AddBox
                            color="purple"
                            placeholder="How might we...?"
                            value={customStrategyInputs[`standalone-${detailObs.id}`] || ''}
                            onChange={(v) => setCustomStrategyInputs(prev => ({ ...prev, [`standalone-${detailObs.id}`]: v }))}
                            onSubmit={() => addStandaloneStrategy(detailObs.id)}
                            focusKey={`strat-standalone-${detailObs.id}`}
                            onFocus={() => setDetailFocusedInput(`strat-standalone-${detailObs.id}`)}
                            onLeave={leaveBox}
                          />
                          {detailFocusedInput === `strat-standalone-${detailObs.id}` && (
                            <p className="text-xs text-muted-foreground">{savingStep ? 'Saving...' : 'Add a criterion first to get suggestions.'}</p>
                          )}
                        </div>
                      )}
                    </>
                  );
                })()}
                </ColumnFeedback>
              </div>

            </div>
          </div>
        ) : (
          /* ============ CARD GRID VIEW ============ */
          <>
            {/* Project Header */}
            <div className="flex items-start justify-between gap-4 mb-6">
              <div className="min-w-0">
                {isEditingName ? (
                  <Input
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    onBlur={handleSaveProjectName}
                    onKeyDown={(e) => e.key === 'Enter' && handleSaveProjectName()}
                    className="text-2xl font-semibold h-auto py-1 px-2 w-auto"
                    autoFocus
                  />
                ) : (
                  <h1
                    className="text-2xl font-semibold text-foreground cursor-pointer hover:text-muted-foreground transition-colors"
                    onClick={() => setIsEditingName(true)}
                  >
                    {projectName}
                  </h1>
                )}
                <ProjectContext context={projectContext} onSave={handleSaveProjectContext} />
                {isArchived && (
                  <span className="text-xs bg-muted text-muted-foreground px-2 py-1 rounded mt-2 inline-block">Archived</span>
                )}
              </div>
              <div className="flex shrink-0 gap-2 items-center">
                <span className="text-xs text-muted-foreground hidden sm:inline">
                  {boardObservations.length} obs &middot; {writtenHarms.length} harms &middot; {writtenCriteria.length} criteria &middot; {boardStrategies.length} strategies
                </span>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" className="gap-2">
                      {copyFeedback || 'Copy'}
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={handleCopyAll}>
                      Copy All
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={handleCopyMatrix}>
                      Copy as Matrix
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => handleCopyType('observations')} disabled={boardObservations.length === 0}>
                      Copy Observations
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleCopyType('harms')} disabled={writtenHarms.length === 0}>
                      Copy Harms
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleCopyType('criteria')} disabled={writtenCriteria.length === 0}>
                      Copy Criteria
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleCopyType('strategies')} disabled={boardStrategies.length === 0}>
                      Copy Strategies
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="sm" className="text-muted-foreground">
                      <SettingsIcon />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="end"
                    onCloseAutoFocus={(e) => {
                      // Closing the menu normally returns focus to the gear; send it to the paste box instead
                      if (pasteInputRef.current) {
                        e.preventDefault();
                        pasteInputRef.current.focus();
                      }
                    }}
                  >
                    <DropdownMenuItem onClick={() => setPasteModalOpen(true)}>
                      Paste Observations
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => setArchivedDialogOpen(true)}
                      disabled={observations.filter(o => o.archived).length === 0}
                    >
                      Archived Insights ({observations.filter(o => o.archived).length})
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={handleToggleArchive}>
                      {isArchived ? 'Unarchive' : 'Archive'}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>

            {/* Paste Observations Modal */}
            {pasteModalOpen && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={() => setPasteModalOpen(false)}>
                <div className="bg-background rounded-lg border shadow-lg p-6 w-full max-w-lg mx-4 space-y-4" onClick={e => e.stopPropagation()}>
                  <h3 className="text-lg font-semibold">Paste Observations</h3>
                  <p className="text-sm text-muted-foreground">
                    Paste a list of observations, one per line. Each line becomes a new card.
                  </p>
                  <Textarea
                    ref={pasteInputRef}
                    value={pasteText}
                    onChange={e => setPasteText(e.target.value)}
                    placeholder={"Observation one\nObservation two\nObservation three"}
                    className="min-h-[200px]"
                    autoFocus
                  />
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">
                      {pasteText.split('\n').filter(l => l.trim()).length} observations
                    </span>
                    <div className="flex gap-2">
                      <Button variant="ghost" size="sm" onClick={() => setPasteModalOpen(false)}>
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        onClick={handlePasteObservations}
                        disabled={pasteLoading || !pasteText.trim()}
                      >
                        {pasteLoading ? 'Adding...' : 'Add All'}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Archived Insights Modal */}
            {archivedDialogOpen && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={() => setArchivedDialogOpen(false)}>
                <div className="bg-background rounded-lg border shadow-lg p-6 w-full max-w-lg mx-4 space-y-4" onClick={e => e.stopPropagation()}>
                  <h3 className="text-lg font-semibold">Archived Insights</h3>
                  {observations.filter(o => o.archived).length === 0 ? (
                    <p className="text-sm text-muted-foreground py-4 text-center">No archived insights</p>
                  ) : (
                    <div className="space-y-2 max-h-96 overflow-y-auto">
                      {observations.filter(o => o.archived).map(obs => (
                        <div key={obs.id} className="flex items-center justify-between p-3 rounded-md border bg-muted/50">
                          <div className="flex-1 min-w-0 mr-3">
                            {obs.title && <p className="text-sm font-medium truncate">{obs.title}</p>}
                            <p className="text-sm text-muted-foreground truncate">{obs.content}</p>
                          </div>
                          <Button variant="outline" size="sm" onClick={() => handleUnarchiveObservation(obs.id)}>
                            Unarchive
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="flex justify-end">
                    <Button variant="ghost" onClick={() => setArchivedDialogOpen(false)}>Close</Button>
                  </div>
                </div>
              </div>
            )}

            {/* Card Grid */}
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={boardObservations.map(o => o.id)} strategy={rectSortingStrategy}>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 items-start">
                  {/* New Insight Card — pinned to upper-left, NOT sortable */}
                  <NewInsightCard onAdd={handleAddObservations} onOpen={handleCreateAndOpenDetail} />

                  {/* Existing insight cards — skip empty observations */}
                  {boardObservations.map((obs) => (
                    <SortableCard
                      key={obs.id}
                      obs={obs}
                      obsHarms={getHarmsForObservation(obs.id)}
                      getCriteriaForHarm={getCriteriaForHarm}
                      getStrategiesForCriterion={getStrategiesForCriterion}
                      inlineAdd={inlineAdd}
                      setInlineAdd={setInlineAdd}
                      openCard={openCard}
                      handleAddObservationFromBranch={handleAddObservationFromBranch}
                      onSaveTitle={handleSaveObservationTitle}
                      steps={{
                        harm: { drafts: customHarmInputs, setDrafts: setCustomHarmInputs, add: addCustomHarm },
                        criterion: { drafts: customCriterionInputs, setDrafts: setCustomCriterionInputs, add: addCustomCriterion },
                        strategy: { drafts: customStrategyInputs, setDrafts: setCustomStrategyInputs, add: addCustomStrategy },
                      }}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          </>
        )}
      </main>
    </div>
  );
}

// ============ SUB-COMPONENTS ============

// Sortable card wrapper — uses dnd-kit's useSortable hook for drag-and-drop
// Feedback on the newest box of a board card, on request. Unlike in the full view, it's always
// about one item, so the note and its links share one box.
function CardFeedback({ type, observation, item }: {
  type: 'observationCoaching' | 'harmFeedback' | 'criterionFeedback' | 'strategyFeedback';
  observation: string;
  item: FeedbackItem;
}) {
  const [feedback, setFeedback] = useState<{ basis: string; loading: boolean; failed: boolean; notes: FeedbackNote[] } | null>(null);
  const [open, setOpen] = useState(false);
  const described = describeItems([item]);
  const basis = `${observation}\n${described}`;
  const outdated = feedback?.basis !== basis;

  const load = async () => {
    setOpen(true);
    setFeedback({ basis, loading: true, failed: false, notes: [] });
    // Ignores the answer if newer feedback was asked for in the meantime
    const finish = (notes: FeedbackNote[]) =>
      setFeedback(prev => (prev?.basis === basis ? { basis, loading: false, failed: notes.length === 0, notes } : prev));
    try {
      if (type === 'observationCoaching') {
        finish([{ text: parseCoaching(await fetchSuggestions(type, { observation: observation.trim() })).text }]);
      } else {
        finish(parseNotes(await fetchSuggestions(type, { observation: type === 'harmFeedback' ? observation : undefined, items: described }), [item]));
      }
    } catch (error) {
      console.error('Error fetching feedback:', error);
      finish([]);
    }
  };

  if (!open || !feedback) {
    return <FeedbackLink onClick={() => (feedback && !outdated && !feedback.failed ? setOpen(true) : load())} />;
  }
  return (
    <FeedbackPanel
      notes={feedback.notes}
      loading={feedback.loading}
      failed={feedback.failed}
      onHide={() => setOpen(false)}
      onRefresh={outdated || feedback.failed ? load : undefined}
    />
  );
}

type StepType = 'harm' | 'criterion' | 'strategy';

const INLINE_STEPS = {
  harm: {
    placeholder: 'What harm or opportunity do you see?',
    box: 'bg-orange-50 border-orange-100 shadow-[inset_0_0_8px_rgba(249,115,22,0.25)]',
    text: 'text-orange-900 placeholder:text-orange-300',
  },
  criterion: {
    placeholder: 'The solution should...',
    box: 'bg-green-50 border-green-100 shadow-[inset_0_0_8px_rgba(34,197,94,0.25)]',
    text: 'text-green-900 placeholder:text-green-300',
  },
  strategy: {
    placeholder: 'How might we...?',
    box: 'bg-purple-50 border-purple-100 shadow-[inset_0_0_8px_rgba(168,85,247,0.25)]',
    text: 'text-purple-900 placeholder:text-purple-300',
  },
};

function SortableCard({
  obs,
  obsHarms,
  getCriteriaForHarm,
  getStrategiesForCriterion,
  inlineAdd,
  setInlineAdd,
  openCard,
  handleAddObservationFromBranch,
  onSaveTitle,
  steps,
}: {
  obs: Observation;
  obsHarms: Harm[];
  getCriteriaForHarm: (harmId: string) => Criterion[];
  getStrategiesForCriterion: (criterionId: string) => Strategy[];
  inlineAdd: { parentId: string; type: StepType } | null;
  setInlineAdd: React.Dispatch<React.SetStateAction<{ parentId: string; type: StepType } | null>>;
  openCard: (id: string) => void;
  handleAddObservationFromBranch: (sourceObsId: string, content: string) => Promise<string | null>;
  onSaveTitle: (obsId: string, title: string) => void;
  // Drafts are kept by the id of the item the new one belongs to
  steps: Record<StepType, {
    drafts: Record<string, string>;
    setDrafts: React.Dispatch<React.SetStateAction<Record<string, string>>>;
    add: (parentId: string) => Promise<unknown>;
  }>;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: obs.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 50 : undefined,
  };

  const openDetail = () => openCard(obs.id);

  // The first step this card is still missing, and the item it belongs to
  const nextStep = ((): { type: StepType; parentId: string } | null => {
    const topHarm = obsHarms[0];
    if (!topHarm?.content) return { type: 'harm', parentId: obs.id };
    const topCrit = getCriteriaForHarm(topHarm.id)[0];
    if (!topCrit?.content) return { type: 'criterion', parentId: topHarm.id };
    if (getStrategiesForCriterion(topCrit.id).length === 0) return { type: 'strategy', parentId: topCrit.id };
    return null;
  })();

  // The furthest box on the card that has something in it, which is the one feedback is about
  const newest = (() => {
    const harm = obsHarms[0];
    const criterion = harm && getCriteriaForHarm(harm.id)[0];
    const strategy = criterion && getStrategiesForCriterion(criterion.id)[0];
    if (strategy?.content.trim()) return { type: 'strategyFeedback' as const, item: { id: strategy.id, text: strategy.content, harm: harm.content, criterion: criterion.content } };
    if (criterion?.content.trim()) return { type: 'criterionFeedback' as const, item: { id: criterion.id, text: criterion.content, harm: harm.content } };
    if (harm?.content.trim()) return { type: 'harmFeedback' as const, item: { id: harm.id, text: harm.content } };
    if (obs.content.trim()) return { type: 'observationCoaching' as const, item: { id: obs.id, text: obs.content } };
    return null;
  })();

  const adding = nextStep && inlineAdd?.parentId === obs.id && inlineAdd.type === nextStep.type ? nextStep : null;
  const cancelAdd = () => {
    if (adding) steps[adding.type].setDrafts(prev => ({ ...prev, [adding.parentId]: '' }));
    setInlineAdd(null);
  };

  // Clicking anywhere on the card opens it, except its own buttons and inputs,
  // or when the click ends a text selection
  const handleCardClick = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button, input, textarea')) return;
    if (window.getSelection()?.toString()) return;
    openDetail();
  };

  return (
    <Card
      ref={setNodeRef}
      style={style}
      onClick={handleCardClick}
      className={`group/card cursor-pointer hover:border-foreground/30 transition-colors ${isDragging ? 'shadow-lg' : ''}`}
      data-item-id={obs.id}
    >
      <CardContent className="pt-4 pb-4 space-y-3">
        {/* Title + drag handle + expand */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1 min-w-0 flex-1">
            {/* Drag handle */}
            <button
              {...attributes}
              {...listeners}
              className="cursor-grab active:cursor-grabbing text-muted-foreground/40 hover:text-muted-foreground transition-colors shrink-0 p-1 touch-none"
              title="Drag to reorder"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                <circle cx="9" cy="6" r="1.5" /><circle cx="15" cy="6" r="1.5" />
                <circle cx="9" cy="12" r="1.5" /><circle cx="15" cy="12" r="1.5" />
                <circle cx="9" cy="18" r="1.5" /><circle cx="15" cy="18" r="1.5" />
              </svg>
            </button>
            <InsightTitle title={obs.title} onSave={(title) => onSaveTitle(obs.id, title)} />
          </div>
          <button
            onClick={openDetail}
            className="text-muted-foreground hover:text-foreground transition-colors shrink-0 p-1"
            title="Expand"
          >
            <ExpandIcon />
          </button>
        </div>

        {/* Observation */}
        <ContentBlock content={obs.content || '[no observation]'} color="blue" />

        {/* Top harm only, with stack indicator */}
        {obsHarms.length > 0 && (() => {
          const topHarm = obsHarms[0];
          const harmCriteria = getCriteriaForHarm(topHarm.id);
          const topCrit = harmCriteria[0];
          const critStrategies = topCrit ? getStrategiesForCriterion(topCrit.id) : [];
          const topStrat = critStrategies[0];

          return (
            <>
              {topHarm.content && (
                <StackedBlock count={obsHarms.length} color="orange">
                  <ContentBlock
                    content={topHarm.content}
                    color="orange"
                  />
                </StackedBlock>
              )}

              {topCrit?.content && (
                <StackedBlock count={harmCriteria.length} color="green">
                  <ContentBlock
                    content={topCrit.content}
                    color="green"
                  />
                </StackedBlock>
              )}

              {topStrat && (
                <StackedBlock count={critStrategies.length} color="purple">
                  <ContentBlock
                    content={topStrat.content}
                    color="purple"
                    suffix={topStrat.approach ? (
                      <span className="text-xs text-purple-400 ml-1">({topStrat.approach})</span>
                    ) : undefined}
                  />
                </StackedBlock>
              )}
            </>
          );
        })()}

        {newest && <CardFeedback key={newest.item.id} type={newest.type} observation={obs.content} item={newest.item} />}

        {/* Type the next step right on the card */}
        {adding && (
          <div className="space-y-1">
            <div className={`px-3 py-2 rounded-md border transition-shadow ${INLINE_STEPS[adding.type].box}`}>
              <Textarea
                key={adding.type}
                autoFocus
                placeholder={INLINE_STEPS[adding.type].placeholder}
                value={steps[adding.type].drafts[adding.parentId] || ''}
                onChange={(e) => {
                  const { value } = e.target;
                  steps[adding.type].setDrafts(prev => ({ ...prev, [adding.parentId]: value }));
                }}
                onKeyDown={async (e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    await steps[adding.type].add(adding.parentId);
                    // Another card's box may have been opened while this was saving
                    setInlineAdd(prev => prev?.parentId === obs.id ? null : prev);
                  } else if (e.key === 'Escape') {
                    cancelAdd();
                  }
                }}
                onBlur={(e) => {
                  // Clicking away adds what was typed. Switching windows keeps the draft
                  if (document.activeElement === e.currentTarget) return;
                  steps[adding.type].add(adding.parentId);
                  setInlineAdd(null);
                }}
                className={`text-sm field-sizing-content min-h-[2rem] resize-none bg-transparent border-0 p-0 focus-visible:ring-0 shadow-none ${INLINE_STEPS[adding.type].text}`}
              />
            </div>
            <p className="text-xs text-muted-foreground">Enter to add · Esc to cancel</p>
          </div>
        )}

        {/* Context-aware next-step button + duplicate */}
        <div className="flex gap-2">
          {nextStep && (
            <button
              // Keeps the box from losing focus first, which would add the text instead of cancelling
              onMouseDown={(e) => { if (adding) e.preventDefault(); }}
              onClick={() => adding ? cancelAdd() : setInlineAdd({ parentId: obs.id, type: nextStep.type })}
              className="flex-1 flex items-center justify-center gap-1 py-2 rounded-md border border-dashed border-border text-muted-foreground hover:text-foreground hover:border-foreground/20 transition-colors text-xs"
            >
              {adding ? <span>cancel</span> : <><PlusIcon /> <span>add {nextStep.type}</span></>}
            </button>
          )}
          {/* Duplicate card */}
          <button
            onClick={async () => {
              const id = await handleAddObservationFromBranch(obs.id, obs.content);
              if (id) setInlineAdd({ parentId: id, type: 'harm' });
            }}
            className="flex items-center justify-center gap-1 py-2 px-3 rounded-md border border-dashed border-border text-muted-foreground hover:text-foreground hover:border-foreground/20 transition-colors text-xs"
            title="Duplicate card"
          >
            <DuplicateIcon />
          </button>
        </div>
      </CardContent>
    </Card>
  );
}

function InsightTitle({ title, onSave, onFocus, className }: { title?: string; onSave: (title: string) => void; onFocus?: () => void; className?: string }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(title || '');
  const sizeClass = className || 'text-sm';

  useEffect(() => { setValue(title || ''); }, [title]);

  if (editing) {
    return (
      <Input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => { setEditing(false); if (value.trim() !== (title || '')) onSave(value.trim()); }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { setEditing(false); onSave(value.trim()); }
          if (e.key === 'Escape') { setEditing(false); setValue(title || ''); }
        }}
        placeholder="Add title..."
        autoFocus
        className={`${sizeClass} font-medium h-auto py-0.5 px-1 w-auto`}
      />
    );
  }

  return (
    <button
      onClick={() => { setEditing(true); onFocus?.(); }}
      className={`${sizeClass} font-medium text-left truncate ${title ? 'text-foreground' : 'text-muted-foreground'} hover:text-muted-foreground transition-colors`}
    >
      {title || '[add title]'}
    </button>
  );
}

function SuggestionPanel({
  list,
  onAdd,
  onGenerateMore,
}: {
  list?: SuggestionList;
  onAdd: (suggestionId: string) => void;
  onGenerateMore: () => void;
}) {
  const visible = (list?.items ?? []).filter(s => !s.selected).slice(0, VISIBLE_SUGGESTIONS);

  return (
    // Keeps focus in the input while clicking here, so the panel stays open
    <div className="space-y-2" onMouseDown={(e) => e.preventDefault()}>
      {list?.loading && (
        <p className="text-xs text-muted-foreground animate-pulse">Generating...</p>
      )}
      {!list?.loading && visible.map((suggestion) => (
        <div
          key={suggestion.id}
          onClick={() => onAdd(suggestion.id)}
          className="p-2 rounded-md cursor-pointer transition-colors hover:opacity-80 text-sm"
          style={{ backgroundColor: 'rgb(255, 251, 235)' }}
        >
          {suggestion.content}
          {suggestion.approach && (
            <span className="text-xs text-muted-foreground ml-1">({suggestion.approach})</span>
          )}
        </div>
      ))}
      {list?.failed && (
        <p className="text-xs text-amber-800">Couldn&apos;t get suggestions right now. You can still write your own.</p>
      )}
      {!list?.loading && (list?.items || list?.failed) && (
        <button
          onClick={onGenerateMore}
          className="text-xs text-muted-foreground/60 hover:text-muted-foreground transition-colors"
        >
          {list.failed ? '↻ try again' : '↻ more suggestions'}
        </button>
      )}
      {!list?.loading && !list?.items && !list?.failed && (
        <p className="text-xs text-muted-foreground">Fill in the step before this one to get suggestions.</p>
      )}
    </div>
  );
}

export default function ProjectPage() {
  return (
    <ProtectedRoute>
      <ProjectContent />
    </ProtectedRoute>
  );
}
