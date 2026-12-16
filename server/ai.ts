/**
 * Claude-powered coaching. Uses the official Anthropic SDK; the key is read
 * only from the environment (ANTHROPIC_API_KEY) and never sent to the browser.
 * Any failure, refusal or malformed reply falls back to the deterministic
 * offline coach so the feature never breaks.
 */
import Anthropic from '@anthropic-ai/sdk';
import { offlineCoach, type CoachInput, type CoachReply, type CoachTag, type CoachTip } from '../src/lib/coach.ts';

export const COACH_MODEL = 'claude-opus-5-5';

const TAGS: CoachTag[] = ['move', 'recover', 'fuel', 'focus', 'hydrate', 'celebrate'];

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['headline', 'tips'],
  properties: {
    headline: { type: 'string', description: 'One encouraging sentence (max ~90 characters) addressing the student by first name.' },
    tips: {
      type: 'array',
      description: 'Exactly 4 practical, specific tips.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['title', 'detail', 'tag'],
        properties: {
          title: { type: 'string', description: 'Short action title, max ~45 characters.' },
          detail: { type: 'string', description: 'One or two sentences, max ~200 characters, grounded in the numbers provided.' },
          tag: { type: 'string', enum: TAGS },
        },
      },
    },
  },
} as const;

const SYSTEM = `You are FitStreak's friendly fitness and wellness coach for school and college students.
You receive a JSON summary of one student's last 7 days (minutes moved vs weekly goal, active days, streak, energy ratings, hydration, sleep and study hours).
Give exactly 4 concise, practical, encouraging tips that reference their actual numbers and fit a student's timetable (classes, homework, exams).
Cover a mix of movement, recovery/sleep, focus/study balance, hydration or nutrition as relevant. Celebrate wins honestly.
Never give medical diagnoses, never mention weight loss or body image, and keep advice safe for teenagers. Plain text only, no markdown or emoji.`;

let client: Anthropic | null = null;

export function aiConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

function getClient(): Anthropic {
  client ??= new Anthropic({ maxRetries: 1, timeout: 40_000 });
  return client;
}

const clip = (s: unknown, max: number): string =>
  typeof s === 'string' ? s.replace(/[*_#`]/g, '').replace(/\s+/g, ' ').trim().slice(0, max) : '';

/** Validate and tidy the model's JSON so the browser only ever receives a safe CoachReply. */
export function normaliseReply(raw: unknown): CoachReply | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as { headline?: unknown; tips?: unknown };
  const headline = clip(o.headline, 120);
  if (!headline || !Array.isArray(o.tips)) return null;
  const tips: CoachTip[] = o.tips
    .map((t: unknown) => {
      const x = (t ?? {}) as { title?: unknown; detail?: unknown; tag?: unknown };
      const tag = TAGS.includes(x.tag as CoachTag) ? (x.tag as CoachTag) : 'move';
      return { title: clip(x.title, 70), detail: clip(x.detail, 260), tag };
    })
    .filter((t) => t.title && t.detail)
    .slice(0, 4);
  if (tips.length < 2) return null;
  return { headline, tips, source: 'ai' };
}

export type CoachOutcome = CoachReply & { reason?: 'not-configured' | 'unavailable' | 'refused' };

export async function coachReply(input: CoachInput): Promise<CoachOutcome> {
  if (!aiConfigured()) return { ...offlineCoach(input), reason: 'not-configured' };
  try {
    const message = await getClient().beta.messages.create({
      model: COACH_MODEL,
      max_tokens: 2000,
      // Server-side fallback: if a safety classifier declines, the API retries on a fallback model.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      system: SYSTEM,
      messages: [{ role: 'user', content: `Student summary (JSON):\n${JSON.stringify(input)}` }],
    });
    if (message.stop_reason === 'refusal') return { ...offlineCoach(input), reason: 'refused' };
    const text = message.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
    const parsed = normaliseReply(JSON.parse(text));
    return parsed ?? { ...offlineCoach(input), reason: 'unavailable' };
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) console.warn('[coach] ANTHROPIC_API_KEY was rejected — using offline coach.');
    else if (err instanceof Anthropic.RateLimitError) console.warn('[coach] Rate limited by the API — using offline coach.');
    else if (err instanceof Anthropic.APIError) console.warn(`[coach] API error ${err.status ?? ''} — using offline coach.`);
    else console.warn('[coach] Could not produce an AI reply — using offline coach.');
    return { ...offlineCoach(input), reason: 'unavailable' };
  }
}
