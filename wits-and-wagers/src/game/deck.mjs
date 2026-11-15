const groups = {
  Music: 'Music', Movies: 'Culture', 'TV & Streaming': 'Culture', Games: 'Culture', History: 'Culture', Culture: 'Culture',
  Sports: 'Sports', NBA: 'NBA', Business: 'Business', Technology: 'Technology',
  Science: 'Science', Space: 'Science', Health: 'Science', Nature: 'Science', Climate: 'Science',
  'Everyday Life': 'Everyday', 'Food & Drink': 'Everyday', 'Animals & Pets': 'Everyday',
};
export const CATEGORY_WEIGHTS = Object.freeze({
  Music: 10, Culture: 10, Sports: 10, NBA: 5, Business: 10, Science: 20, Technology: 10,
  Everyday: 15, Geography: 10, Demographics: 5,
});
export const DIFFICULTY_WEIGHTS = Object.freeze({ easy: 40, medium: 50, hard: 10 });
const demographics = /population|life expectancy|age dependency|child mortality|demograph/i;
export function broadCategory(question) {
  return demographics.test(question.family) ? 'Demographics' : groups[question.category] ?? 'Geography';
}

function topics(question) {
  if (question.topics?.length) return question.topics;
  const subject = question.subject?.split('|')[0]?.normalize('NFKD').toLowerCase().replace(/[- ]\d{4}.*$/, '')
    .replace(/[^a-z0-9 ]/g, '').trim();
  const league = /world cup|formula 1|\bmlb\b|\bnhl\b/i.exec(question.family ?? '')?.[0].toLowerCase();
  return [subject, league].filter(Boolean);
}

export function secureRandomInt(max) {
  if (!Number.isSafeInteger(max) || max < 1 || max > 2 ** 32) throw new RangeError('Invalid random range.');
  const limit = 2 ** 32 - (2 ** 32 % max);
  const bytes = new Uint32Array(1);
  do { crypto.getRandomValues(bytes); } while (bytes[0] >= limit);
  return bytes[0] % max;
}

export function createDeck(questions, randomInt = secureRandomInt, retired = [], overrides = {}) {
  const weights = { ...CATEGORY_WEIGHTS, ...overrides };
  if (Object.values(weights).some((n) => !Number.isInteger(n) || n < 0 || n > 1000)) throw new RangeError('Invalid category weight.');
  const byId = new Map(questions.map((question) => [question.id, question]));
  if (byId.size !== questions.length) throw new Error('Question IDs must be unique.');
  for (const question of retired) if (!byId.has(question.id)) byId.set(question.id, question);
  const entries = questions.map((question) => ({
    id: question.id, category: broadCategory(question), topics: topics(question), casual: !!question.casual, difficulty: question.difficulty ?? 'medium',
  }));
  return {
    hasQuestionMix(categories, difficulties) {
      return entries.some((entry) => categories[entry.category] > 0 && difficulties[entry.difficulty] > 0);
    },
    getQuestion(id) {
      const question = byId.get(id);
      if (!question) throw new Error('Question not found in deck.');
      return question;
    },
    drawQuestions(count, previous = [], played = [], settings) {
      const categories = settings?.categories ?? weights;
      const difficulties = settings?.difficulties ?? DIFFICULTY_WEIGHTS;
      if (!Number.isInteger(count) || count < 1 || count > entries.length) throw new RangeError('Invalid question count.');
      const shown = new Set(previous);
      const history = played.map((id) => byId.get(id)).filter(Boolean);
      const playedIds = new Set(played);
      const categoryCounts = new Map();
      for (const q of history) {
        const cat = broadCategory(q);
        categoryCounts.set(cat, (categoryCounts.get(cat) ?? 0) + 1);
      }
      const last = history.length ? broadCategory(history.at(-1)) : null;
      const recentTopics = new Set(history.slice(-3).flatMap(topics));
      const picked = [];
      const offered = new Set();
      let lastOffer;
      while (picked.length < count) {
        const prefer = (list, filter) => {
          const subset = list.filter(filter);
          return subset.length ? subset : list;
        };
        let pool = entries.filter((entry) => !picked.includes(entry.id));
        pool = prefer(pool, (entry) => !playedIds.has(entry.id));
        pool = prefer(pool, (entry) => categories[entry.category] > 0 && difficulties[entry.difficulty] > 0);
        pool = prefer(pool, (entry) => categories[entry.category] > 0);
        pool = prefer(pool, (entry) => !shown.has(entry.id));
        pool = prefer(pool, (entry) => entry.category !== 'Demographics' || !categoryCounts.has('Demographics') || !!settings?.customCategories);
        if (!settings?.customCategories) {
          pool = prefer(pool, (entry) => entry.category !== last && !offered.has(entry.category));
          pool = prefer(pool, (entry) => entry.category !== last);
          pool = prefer(pool, (entry) => entry.category !== lastOffer);
        }
        pool = prefer(pool, (entry) => !entry.topics.some((topic) => recentTopics.has(topic)));
        const pools = new Map();
        for (const entry of pool) {
          if (!pools.has(entry.category)) pools.set(entry.category, []);
          pools.get(entry.category).push(entry);
        }
        const weighted = [...pools].map(([cat, rows]) => [
          rows, Math.floor(100 * categories[cat] / (settings?.customCategories ? 1 : (1 + 2 * (categoryCounts.get(cat) ?? 0)))),
        ]);
        const total = weighted.reduce((sum, [, weight]) => sum + weight, 0);
        let roll = total ? randomInt(total) : 0;
        const rows = weighted.find(([, weight]) => (roll -= weight) < 0)?.[0] ?? pool;
        const byDifficulty = new Map();
        for (const row of rows) {
          if (!byDifficulty.has(row.difficulty)) byDifficulty.set(row.difficulty, []);
          byDifficulty.get(row.difficulty).push(row);
        }
        const difficultyTotal = [...byDifficulty.keys()].reduce((n, key) => n + difficulties[key], 0);
        let difficultyRoll = difficultyTotal ? randomInt(difficultyTotal) : 0;
        const rated = [...byDifficulty].find(([key]) => (difficultyRoll -= difficulties[key]) < 0)?.[1] ?? rows;
        const approachable = picked.length === 0 ? rated.filter((row) => row.casual) : [];
        const choices = approachable.length ? approachable : rated;
        const entry = choices[randomInt(choices.length)];
        picked.push(entry.id);
        offered.add(entry.category);
        lastOffer = entry.category;
        for (const topic of entry.topics) recentTopics.add(topic);
      }
      return picked;
    },
  };
}
