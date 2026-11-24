'use client';

/**
 * useFormDraft — autosaves a form's state as a per-user draft and restores it
 * when the user comes back to the same form.
 *
 *   const draft = useFormDraft({ formKey: 'project:new', value: form, onRestore: setForm });
 *   …on successful submit: draft.clear();
 *   …UI: <DraftNotice draft={draft} />  <SaveDraftButton draft={draft} />
 *
 * Panel forms (opened with a "+ New" button) pass `open` so the draft is only
 * applied while the panel is visible, and `onFound` to open the panel when a
 * draft is waiting. Edit forms use a key with the record id
 * (e.g. `goal:edit:${id}`), so each record has its own draft.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/lib/auth/AuthContext';
import {
  loadDraft, saveDraft, deleteDraft, serializeDraft, deserializeDraft,
  type StoredDraft,
} from '@/lib/services/draftService';

export type DraftStatus = 'idle' | 'saving' | 'saved' | 'error';

export interface FormDraft {
  /** Autosave state, for the small status text next to the button */
  status:     DraftStatus;
  savedAt:    Date | null;
  /** Set when a stored draft was put back into the form */
  restoredAt: Date | null;
  /** True when drafts can be saved (signed in, key set, form open) */
  enabled:    boolean;
  isAr:       boolean;
  /** Save right away ("حفظ كمسودة") */
  saveNow:  () => Promise<void>;
  /** Drop the restored draft and put the form back as it was before */
  discard:  () => Promise<void>;
  /** Delete the draft after the record was really saved */
  clear:    () => Promise<void>;
}

interface Options<T> {
  /** Stable key for this form; null turns drafts off */
  formKey:   string | null;
  value:     T;
  onRestore: (value: T) => void;
  /** For panel forms: whether the form is currently shown (default true) */
  open?:     boolean;
  /** Called once when a draft exists while the form is closed */
  onFound?:  () => void;
  /** Autosave debounce in ms */
  delay?:    number;
}

/**
 * For pages whose form component only mounts once its panel is opened:
 * checks once whether a draft is waiting under `formKey` and calls `onFound`
 * (e.g. to open the panel). The form itself then restores it via useFormDraft.
 */
export function useDraftPeek(formKey: string | null, onFound: () => void): void {
  const { user, profile } = useAuth();
  const uid = user?.uid, orgId = profile?.orgId;
  const cb = useRef(onFound);
  cb.current = onFound;
  const checked = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!uid || !orgId || !formKey || checked.current.has(formKey)) return;
    let live = true;
    loadDraft(uid, orgId, formKey)
      .then(d => {
        if (!live) return;
        checked.current.add(formKey);
        if (d) cb.current();
      })
      .catch(() => undefined);
    return () => { live = false; };
  }, [uid, orgId, formKey]);
}

export function useFormDraft<T>({
  formKey, value, onRestore, open = true, onFound, delay = 1200,
}: Options<T>): FormDraft {
  const { user, profile, locale } = useAuth();
  const uid   = user?.uid ?? null;
  const orgId = profile?.orgId ?? null;
  const isAr  = locale === 'ar';
  const key   = uid && orgId && formKey ? formKey : null;

  const [status,     setStatus]     = useState<DraftStatus>('idle');
  const [savedAt,    setSavedAt]    = useState<Date | null>(null);
  const [restoredAt, setRestoredAt] = useState<Date | null>(null);
  const [loadTick,   setLoadTick]   = useState(0);

  const serialized = serializeDraft(value);

  const valueRef      = useRef(serialized);
  valueRef.current    = serialized;
  const restoreRef    = useRef(onRestore);
  restoreRef.current  = onRestore;
  const foundRef      = useRef(onFound);
  foundRef.current    = onFound;
  const keyRef        = useRef<string | null>(key);
  keyRef.current      = key;

  const loadedKeyRef  = useRef<string | null>(null);
  const pendingRef    = useRef<StoredDraft<T> | null>(null); // stored draft not yet put in the form
  const appliedRef    = useRef(false);
  const readyRef      = useRef(false);
  const hasDocRef     = useRef(false);
  const lastSavedRef  = useRef<string | null>(null);
  const preRestoreRef = useRef<string | null>(null);
  const skipRef       = useRef<Set<string>>(new Set()); // values not worth a draft (blank form, just-submitted)
  const foundKeys     = useRef<Set<string>>(new Set()); // onFound fires once per key per visit
  const timerRef      = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queuedRef     = useRef<{ key: string; payload: string } | null>(null);

  const ids = useRef({ uid, orgId });
  ids.current = { uid, orgId };

  const doSave = useCallback(async (k: string, payload: string) => {
    const { uid: u, orgId: o } = ids.current;
    if (!u || !o) return;
    setStatus('saving');
    try {
      await saveDraft(u, o, k, payload);
      if (keyRef.current === k) {
        lastSavedRef.current = payload;
        hasDocRef.current    = true;
        pendingRef.current   = { value: deserializeDraft<T>(payload), updatedAt: new Date() };
        setSavedAt(new Date());
        setStatus('saved');
      }
    } catch {
      setStatus('error');
    }
  }, []);

  const flush = useCallback(() => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    const q = queuedRef.current;
    queuedRef.current = null;
    if (q) void doSave(q.key, q.payload);
  }, [doSave]);

  // ── Load the stored draft whenever the key changes ──────────────────────
  useEffect(() => {
    loadedKeyRef.current = null;
    pendingRef.current   = null;
    appliedRef.current   = false;
    readyRef.current     = false;
    hasDocRef.current    = false;
    lastSavedRef.current = null;
    preRestoreRef.current = null;
    setRestoredAt(null);
    setSavedAt(null);
    setStatus('idle');
    if (!key || !uid || !orgId) return;

    let cancelled = false;
    loadDraft<T>(uid, orgId, key)
      .then(d => {
        if (cancelled) return;
        pendingRef.current   = d;
        hasDocRef.current    = !!d;
        if (d) lastSavedRef.current = serializeDraft(d.value);
      })
      .catch(() => { /* no draft available — the form still works */ })
      .finally(() => {
        if (cancelled) return;
        loadedKeyRef.current = key;
        setLoadTick(t => t + 1);
      });

    return () => {
      cancelled = true;
      flush(); // keep what was typed under the previous key
    };
  }, [key, uid, orgId, flush]);

  // ── Apply the draft when the form is (or becomes) open ──────────────────
  useEffect(() => {
    if (!key || loadedKeyRef.current !== key) return;

    // First look after loading: a draft is waiting behind a closed panel → let the page open it
    if (!foundKeys.current.has(key)) {
      foundKeys.current.add(key);
      if (!open && pendingRef.current && foundRef.current) {
        foundRef.current();
        return;
      }
    }

    if (!open) {
      flush();
      readyRef.current   = false;
      appliedRef.current = false;
      setRestoredAt(null);
      return;
    }

    if (readyRef.current) return;
    const current = valueRef.current;
    skipRef.current = new Set([current]);
    const pending = pendingRef.current;
    if (pending && !appliedRef.current) {
      appliedRef.current = true;
      const stored = serializeDraft(pending.value);
      if (stored !== current) {
        preRestoreRef.current = current;
        restoreRef.current(pending.value);
        setRestoredAt(pending.updatedAt);
      }
    }
    readyRef.current = true;
  }, [key, open, loadTick, flush]);

  // ── Autosave on change ──────────────────────────────────────────────────
  useEffect(() => {
    if (!key || !open || !readyRef.current) return;
    if (serialized === lastSavedRef.current) return;
    if (!hasDocRef.current && skipRef.current.has(serialized)) return;
    queuedRef.current = { key, payload: serialized };
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      const q = queuedRef.current;
      queuedRef.current = null;
      if (q) void doSave(q.key, q.payload);
    }, delay);
  }, [serialized, key, open, delay, doSave, loadTick]);

  // ── Never lose the last keystrokes: flush on tab hide / unload / unmount ─
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onHide);
      flush();
    };
  }, [flush]);

  const saveNow = useCallback(async () => {
    const k = keyRef.current;
    if (!k) return;
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    queuedRef.current = null;
    await doSave(k, valueRef.current);
  }, [doSave]);

  const discard = useCallback(async () => {
    const k = keyRef.current;
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    queuedRef.current   = null;
    hasDocRef.current   = false;
    pendingRef.current  = null;
    lastSavedRef.current = null;
    setRestoredAt(null);
    setSavedAt(null);
    setStatus('idle');
    const before = preRestoreRef.current;
    preRestoreRef.current = null;
    if (before !== null) {
      skipRef.current.add(before);
      restoreRef.current(deserializeDraft<T>(before));
    } else {
      skipRef.current.add(valueRef.current);
    }
    const { uid: u, orgId: o } = ids.current;
    if (k && u && o) await deleteDraft(u, o, k).catch(() => undefined);
  }, []);

  const clear = useCallback(async () => {
    const k = keyRef.current;
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    queuedRef.current    = null;
    hasDocRef.current    = false;
    pendingRef.current   = null;
    lastSavedRef.current = null;
    preRestoreRef.current = null;
    // the submitted values (and the blank form the page may reset to) are not drafts
    skipRef.current.add(valueRef.current);
    setRestoredAt(null);
    setSavedAt(null);
    setStatus('idle');
    const { uid: u, orgId: o } = ids.current;
    if (k && u && o) await deleteDraft(u, o, k).catch(() => undefined);
  }, []);

  return {
    status, savedAt, restoredAt, isAr,
    enabled: !!key && open,
    saveNow, discard, clear,
  };
}
