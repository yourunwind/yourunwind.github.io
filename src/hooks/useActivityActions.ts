import { useCallback } from 'react';
import { useApp, useUI } from '../state/context';
import type { Activity } from '../lib/types';

/** Delete with a 6-second Undo toast; everything derived recalculates immediately. */
export function useActivityActions() {
  const { dispatch } = useApp();
  const { toast, openEdit } = useUI();
  const remove = useCallback(
    (a: Activity) => {
      dispatch({ type: 'activity/delete', id: a.id });
      toast({
        message: `Deleted ${a.activity} · ${a.minutes} min`,
        tone: 'info',
        actionLabel: 'Undo',
        onAction: () => dispatch({ type: 'activity/restore', activity: a }),
        duration: 6000,
      });
    },
    [dispatch, toast],
  );
  return { remove, edit: openEdit };
}
