/**
 * Blunt, honest one-liners for the top of the dashboard — written for
 * FitStreak. No "good morning": the point is that today is the only day you
 * can actually train, so get moving.
 */
export const QUOTES: readonly string[] = [
  'There is no tomorrow on any training plan. There is only today.',
  "You won't feel like it. Do it anyway — feelings follow action.",
  'Nobody is coming to do your push-ups for you.',
  "\"Tomorrow\" is where most fitness plans go to die. Don't send yours there.",
  'Your body keeps score of every skipped day. Make today count.',
  'Motivation fades by Wednesday. Discipline shows up anyway.',
  'Ten minutes beats zero minutes. Every single time.',
  'Excuses burn zero calories.',
  'The version of you that you want is built today, not someday.',
  "You're not too tired. You're too comfortable. Move.",
  "Nobody regrets the workout. Everybody regrets the one they skipped.",
  'Waiting for the perfect time is how whole years disappear.',
  'Sitting all day is free now and very expensive later.',
  'Results don’t care how you feel. They care what you did.',
  'Your future self is watching what you do in the next hour.',
  'One hour is 4% of your day. Stop pretending you don’t have it.',
  "The streak doesn't die on a bad day. It dies the day you say \"later\".",
  'Hard now, easy later. Easy now, hard later. Pick one.',
  'Nobody gets fit by reading about getting fit.',
  'Tomorrow you will either be a little sore or a little behind. Choose sore.',
  'Comfort is the slowest way to lose.',
  'A slow walk still laps everyone on the sofa.',
  'Study hard, but your brain lives in your body. Move it.',
  'Busy is a schedule problem, not a reason. Find 15 minutes.',
  'Do it tired. Do it slow. Just do it today.',
  "Talent doesn't show up for you. Habits do.",
  'You are one decision away from a better day. Make it now.',
  'Rest is earned. Quitting is just quitting.',
  "The clock is running whether you train or not.",
  'Small sessions, done daily, beat big plans that never start.',
  "No one remembers the days you rested on the couch. You'll remember the days you showed up.",
  "Discipline is doing it when nobody's checking. Including you.",
  "You don't need a new plan. You need to finish today's.",
  "Every day you skip, the restart gets heavier.",
  "Sweat now. Scroll later.",
  "The hardest part is the first five minutes. Start the timer.",
];

/** A stable quote for the day, shifted by `offset` when the student asks for another. */
export function quoteFor(date: string, offset = 0): string {
  let h = 0;
  for (const ch of date) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const n = QUOTES.length;
  return QUOTES[(((h + offset) % n) + n) % n];
}
