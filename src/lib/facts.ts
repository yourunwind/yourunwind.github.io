/** Curated one-line wellness facts for the "Did you know?" strip. */
export const FACTS: string[] = [
  'The WHO recommends teens average 60 minutes of moderate-to-vigorous activity a day.',
  'Short bursts count — three 10-minute walks add up just like one 30-minute walk.',
  'Standing up every 30–60 minutes breaks long sitting spells that stiffen hips and back.',
  'Teenagers generally need 8–10 hours of sleep a night for growth, mood and memory.',
  'Even mild dehydration can make it harder to concentrate and can bring on headaches.',
  'A brisk 10-minute walk before an exam can lift alertness and ease nerves.',
  'Muscles repair and memories consolidate while you sleep — rest is part of training.',
  'Pairing protein with carbs after exercise helps muscles refuel and recover.',
  'Looking 20 feet away for 20 seconds every 20 minutes eases screen eye strain.',
  'Climbing stairs is vigorous exercise — a few flights can raise your heart rate fast.',
  'Regular activity is linked with better mood, lower stress and improved focus.',
  'Stretching after study sessions can relieve neck and shoulder tension from looking down.',
  'Thirst is a late signal — sip water steadily through the day, not all at once.',
  'Weight-bearing activities like running and dance help build strong bones in your teens.',
  'Consistency beats intensity: moving most days builds the habit that lasts.',
  'Morning daylight exposure helps set your body clock for better sleep at night.',
  'Caffeine late in the afternoon can delay sleep — try switching to water after 3 pm.',
  'Dal, paneer, eggs, tofu, lentils and chickpeas are budget-friendly protein sources.',
  'Your brain is about 75% water — staying hydrated helps it run smoothly.',
  'Team sports build fitness and friendships — both protect against stress.',
  'A 5-minute stretch break between study blocks can reset your attention span.',
  'Heavy screen use before bed can make it harder to fall asleep — dim screens early.',
  'Muscle strengthening activities are recommended at least 3 days a week for teens.',
  'Walking or cycling to school is an easy way to bank active minutes every day.',
  'Fruit and vegetables count toward hydration too — watermelon is over 90% water.',
  'Deep breathing for one minute can lower your heart rate and calm exam nerves.',
  'Good posture at your desk: feet flat, screen at eye level, shoulders relaxed.',
  'Recovery days still benefit from light movement like walking or gentle yoga.',
];

export function factAt(index: number): string {
  const n = FACTS.length;
  return FACTS[((index % n) + n) % n];
}

/** Deterministic "fact of the day" index from an ISO date. */
export function factIndexForDate(iso: string): number {
  let h = 0;
  for (const ch of iso) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % FACTS.length;
}
