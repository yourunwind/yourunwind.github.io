import { describe, expect, it } from 'vitest';
import { energyAlert, inactivityAlert, INACTIVITY_MESSAGE, paceAlert, shortfallMessage } from '../alerts';
import { addDays } from '../dates';
import { act, TODAY } from './helpers';

const d = (n: number) => addDays(TODAY, -n);

describe('inactivity alert', () => {
  it('no sessions → exact 3-day message', () => {
    const a = inactivityAlert([], TODAY);
    expect(a.tone).toBe('danger');
    expect(a.message).toBe(INACTIVITY_MESSAGE);
    expect(a.action?.kind).toBe('log');
  });
  it.each([3, 4, 10])('gap of %i days → exact message', (gap) => {
    const a = inactivityAlert([act(d(gap), 'Walking', 20)], TODAY);
    expect(a.message).toBe('No activity logged for 3 days. Time to move!');
    expect(a.detail).toContain(`${gap} days ago`);
  });
  it('gap of 2 days → warning', () => {
    const a = inactivityAlert([act(d(2), 'Walking', 20)], TODAY);
    expect(a.tone).toBe('warning');
    expect(a.message).toContain('avoid a 3-day gap');
  });
  it('gap of 1 day → log today to build streak', () => {
    const a = inactivityAlert([act(d(1), 'Walking', 20)], TODAY);
    expect(a.tone).toBe('info');
    expect(a.title).toBe('Log today to build your streak');
  });
  it('active today → celebrate', () => {
    const a = inactivityAlert([act(TODAY, 'Walking', 20), act(d(1), 'Yoga', 20)], TODAY);
    expect(a.tone).toBe('success');
    expect(a.title).toContain('2-day streak');
  });
});

describe('pace alert', () => {
  it('shortfall copy, singular and plural', () => {
    expect(shortfallMessage(270)).toBe("You're 270 minutes short of this week's goal.");
    expect(shortfallMessage(1)).toBe("You're 1 minute short of this week's goal.");
  });
  it('suggests pacing when short', () => {
    const a = paceAlert([act(TODAY, 'Running', 60)], TODAY, 300);
    expect(a.message).toBe("You're 240 minutes short of this week's goal.");
    expect(a.detail).toContain('8 × 30-min sessions');
  });
  it('celebrates when the goal is met', () => {
    const a = paceAlert([act(TODAY, 'Running', 320)], TODAY, 300);
    expect(a.tone).toBe('success');
    expect(a.message).toContain('20 min over target');
  });
});

describe('energy booster', () => {
  it('picks the activity type with the highest average energy this week', () => {
    const a = energyAlert([act(TODAY, 'Yoga', 20, 5), act(d(1), 'Yoga', 20, 4), act(d(2), 'Running', 40, 3), act(d(9), 'Swimming', 40, 5)], TODAY);
    expect(a.message).toContain('Yoga gave you the most energy');
    expect(a.message).toContain('4.5/5');
    expect(a.action).toEqual({ label: 'See Yoga history', kind: 'history', payload: 'Yoga' });
  });
  it('asks for data when nothing was logged this week', () => {
    expect(energyAlert([act(d(9), 'Yoga', 20, 5)], TODAY).message).toContain('Log a few sessions');
  });
});
