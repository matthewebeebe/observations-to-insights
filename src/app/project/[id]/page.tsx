'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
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
import { defaultPrompts, getPrompts } from '@/lib/prompts';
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

// Types for AI suggestions
interface HarmSuggestion {
  id: string;
  content: string;
  selected: boolean;
}

interface CriterionSuggestion {
  id: string;
  content: string;
  selected: boolean;
}

interface StrategySuggestion {
  id: string;
  content: string;
  type: 'confront' | 'avoid' | 'minimize';
  selected: boolean;
}

// Detail panel item type
interface DetailItem {
  type: 'observation' | 'harm' | 'criterion';
  id: string;
}

// Where a card sits on the board. Must match the sort in getObservations.
function orderOf(obs: Observation): number {
  return obs.order ?? obs.createdAt.getTime();
}

// API call to generate suggestions
async function fetchSuggestions(
  type: 'harms' | 'criteria' | 'strategies' | 'observationCoaching' | 'insightTitle',
  context: { observations?: string; observation?: string; harm?: string; criterion?: string }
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
    if (onSave && trimmed !== content) {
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
            className={`opacity-0 group-hover/block:opacity-100 transition-opacity ${deleteColors[color]} shrink-0`}
          >
            <XIcon size={12} />
          </button>
        )}
      </div>
    </div>
  );
}

// Stacked block wrapper — shows layered paper effect when count > 1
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

function ProjectContent() {
  const params = useParams();
  const projectId = params.id as string;

  const [loading, setLoading] = useState(true);
  const [projectName, setProjectName] = useState('Untitled Project');
  const [isEditingName, setIsEditingName] = useState(false);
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

  // Observation coaching state
  const [coachingText, setCoachingText] = useState<string | null>(null);
  const [loadingCoaching, setLoadingCoaching] = useState(false);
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
          setIsArchived(project.archived);
        }
        setObservations(obs);
        setHarms(hrms);
        setCriteria(crits);
        setStrategies(strats);
      } catch (error) {
        console.error('Error loading project:', error);
      } finally {
        setLoading(false);
      }
    }

    loadProjectData();
  }, [projectId]);

  // AI suggestions state (keyed by parent ID)
  const [harmSuggestions, setHarmSuggestions] = useState<Record<string, HarmSuggestion[]>>({});
  const [criterionSuggestions, setCriterionSuggestions] = useState<Record<string, CriterionSuggestion[]>>({});
  const [strategySuggestions, setStrategySuggestions] = useState<Record<string, StrategySuggestion[]>>({});
  const [titleSuggestions, setTitleSuggestions] = useState<Record<string, string[]>>({});

  // Loading states for suggestions
  const [loadingHarmSuggestions, setLoadingHarmSuggestions] = useState<Record<string, boolean>>({});
  const [loadingCriterionSuggestions, setLoadingCriterionSuggestions] = useState<Record<string, boolean>>({});
  const [loadingStrategySuggestions, setLoadingStrategySuggestions] = useState<Record<string, boolean>>({});
  const [loadingTitleSuggestions, setLoadingTitleSuggestions] = useState<Record<string, boolean>>({});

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
  const [inlineAdd, setInlineAdd] = useState<{ parentId: string; type: 'harm' | 'criterion' | 'strategy' } | null>(null);

  // Detail view: track which input is focused so we only show suggestions when relevant
  const [detailFocusedInput, setDetailFocusedInput] = useState<string | null>(null);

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
    setCoachingText(null);
    setLoadingCoaching(false);
  }, []);

  const handleObservationCoaching = useCallback((text: string) => {
    setCoachingText(null);

    if (coachingTimerRef.current) {
      clearTimeout(coachingTimerRef.current);
    }
    if (coachingAbortRef.current) {
      coachingAbortRef.current.abort();
    }

    if (!text.trim() || text.trim().length < 10) {
      setLoadingCoaching(false);
      return;
    }

    coachingTimerRef.current = setTimeout(async () => {
      const abortController = new AbortController();
      coachingAbortRef.current = abortController;
      setLoadingCoaching(true);
      try {
        const results = await fetchSuggestions('observationCoaching', { observation: text.trim() });
        if (abortController.signal.aborted) return;
        const coaching = results[0] || '';
        if (coaching && coaching !== 'GOOD') {
          setCoachingText(coaching);
        } else {
          setCoachingText(null);
        }
      } catch (error) {
        if (abortController.signal.aborted) return;
        console.error('Error fetching coaching:', error);
      } finally {
        if (!abortController.signal.aborted) {
          setLoadingCoaching(false);
        }
      }
    }, 2000);
  }, []);

  // Cleanup coaching timer
  useEffect(() => {
    return () => {
      if (coachingTimerRef.current) clearTimeout(coachingTimerRef.current);
    };
  }, []);

  // Fetch harm suggestions on focus (lazy loading)
  const handleHarmInputFocus = useCallback(async (obsId: string) => {
    if (!harmSuggestions[obsId] && !loadingHarmSuggestions[obsId]) {
      const obs = observations.find(o => o.id === obsId);
      if (!obs || !obs.content.trim()) return;
      setLoadingHarmSuggestions(prev => ({ ...prev, [obsId]: true }));
      try {
        const suggestions = await fetchSuggestions('harms', { observations: obs.content });
        setHarmSuggestions(prev => ({
          ...prev,
          [obsId]: suggestions.map(content => ({
            id: crypto.randomUUID(),
            content,
            selected: false,
          })),
        }));
      } catch (error) {
        console.error('Error fetching harm suggestions:', error);
        setHarmSuggestions(prev => ({ ...prev, [obsId]: [] }));
      } finally {
        setLoadingHarmSuggestions(prev => ({ ...prev, [obsId]: false }));
      }
    }
  }, [harmSuggestions, loadingHarmSuggestions, observations]);

  // Fetch criterion suggestions on focus
  const handleCriterionInputFocus = useCallback(async (harmId: string) => {
    if (!criterionSuggestions[harmId] && !loadingCriterionSuggestions[harmId]) {
      const harm = harms.find(h => h.id === harmId);
      if (!harm) return;
      setLoadingCriterionSuggestions(prev => ({ ...prev, [harmId]: true }));
      try {
        const obsContent = observations
          .filter(o => harm.observationIds.includes(o.id))
          .map(o => o.content)
          .join('\n');
        const suggestions = await fetchSuggestions('criteria', {
          harm: harm.content,
          observations: obsContent,
        });
        setCriterionSuggestions(prev => ({
          ...prev,
          [harmId]: suggestions.map(content => ({
            id: crypto.randomUUID(),
            content,
            selected: false,
          })),
        }));
      } catch (error) {
        console.error('Error fetching criterion suggestions:', error);
        setCriterionSuggestions(prev => ({ ...prev, [harmId]: [] }));
      } finally {
        setLoadingCriterionSuggestions(prev => ({ ...prev, [harmId]: false }));
      }
    }
  }, [criterionSuggestions, loadingCriterionSuggestions, harms, observations]);

  // Fetch strategy suggestions on focus
  const handleStrategyInputFocus = useCallback(async (criterionId: string) => {
    if (!strategySuggestions[criterionId] && !loadingStrategySuggestions[criterionId]) {
      const crit = criteria.find(c => c.id === criterionId);
      if (!crit) return;
      setLoadingStrategySuggestions(prev => ({ ...prev, [criterionId]: true }));
      try {
        const harm = harms.find(h => h.id === crit.harmId);
        const suggestions = await fetchSuggestions('strategies', {
          criterion: crit.content,
          harm: harm?.content || '',
        });
        setStrategySuggestions(prev => ({
          ...prev,
          [criterionId]: suggestions.map(content => ({
            id: crypto.randomUUID(),
            content,
            type: 'confront' as const,
            selected: false,
          })),
        }));
      } catch (error) {
        console.error('Error fetching strategy suggestions:', error);
        setStrategySuggestions(prev => ({ ...prev, [criterionId]: [] }));
      } finally {
        setLoadingStrategySuggestions(prev => ({ ...prev, [criterionId]: false }));
      }
    }
  }, [strategySuggestions, loadingStrategySuggestions, criteria, harms]);

  // Auto-load suggestions when detail panel opens
  useEffect(() => {
    if (detailItem) {
      handleHarmInputFocus(detailItem.id);
      // Also preload criterion/strategy suggestions for existing harms/criteria
      const obsHarms = harms.filter(h => h.observationIds.includes(detailItem.id));
      obsHarms.forEach(harm => {
        handleCriterionInputFocus(harm.id);
        const harmCrit = criteria.filter(c => c.harmId === harm.id);
        harmCrit.forEach(crit => {
          handleStrategyInputFocus(crit.id);
        });
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailItem]);

  // ============ CRUD OPERATIONS ============

  const handleCreateAndOpenDetail = async () => {
    const content = '';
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
        setDetailItem({ type: 'observation', id });
      } catch (error) {
        console.error('Error creating observation:', error);
        showError('Failed to create observation', error);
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
      setDetailItem({ type: 'observation', id });
    }
  };

  const handleDoneFromDetail = async () => {
    if (newlyCreatedObsId) {
      const obs = observations.find(o => o.id === newlyCreatedObsId);
      if (obs && !obs.content.trim()) {
        // Delete empty observation on Done
        if (db) {
          try { await deleteObservation(newlyCreatedObsId); } catch (e) { console.error('Error deleting empty observation:', e); }
        }
        setObservations(prev => prev.filter(o => o.id !== newlyCreatedObsId));
      }
    }
    setNewlyCreatedObsId(null);
    setDetailFocusedInput(null);
    cancelCoaching();
    setDetailItem(null);
  };

  // Cleanup empty observations when navigating away from a newly created one
  useEffect(() => {
    if (detailItem && newlyCreatedObsId && detailItem.id !== newlyCreatedObsId) {
      const obs = observations.find(o => o.id === newlyCreatedObsId);
      if (obs && !obs.content.trim()) {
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

  const toggleHarmSuggestion = async (obsId: string, suggestionId: string) => {
    const suggestions = harmSuggestions[obsId];
    const suggestion = suggestions?.find(s => s.id === suggestionId);
    if (!suggestion) return;

    if (suggestion.selected) {
      const harmToRemove = harms.find(h => h.content === suggestion.content && h.observationIds.includes(obsId));
      if (harmToRemove && db) {
        try { await deleteHarm(harmToRemove.id); } catch (error) { console.error('Error deleting harm:', error); }
      }
      setHarms(harms.filter(h => !(h.content === suggestion.content && h.observationIds.includes(obsId))));
      setHarmSuggestions(prev => ({
        ...prev,
        [obsId]: prev[obsId].map(s => s.id === suggestionId ? { ...s, selected: false } : s)
      }));
    } else {
      if (db) {
        try {
          const id = await createHarm(projectId, [obsId], suggestion.content);
          setHarms([...harms, { id, projectId, observationIds: [obsId], content: suggestion.content, createdAt: new Date() }]);
        } catch (error) { console.error('Error creating harm:', error); return; }
      } else {
        setHarms([...harms, { id: crypto.randomUUID(), projectId, observationIds: [obsId], content: suggestion.content, createdAt: new Date() }]);
      }
      setHarmSuggestions(prev => ({
        ...prev,
        [obsId]: prev[obsId].map(s => s.id === suggestionId ? { ...s, selected: true } : s)
      }));
    }
  };

  const addCustomHarm = async (obsId: string): Promise<string | null> => {
    const content = customHarmInputs[obsId]?.trim();
    if (!content) return null;
    setCustomHarmInputs(prev => ({ ...prev, [obsId]: '' }));

    if (db) {
      try {
        const id = await createHarm(projectId, [obsId], content);
        setHarms([...harms, { id, projectId, observationIds: [obsId], content, createdAt: new Date() }]);
        return id;
      } catch (error) {
        console.error('Error creating harm:', error);
        showError('Failed to save harm', error);
        setCustomHarmInputs(prev => ({ ...prev, [obsId]: content }));
        return null;
      }
    } else {
      const id = crypto.randomUUID();
      setHarms([...harms, { id, projectId, observationIds: [obsId], content, createdAt: new Date() }]);
      return id;
    }
  };

  const generateMoreHarmSuggestions = async (obsId: string) => {
    const obs = observations.find(o => o.id === obsId);
    if (!obs || loadingHarmSuggestions[obsId]) return;
    setLoadingHarmSuggestions(prev => ({ ...prev, [obsId]: true }));
    try {
      const suggestions = await fetchSuggestions('harms', { observations: obs.content });
      setHarmSuggestions(prev => ({
        ...prev,
        [obsId]: [...(prev[obsId] || []), ...suggestions.map(content => ({ id: crypto.randomUUID(), content, selected: false }))]
      }));
    } catch (error) { console.error('Error generating more harm suggestions:', error); }
    finally { setLoadingHarmSuggestions(prev => ({ ...prev, [obsId]: false })); }
  };

  const toggleCriterionSuggestion = async (harmId: string, suggestionId: string) => {
    const suggestions = criterionSuggestions[harmId];
    const suggestion = suggestions?.find(s => s.id === suggestionId);
    if (!suggestion) return;

    if (suggestion.selected) {
      const critToRemove = criteria.find(c => c.content === suggestion.content && c.harmId === harmId);
      if (critToRemove && db) {
        try { await deleteCriterion(critToRemove.id); } catch (error) { console.error('Error deleting criterion:', error); }
      }
      setCriteria(criteria.filter(c => !(c.content === suggestion.content && c.harmId === harmId)));
      setCriterionSuggestions(prev => ({
        ...prev,
        [harmId]: prev[harmId].map(s => s.id === suggestionId ? { ...s, selected: false } : s)
      }));
    } else {
      if (db) {
        try {
          const id = await createCriterion(projectId, harmId, suggestion.content);
          setCriteria([...criteria, { id, projectId, harmId, content: suggestion.content }]);
          // Auto-generate title when first criterion is added
          maybeGenerateTitleSuggestions(harmId, suggestion.content);
        } catch (error) { console.error('Error creating criterion:', error); return; }
      } else {
        setCriteria([...criteria, { id: crypto.randomUUID(), harmId, content: suggestion.content }]);
      }
      setCriterionSuggestions(prev => ({
        ...prev,
        [harmId]: prev[harmId].map(s => s.id === suggestionId ? { ...s, selected: true } : s)
      }));
    }
  };

  const addCustomCriterion = async (harmId: string): Promise<string | null> => {
    const content = customCriterionInputs[harmId]?.trim();
    if (!content) return null;
    setCustomCriterionInputs(prev => ({ ...prev, [harmId]: '' }));

    if (db) {
      try {
        const id = await createCriterion(projectId, harmId, content);
        setCriteria([...criteria, { id, projectId, harmId, content }]);
        maybeGenerateTitleSuggestions(harmId, content);
        return id;
      } catch (error) {
        console.error('Error creating criterion:', error);
        showError('Failed to save criterion', error);
        setCustomCriterionInputs(prev => ({ ...prev, [harmId]: content }));
        return null;
      }
    } else {
      const id = crypto.randomUUID();
      setCriteria([...criteria, { id, harmId, content }]);
      return id;
    }
  };

  const generateMoreCriterionSuggestions = async (harmId: string) => {
    const harm = harms.find(h => h.id === harmId);
    if (!harm || loadingCriterionSuggestions[harmId]) return;
    setLoadingCriterionSuggestions(prev => ({ ...prev, [harmId]: true }));
    try {
      const obsContent = observations.filter(o => harm.observationIds.includes(o.id)).map(o => o.content).join('\n');
      const suggestions = await fetchSuggestions('criteria', { harm: harm.content, observations: obsContent });
      setCriterionSuggestions(prev => ({
        ...prev,
        [harmId]: [...(prev[harmId] || []), ...suggestions.map(content => ({ id: crypto.randomUUID(), content, selected: false }))]
      }));
    } catch (error) { console.error('Error generating more criterion suggestions:', error); }
    finally { setLoadingCriterionSuggestions(prev => ({ ...prev, [harmId]: false })); }
  };

  const toggleStrategySuggestion = async (criterionId: string, suggestionId: string) => {
    const suggestions = strategySuggestions[criterionId];
    const suggestion = suggestions?.find(s => s.id === suggestionId);
    if (!suggestion) return;

    if (suggestion.selected) {
      const stratToRemove = strategies.find(s => s.content === suggestion.content && s.criterionId === criterionId);
      if (stratToRemove && db) {
        try { await deleteStrategy(stratToRemove.id); } catch (error) { console.error('Error deleting strategy:', error); }
      }
      setStrategies(strategies.filter(s => !(s.content === suggestion.content && s.criterionId === criterionId)));
      setStrategySuggestions(prev => ({
        ...prev,
        [criterionId]: prev[criterionId].map(s => s.id === suggestionId ? { ...s, selected: false } : s)
      }));
    } else {
      if (db) {
        try {
          const id = await createStrategy(projectId, criterionId, suggestion.content, suggestion.type);
          setStrategies([...strategies, { id, projectId, criterionId, content: suggestion.content, strategyType: suggestion.type }]);
        } catch (error) { console.error('Error creating strategy:', error); return; }
      } else {
        setStrategies([...strategies, { id: crypto.randomUUID(), criterionId, content: suggestion.content, strategyType: suggestion.type }]);
      }
      setStrategySuggestions(prev => ({
        ...prev,
        [criterionId]: prev[criterionId].map(s => s.id === suggestionId ? { ...s, selected: true } : s)
      }));
    }
  };

  const addCustomStrategy = async (criterionId: string) => {
    const content = customStrategyInputs[criterionId]?.trim();
    if (!content) return;
    const finalContent = content.startsWith('HMW') ? content : `HMW ${content}`;
    setCustomStrategyInputs(prev => ({ ...prev, [criterionId]: '' }));

    if (db) {
      try {
        const id = await createStrategy(projectId, criterionId, finalContent);
        setStrategies([...strategies, { id, projectId, criterionId, content: finalContent }]);
      } catch (error) {
        console.error('Error creating strategy:', error);
        showError('Failed to save strategy', error);
        setCustomStrategyInputs(prev => ({ ...prev, [criterionId]: content }));
      }
    } else {
      setStrategies([...strategies, { id: crypto.randomUUID(), criterionId, content: finalContent }]);
    }
  };

  // Add a criterion when no harm exists yet — auto-creates a placeholder harm
  const addStandaloneCriterion = async (obsId: string) => {
    const content = customCriterionInputs[`standalone-${obsId}`]?.trim();
    if (!content) return;
    setCustomCriterionInputs(prev => ({ ...prev, [`standalone-${obsId}`]: '' }));

    // Auto-create harm first
    const harmId = await addCustomHarmWithContent(obsId, '');
    if (!harmId) return;

    if (db) {
      try {
        const id = await createCriterion(projectId, harmId, content);
        setCriteria(prev => [...prev, { id, projectId, harmId, content }]);
      } catch (error) {
        console.error('Error creating criterion:', error);
        showError('Failed to save criterion', error);
      }
    } else {
      setCriteria(prev => [...prev, { id: crypto.randomUUID(), harmId, content }]);
    }
  };

  // Add a strategy when no criterion exists yet — auto-creates harm + criterion
  const addStandaloneStrategy = async (obsId: string) => {
    const content = customStrategyInputs[`standalone-${obsId}`]?.trim();
    if (!content) return;
    const finalContent = content.startsWith('HMW') ? content : `HMW ${content}`;
    setCustomStrategyInputs(prev => ({ ...prev, [`standalone-${obsId}`]: '' }));

    // Auto-create harm
    let harmId: string | null = null;
    const obsHarms = harms.filter(h => h.observationIds.includes(obsId));
    if (obsHarms.length > 0) {
      harmId = obsHarms[0].id;
    } else {
      harmId = await addCustomHarmWithContent(obsId, '');
    }
    if (!harmId) return;

    // Auto-create criterion
    let criterionId: string | null = null;
    const harmCriteria = criteria.filter(c => c.harmId === harmId);
    if (harmCriteria.length > 0) {
      criterionId = harmCriteria[0].id;
    } else {
      if (db) {
        try {
          const id = await createCriterion(projectId, harmId, '');
          setCriteria(prev => [...prev, { id, projectId, harmId: harmId!, content: '' }]);
          criterionId = id;
        } catch (error) {
          console.error('Error creating criterion:', error);
          return;
        }
      } else {
        criterionId = crypto.randomUUID();
        setCriteria(prev => [...prev, { id: criterionId!, harmId: harmId!, content: '' }]);
      }
    }
    if (!criterionId) return;

    if (db) {
      try {
        const id = await createStrategy(projectId, criterionId, finalContent);
        setStrategies(prev => [...prev, { id, projectId, criterionId: criterionId!, content: finalContent }]);
      } catch (error) {
        console.error('Error creating strategy:', error);
        showError('Failed to save strategy', error);
      }
    } else {
      setStrategies(prev => [...prev, { id: crypto.randomUUID(), criterionId: criterionId!, content: finalContent }]);
    }
  };

  // Helper: create a harm with specific content (used by standalone functions)
  const addCustomHarmWithContent = async (obsId: string, content: string): Promise<string | null> => {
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

  const generateMoreStrategySuggestions = async (criterionId: string) => {
    const crit = criteria.find(c => c.id === criterionId);
    if (!crit || loadingStrategySuggestions[criterionId]) return;
    setLoadingStrategySuggestions(prev => ({ ...prev, [criterionId]: true }));
    try {
      const harm = harms.find(h => h.id === crit.harmId);
      const suggestions = await fetchSuggestions('strategies', { criterion: crit.content, harm: harm?.content || '' });
      setStrategySuggestions(prev => ({
        ...prev,
        [criterionId]: [...(prev[criterionId] || []), ...suggestions.map(content => ({ id: crypto.randomUUID(), content, type: 'confront' as const, selected: false }))]
      }));
    } catch (error) { console.error('Error generating more strategy suggestions:', error); }
    finally { setLoadingStrategySuggestions(prev => ({ ...prev, [criterionId]: false })); }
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
    } finally {
      setLoadingTitleSuggestions(prev => ({ ...prev, [obsId]: false }));
    }
  }, [titleSuggestions, loadingTitleSuggestions, observations, harms, criteria]);

  // ============ HELPERS ============

  const getHarmsForObservation = (obsId: string) => harms.filter(h => h.observationIds.includes(obsId));
  const getCriteriaForHarm = (harmId: string) => criteria.filter(c => c.harmId === harmId);
  const getStrategiesForCriterion = (criterionId: string) => strategies.filter(s => s.criterionId === criterionId);
  const getObservationForHarm = (harm: Harm) => observations.find(o => harm.observationIds.includes(o.id));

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
    setDetailItem(null);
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
    // Invalidate cached harm suggestions so they'll re-fetch with updated content
    setHarmSuggestions(prev => {
      const next = { ...prev };
      delete next[obsId];
      return next;
    });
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
    if (db) {
      updateHarm(harmId, { content }).catch(e => console.error('Failed to save harm:', e));
    }
  };

  const handleSaveCriterionContent = async (criterionId: string, content: string) => {
    setCriteria(prev => prev.map(c => c.id === criterionId ? { ...c, content } : c));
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
    if (observations.length > 0) {
      text += `## Observations\n`;
      observations.forEach((obs, i) => {
        text += `${i + 1}. ${obs.title ? `**${obs.title}**: ` : ''}${obs.content}\n`;
      });
      text += `\n`;
    }
    if (harms.length > 0) {
      text += `## Harms\n`;
      harms.forEach((harm, i) => {
        const obs = getObservationForHarm(harm);
        text += `${i + 1}. ${harm.content}\n`;
        if (obs) text += `   From: "${obs.content.slice(0, 50)}..."\n`;
      });
      text += `\n`;
    }
    if (criteria.length > 0) {
      text += `## Criteria\n`;
      criteria.forEach((crit, i) => { text += `${i + 1}. ${crit.content}\n`; });
      text += `\n`;
    }
    if (strategies.length > 0) {
      text += `## Strategies (How Might We)\n`;
      strategies.forEach((strat, i) => {
        text += `${i + 1}. ${strat.content}${strat.strategyType ? ` (${strat.strategyType})` : ''}\n`;
      });
    }
    copyToClipboard(text, 'Copied all');
  };

  const handleCopyMatrix = () => {
    const rows: string[][] = [['Observation', 'Harm', 'Solution Criteria', 'Strategy']];
    for (const obs of observations) {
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
        items = observations.map(o => o.title ? `${o.title}: ${o.content}` : o.content);
        break;
      case 'harms':
        items = harms.map(h => h.content);
        break;
      case 'criteria':
        items = criteria.map(c => c.content);
        break;
      case 'strategies':
        items = strategies.map(s => s.content);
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
      <Header projectName={projectName} />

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
                        setNewlyCreatedObsId(null);
                        setDetailItem({ type: 'observation', id });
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
                    onClick={() => handleDoneFromDetail()}
                  >
                    Done
                  </Button>
                </div>
              </div>

              {/* Title suggestions */}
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
                {(coachingText || loadingCoaching) && (
                  <CoachingArea>
                    {loadingCoaching ? (
                      <p className="text-xs text-muted-foreground animate-pulse">Thinking...</p>
                    ) : coachingText ? (
                      <p className="text-xs text-amber-800">{coachingText}</p>
                    ) : null}
                  </CoachingArea>
                )}
              </div>

              {/* Column 2: Harms (orange) — multiple per observation */}
              <div className="space-y-3">
                <ColumnHeader label="Harm or Opportunity" color="orange" />

                {/* All existing harms */}
                {getHarmsForObservation(detailObs.id).map((harm) => (
                  <ContentBlock
                    key={harm.id}
                    content={harm.content}
                    color="orange"
                    onDelete={() => handleDeleteHarm(harm.id)}
                    onSave={(c) => handleSaveHarmContent(harm.id, c)}
                    placeholder="What harm or opportunity do you see?"
                  />
                ))}

                {/* Always show add-harm input */}
                <div className="space-y-1">
                  <div className="px-3 py-2 rounded-md border bg-orange-50 border-orange-100 shadow-[inset_0_0_8px_rgba(249,115,22,0.25)] transition-shadow">
                    <Textarea
                      placeholder="What harm or opportunity do you see?"
                      value={customHarmInputs[detailObs.id] || ''}
                      onChange={(e) => setCustomHarmInputs(prev => ({ ...prev, [detailObs.id]: e.target.value }))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          addCustomHarm(detailObs.id);
                          setCustomHarmInputs(prev => ({ ...prev, [detailObs.id]: '' }));
                        } else if (e.key === 'Escape') {
                          setCustomHarmInputs(prev => ({ ...prev, [detailObs.id]: '' }));
                          (e.target as HTMLTextAreaElement).blur();
                        }
                      }}
                      onFocus={() => { handleHarmInputFocus(detailObs.id); setDetailFocusedInput(`harm-${detailObs.id}`); }}
                      onBlur={() => setTimeout(() => setDetailFocusedInput(prev => prev === `harm-${detailObs.id}` ? null : prev), 200)}
                      className="text-sm text-orange-900 field-sizing-content min-h-[2rem] resize-none bg-transparent border-0 p-0 focus-visible:ring-0 shadow-none placeholder:text-orange-300"
                    />
                  </div>
                  {(customHarmInputs[detailObs.id] || '').trim() && (
                    <p className="text-xs text-muted-foreground">Enter to add</p>
                  )}
                </div>

                {/* Suggestion panel — only when input is focused */}
                {detailFocusedInput === `harm-${detailObs.id}` && (
                  <CoachingArea>
                    <SuggestionPanel
                      suggestions={harmSuggestions[detailObs.id]}
                      loading={loadingHarmSuggestions[detailObs.id]}
                      onToggle={(sid) => toggleHarmSuggestion(detailObs.id, sid)}
                      onGenerateMore={() => generateMoreHarmSuggestions(detailObs.id)}
                    />
                  </CoachingArea>
                )}
              </div>

              {/* Column 3: Solution Criteria (green) — grouped by harm */}
              <div className="space-y-3">
                <ColumnHeader label="Solution Criteria" color="green" />
                {(() => {
                  const obsHarms = getHarmsForObservation(detailObs.id);

                  return (
                    <>
                      {obsHarms.map((harm) => {
                        const harmCriteria = getCriteriaForHarm(harm.id);
                        return (
                          <div key={harm.id} className="space-y-2">
                            {/* Harm label when multiple harms exist */}
                            {obsHarms.length > 1 && (
                              <p className="text-xs text-orange-600 font-medium truncate border-l-2 border-orange-300 pl-2" title={harm.content}>
                                {harm.content}
                              </p>
                            )}

                            {/* Existing criteria for this harm */}
                            {harmCriteria.map((crit) => (
                              <ContentBlock
                                key={crit.id}
                                content={crit.content}
                                color="green"
                                onDelete={() => handleDeleteCriterion(crit.id)}
                                onSave={(c) => handleSaveCriterionContent(crit.id, c)}
                              />
                            ))}

                            {/* Add criterion input for this harm */}
                            <div className="space-y-1">
                              <div className="px-3 py-2 rounded-md border bg-green-50 border-green-100 shadow-[inset_0_0_8px_rgba(34,197,94,0.25)] transition-shadow">
                                <Textarea
                                  placeholder="The solution should..."
                                  value={customCriterionInputs[harm.id] || ''}
                                  onChange={(e) => setCustomCriterionInputs(prev => ({ ...prev, [harm.id]: e.target.value }))}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' && !e.shiftKey) {
                                      e.preventDefault();
                                      addCustomCriterion(harm.id);
                                      setCustomCriterionInputs(prev => ({ ...prev, [harm.id]: '' }));
                                    } else if (e.key === 'Escape') {
                                      setCustomCriterionInputs(prev => ({ ...prev, [harm.id]: '' }));
                                      (e.target as HTMLTextAreaElement).blur();
                                    }
                                  }}
                                  onFocus={() => { handleCriterionInputFocus(harm.id); setDetailFocusedInput(`crit-${harm.id}`); }}
                                  onBlur={() => setTimeout(() => setDetailFocusedInput(prev => prev === `crit-${harm.id}` ? null : prev), 200)}
                                  className="text-sm text-green-900 field-sizing-content min-h-[2rem] resize-none bg-transparent border-0 p-0 focus-visible:ring-0 shadow-none placeholder:text-green-300"
                                />
                              </div>
                              {(customCriterionInputs[harm.id] || '').trim() && (
                                <p className="text-xs text-muted-foreground">Enter to add</p>
                              )}
                            </div>

                            {/* Suggestion panel — only when input is focused */}
                            {detailFocusedInput === `crit-${harm.id}` && (
                              <CoachingArea>
                                <SuggestionPanel
                                  suggestions={criterionSuggestions[harm.id]}
                                  loading={loadingCriterionSuggestions[harm.id]}
                                  onToggle={(sid) => toggleCriterionSuggestion(harm.id, sid)}
                                  onGenerateMore={() => generateMoreCriterionSuggestions(harm.id)}
                                />
                              </CoachingArea>
                            )}
                          </div>
                        );
                      })}

                      {/* Standalone criterion input when no harms exist */}
                      {obsHarms.length === 0 && (
                        <div className="space-y-1">
                          <div className="px-3 py-2 rounded-md border bg-green-50 border-green-100 shadow-[inset_0_0_8px_rgba(34,197,94,0.25)] transition-shadow">
                            <Textarea
                              placeholder="The solution should..."
                              value={customCriterionInputs[`standalone-${detailObs.id}`] || ''}
                              onChange={(e) => setCustomCriterionInputs(prev => ({ ...prev, [`standalone-${detailObs.id}`]: e.target.value }))}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                  e.preventDefault();
                                  addStandaloneCriterion(detailObs.id);
                                  setCustomCriterionInputs(prev => ({ ...prev, [`standalone-${detailObs.id}`]: '' }));
                                } else if (e.key === 'Escape') {
                                  setCustomCriterionInputs(prev => ({ ...prev, [`standalone-${detailObs.id}`]: '' }));
                                  (e.target as HTMLTextAreaElement).blur();
                                }
                              }}
                              onFocus={() => setDetailFocusedInput(`crit-standalone-${detailObs.id}`)}
                              onBlur={() => setTimeout(() => setDetailFocusedInput(prev => prev === `crit-standalone-${detailObs.id}` ? null : prev), 200)}
                              className="text-sm text-green-900 field-sizing-content min-h-[2rem] resize-none bg-transparent border-0 p-0 focus-visible:ring-0 shadow-none placeholder:text-green-300"
                            />
                          </div>
                          {(customCriterionInputs[`standalone-${detailObs.id}`] || '').trim() && (
                            <p className="text-xs text-muted-foreground">Enter to add</p>
                          )}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>

              {/* Column 4: Strategies (purple) — grouped by harm → criterion */}
              <div className="space-y-3">
                <ColumnHeader label="Strategies" color="purple" />
                {(() => {
                  const obsHarms = getHarmsForObservation(detailObs.id);
                  const allCriteria = obsHarms.flatMap(h => getCriteriaForHarm(h.id));
                  const harmsWithCriteria = obsHarms.filter(h => getCriteriaForHarm(h.id).length > 0);
                  const lastCriterion = allCriteria.length > 0 ? allCriteria[allCriteria.length - 1] : null;

                  return (
                    <>
                      {/* Existing strategies grouped by harm → criterion */}
                      {harmsWithCriteria.map((harm) => {
                        const harmCriteria = getCriteriaForHarm(harm.id);
                        return (
                          <div key={harm.id} className="space-y-2">
                            {/* Harm label when multiple harms have criteria */}
                            {harmsWithCriteria.length > 1 && (
                              <p className="text-xs text-orange-600 font-medium truncate border-l-2 border-orange-300 pl-2" title={harm.content}>
                                {harm.content}
                              </p>
                            )}

                            {harmCriteria.map((crit) => {
                              const critStrategies = getStrategiesForCriterion(crit.id);
                              return (
                                <div key={crit.id} className="space-y-2">
                                  {/* Criterion label when multiple criteria exist */}
                                  {allCriteria.length > 1 && (
                                    <p className="text-xs text-muted-foreground truncate" title={crit.content}>
                                      {crit.content}
                                    </p>
                                  )}

                                  {critStrategies.map((strat) => (
                                    <ContentBlock
                                      key={strat.id}
                                      content={strat.content}
                                      color="purple"
                                      onDelete={() => handleDeleteStrategy(strat.id)}
                                      onSave={(c) => handleSaveStrategyContent(strat.id, c)}
                                      suffix={strat.strategyType ? (
                                        <span className="text-xs text-purple-400 ml-1">({strat.strategyType})</span>
                                      ) : undefined}
                                    />
                                  ))}
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}

                      {/* Single strategy input at bottom — adds to last criterion, or standalone */}
                      {lastCriterion ? (
                        <>
                          <div className="space-y-1">
                            <div className="px-3 py-2 rounded-md border bg-purple-50 border-purple-100 shadow-[inset_0_0_8px_rgba(168,85,247,0.25)] transition-shadow">
                              <Textarea
                                placeholder="How might we...?"
                                value={customStrategyInputs[lastCriterion.id] || ''}
                                onChange={(e) => setCustomStrategyInputs(prev => ({ ...prev, [lastCriterion.id]: e.target.value }))}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' && !e.shiftKey) {
                                    e.preventDefault();
                                    addCustomStrategy(lastCriterion.id);
                                    setCustomStrategyInputs(prev => ({ ...prev, [lastCriterion.id]: '' }));
                                  } else if (e.key === 'Escape') {
                                    setCustomStrategyInputs(prev => ({ ...prev, [lastCriterion.id]: '' }));
                                    (e.target as HTMLTextAreaElement).blur();
                                  }
                                }}
                                onFocus={() => { handleStrategyInputFocus(lastCriterion.id); setDetailFocusedInput(`strat-${lastCriterion.id}`); }}
                                onBlur={() => setTimeout(() => setDetailFocusedInput(prev => prev === `strat-${lastCriterion.id}` ? null : prev), 200)}
                                className="text-sm text-purple-900 field-sizing-content min-h-[2rem] resize-none bg-transparent border-0 p-0 focus-visible:ring-0 shadow-none placeholder:text-purple-300"
                              />
                            </div>
                            {(customStrategyInputs[lastCriterion.id] || '').trim() && (
                              <p className="text-xs text-muted-foreground">Enter to add</p>
                            )}
                          </div>

                          {/* Suggestion panel — only when input is focused */}
                          {detailFocusedInput === `strat-${lastCriterion.id}` && (
                            <CoachingArea>
                              <SuggestionPanel
                                suggestions={strategySuggestions[lastCriterion.id]}
                                loading={loadingStrategySuggestions[lastCriterion.id]}
                                onToggle={(sid) => toggleStrategySuggestion(lastCriterion.id, sid)}
                                onGenerateMore={() => generateMoreStrategySuggestions(lastCriterion.id)}
                                showType
                              />
                            </CoachingArea>
                          )}
                        </>
                      ) : (
                        <div className="space-y-1">
                          <div className="px-3 py-2 rounded-md border bg-purple-50 border-purple-100 shadow-[inset_0_0_8px_rgba(168,85,247,0.25)] transition-shadow">
                            <Textarea
                              placeholder="How might we...?"
                              value={customStrategyInputs[`standalone-${detailObs.id}`] || ''}
                              onChange={(e) => setCustomStrategyInputs(prev => ({ ...prev, [`standalone-${detailObs.id}`]: e.target.value }))}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                  e.preventDefault();
                                  addStandaloneStrategy(detailObs.id);
                                  setCustomStrategyInputs(prev => ({ ...prev, [`standalone-${detailObs.id}`]: '' }));
                                } else if (e.key === 'Escape') {
                                  setCustomStrategyInputs(prev => ({ ...prev, [`standalone-${detailObs.id}`]: '' }));
                                  (e.target as HTMLTextAreaElement).blur();
                                }
                              }}
                              onFocus={() => setDetailFocusedInput(`strat-standalone-${detailObs.id}`)}
                              onBlur={() => setTimeout(() => setDetailFocusedInput(prev => prev === `strat-standalone-${detailObs.id}` ? null : prev), 200)}
                              className="text-sm text-purple-900 field-sizing-content min-h-[2rem] resize-none bg-transparent border-0 p-0 focus-visible:ring-0 shadow-none placeholder:text-purple-300"
                            />
                          </div>
                          {(customStrategyInputs[`standalone-${detailObs.id}`] || '').trim() && (
                            <p className="text-xs text-muted-foreground">Enter to add</p>
                          )}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>

            </div>
          </div>
        ) : (
          /* ============ CARD GRID VIEW ============ */
          <>
            {/* Project Header */}
            <div className="flex items-start justify-between mb-6">
              <div>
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
                {isArchived && (
                  <span className="text-xs bg-muted text-muted-foreground px-2 py-1 rounded mt-2 inline-block">Archived</span>
                )}
              </div>
              <div className="flex gap-2 items-center">
                <span className="text-xs text-muted-foreground hidden sm:inline">
                  {observations.length} obs &middot; {harms.length} harms &middot; {criteria.length} criteria &middot; {strategies.length} strategies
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
                    <DropdownMenuItem onClick={() => handleCopyType('observations')} disabled={observations.length === 0}>
                      Copy Observations
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleCopyType('harms')} disabled={harms.length === 0}>
                      Copy Harms
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleCopyType('criteria')} disabled={criteria.length === 0}>
                      Copy Criteria
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleCopyType('strategies')} disabled={strategies.length === 0}>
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
              <SortableContext items={observations.filter(o => o.content.trim() && !o.archived).map(o => o.id)} strategy={rectSortingStrategy}>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 items-start">
                  {/* New Insight Card — pinned to upper-left, NOT sortable */}
                  <Card
                    className="border-dashed cursor-pointer hover:border-foreground/30 transition-colors"
                    onClick={handleCreateAndOpenDetail}
                  >
                    <CardContent className="pt-4 pb-4 flex items-center justify-center min-h-[120px]">
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <PlusIcon />
                        <span className="text-sm font-medium">New Insight</span>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Existing insight cards — skip empty observations */}
                  {observations.filter(o => o.content.trim() && !o.archived).map((obs) => (
                    <SortableCard
                      key={obs.id}
                      obs={obs}
                      obsHarms={getHarmsForObservation(obs.id)}
                      getCriteriaForHarm={getCriteriaForHarm}
                      getStrategiesForCriterion={getStrategiesForCriterion}
                      inlineAdd={inlineAdd}
                      setInlineAdd={setInlineAdd}
                      setDetailItem={setDetailItem}
                      handleAddObservationFromBranch={handleAddObservationFromBranch}
                      customHarmInputs={customHarmInputs}
                      setCustomHarmInputs={setCustomHarmInputs}
                      addCustomHarm={addCustomHarm}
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
function SortableCard({
  obs,
  obsHarms,
  getCriteriaForHarm,
  getStrategiesForCriterion,
  inlineAdd,
  setInlineAdd,
  setDetailItem,
  handleAddObservationFromBranch,
  customHarmInputs,
  setCustomHarmInputs,
  addCustomHarm,
}: {
  obs: Observation;
  obsHarms: Harm[];
  getCriteriaForHarm: (harmId: string) => Criterion[];
  getStrategiesForCriterion: (criterionId: string) => Strategy[];
  inlineAdd: { parentId: string; type: 'harm' | 'criterion' | 'strategy' } | null;
  setInlineAdd: (v: { parentId: string; type: 'harm' | 'criterion' | 'strategy' } | null) => void;
  setDetailItem: (v: DetailItem | null) => void;
  handleAddObservationFromBranch: (sourceObsId: string, content: string) => Promise<string | null>;
  customHarmInputs: Record<string, string>;
  setCustomHarmInputs: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  addCustomHarm: (obsId: string) => Promise<string | null>;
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

  const openDetail = () => setDetailItem({ type: 'observation', id: obs.id });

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
            <span className={`text-sm font-medium truncate ${obs.title ? 'text-foreground' : 'text-muted-foreground'}`}>
              {obs.title || '[no title]'}
            </span>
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
        <ContentBlock content={obs.content} color="blue" />

        {/* Top harm only, with stack indicator */}
        {obsHarms.length > 0 && (() => {
          const topHarm = obsHarms[0];
          const harmCriteria = getCriteriaForHarm(topHarm.id);
          const topCrit = harmCriteria[0];
          const critStrategies = topCrit ? getStrategiesForCriterion(topCrit.id) : [];
          const topStrat = critStrategies[0];

          return (
            <>
              <StackedBlock count={obsHarms.length} color="orange">
                <ContentBlock
                  content={topHarm.content}
                  color="orange"
                />
              </StackedBlock>

              {topCrit && (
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
                    suffix={topStrat.strategyType ? (
                      <span className="text-xs text-purple-400 ml-1">({topStrat.strategyType})</span>
                    ) : undefined}
                  />
                </StackedBlock>
              )}
            </>
          );
        })()}

        {/* Inline add input — harm */}
        {inlineAdd && inlineAdd.parentId === obs.id && inlineAdd.type === 'harm' && (
          <div className="space-y-1">
            <div className="px-3 py-2 rounded-md border bg-orange-50 border-orange-100 shadow-[inset_0_0_8px_rgba(249,115,22,0.25)] transition-shadow">
              <Textarea
                autoFocus
                placeholder="What harm or opportunity do you see?"
                value={customHarmInputs[obs.id] || ''}
                onChange={(e) => setCustomHarmInputs(prev => ({ ...prev, [obs.id]: e.target.value }))}
                onKeyDown={async (e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    await addCustomHarm(obs.id);
                    setInlineAdd(null);
                  } else if (e.key === 'Escape') {
                    setInlineAdd(null);
                  }
                }}
                onBlur={() => {
                  if (!customHarmInputs[obs.id]?.trim()) setInlineAdd(null);
                }}
                className="text-sm text-orange-900 field-sizing-content min-h-[2rem] resize-none bg-transparent border-0 p-0 focus-visible:ring-0 shadow-none placeholder:text-orange-300"
              />
            </div>
            <p className="text-xs text-muted-foreground">Enter to add · Esc to cancel</p>
          </div>
        )}

        {/* Context-aware next-step button + duplicate */}
        {(() => {
          const nextStep = (() => {
            if (obsHarms.length === 0) return { type: 'harm' as const, label: 'add harm' };
            const topHarm = obsHarms[0];
            const harmCriteria = getCriteriaForHarm(topHarm.id);
            if (harmCriteria.length === 0) return { type: 'criterion' as const, label: 'add criterion' };
            const topCrit = harmCriteria[0];
            const critStrategies = getStrategiesForCriterion(topCrit.id);
            if (critStrategies.length === 0) return { type: 'strategy' as const, label: 'add strategy' };
            return null;
          })();

          return (
            <div className="flex gap-2">
              {nextStep && (
                <button
                  onClick={() => {
                    if (nextStep.type === 'harm') {
                      const isActive = inlineAdd?.parentId === obs.id && inlineAdd?.type === 'harm';
                      setInlineAdd(isActive ? null : { parentId: obs.id, type: 'harm' });
                    } else {
                      setDetailItem({ type: 'observation', id: obs.id });
                    }
                  }}
                  className="flex-1 flex items-center justify-center gap-1 py-2 rounded-md border border-dashed border-border text-muted-foreground hover:text-foreground hover:border-foreground/20 transition-colors text-xs"
                >
                  {inlineAdd?.parentId === obs.id && inlineAdd?.type === 'harm' && nextStep.type === 'harm'
                    ? <span>cancel</span>
                    : <><PlusIcon /> <span>{nextStep.label}</span></>}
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
          );
        })()}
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
  suggestions,
  loading,
  onToggle,
  onGenerateMore,
  showType,
}: {
  suggestions?: Array<{ id: string; content: string; selected: boolean; type?: string }>;
  loading?: boolean;
  onToggle: (suggestionId: string) => void;
  onGenerateMore: () => void;
  showType?: boolean;
}) {
  const unselected = suggestions?.filter(s => !s.selected) || [];
  const visible = unselected.slice(0, 3);

  return (
    <div className="space-y-2">
      {loading && (
        <p className="text-xs text-muted-foreground animate-pulse">Generating...</p>
      )}
      {visible.map((suggestion) => (
        <div
          key={suggestion.id}
          onClick={() => onToggle(suggestion.id)}
          className="p-2 rounded-md cursor-pointer transition-colors hover:opacity-80 text-sm"
          style={{ backgroundColor: 'rgb(255, 251, 235)' }}
        >
          {suggestion.content}
          {showType && suggestion.type && (
            <span className="text-xs text-muted-foreground ml-1">({suggestion.type})</span>
          )}
        </div>
      ))}
      {!loading && visible.length > 0 && (
        <button
          onClick={onGenerateMore}
          className="text-xs text-muted-foreground/60 hover:text-muted-foreground transition-colors"
        >
          ↻ more suggestions
        </button>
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
