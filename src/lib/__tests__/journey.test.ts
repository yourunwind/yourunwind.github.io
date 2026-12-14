/**
 * The exact acceptance journey from the problem statement:
 * weekly goal 300 → log 30 min Cycling today → total 30, 1/7 active days,
 * "You're 270 minutes short of this week's goal." — then no activity for 3+
 * days shows "No activity logged for 3 days. Time to move!".
 */
import { describe, expect, it } from 'vitest';
import { reducer } from '../../state/reducer';
import { emptyState } from '../defaults';
import { weeklySummary } from '../metrics';
import { buildAlerts, INACTIVITY_MESSAGE, paceAlert, inactivityAlert } from '../alerts';
import { addDays } from '../dates';
import { validateActivityForm, validateWeeklyGoal } from '../validation';
import { TODAY } from './helpers';

describe('acceptance journey', () => {
  it('goal 300 + 30 min cycling → 30 total, 1/7 days, 270 short', () => {
    let state = emptyState();
    const goal = validateWeeklyGoal('300');
    expect(goal).toEqual({ ok: true, value: 300 });
    state = reducer(state, { type: 'settings/update', patch: { weeklyGoal: 300 } });

    const form = validateActivityForm(
      { date: TODAY, activity: 'Cycling', customActivity: '', minutes: '30', energy: 4, notes: 'Ride to campus' },
      TODAY,
    );
    expect(form.ok).toBe(true);
    if (!form.ok) return;
    state = reducer(state, { type: 'activity/add', activity: { id: 'a1', ...form.value, createdAt: 1, source: 'manual' } });

    const s = weeklySummary(state.activities, TODAY, state.settings.weeklyGoal);
    expect(s.total).toBe(30);
    expect(s.activeDays).toBe(1);
    expect(s.remaining).toBe(270);
    expect(s.progressPct).toBe(10);
    expect(paceAlert(state.activities, TODAY, 300).message).toBe("You're 270 minutes short of this week's goal.");

    // Same data, three days later: the inactivity alert must fire with the exact copy.
    const later = addDays(TODAY, 3);
    const alert = inactivityAlert(state.activities, later);
    expect(alert.tone).toBe('danger');
    expect(alert.message).toBe(INACTIVITY_MESSAGE);
    expect(INACTIVITY_MESSAGE).toBe('No activity logged for 3 days. Time to move!');
  });

  it('shows the inactivity alert when there are no sessions at all', () => {
    const [inactivity] = buildAlerts([], TODAY, 300);
    expect(inactivity.message).toBe('No activity logged for 3 days. Time to move!');
  });

  it('recalculates immediately after edit and delete', () => {
    let state = emptyState();
    const a = { id: 'x', date: TODAY, activity: 'Running', minutes: 20, energy: 3 as const, notes: '', createdAt: 1 };
    state = reducer(state, { type: 'activity/add', activity: a });
    expect(weeklySummary(state.activities, TODAY, 300).total).toBe(20);
    state = reducer(state, { type: 'activity/update', activity: { ...a, minutes: 45 } });
    expect(weeklySummary(state.activities, TODAY, 300).total).toBe(45);
    state = reducer(state, { type: 'activity/delete', id: 'x' });
    expect(weeklySummary(state.activities, TODAY, 300).total).toBe(0);
    state = reducer(state, { type: 'activity/restore', activity: { ...a, minutes: 45 } });
    expect(weeklySummary(state.activities, TODAY, 300).total).toBe(45);
    // restoring twice never duplicates
    state = reducer(state, { type: 'activity/restore', activity: { ...a, minutes: 45 } });
    expect(state.activities).toHaveLength(1);
  });
});
