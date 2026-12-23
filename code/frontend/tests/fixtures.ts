import type { Candidate, Card, Deck, IndexedGeneration, Material, StudyCard } from '../src/api/types';

const CREATED_AT = '2026-10-01T12:00:00Z';

export const makeDeck = (fields: Partial<Deck> = {}): Deck => ({
  id: 2,
  name: 'Travel Spanish',
  description: null,
  card_count: 0,
  due_counts: { learning: 0, review: 0, new: 0 },
  created_at: CREATED_AT,
  updated_at: CREATED_AT,
  ...fields,
});

export const makeCard = (fields: Partial<Card> = {}): Card => ({
  id: 1,
  deck_id: 2,
  front: 'the airport',
  back: 'el aeropuerto',
  state: 'new',
  due_at: null,
  origin: 'manual',
  created_at: CREATED_AT,
  updated_at: CREATED_AT,
  ...fields,
});

// Intervals in seconds: 1m, 6m, 10m and 4d
export const makeStudyCard = (fields: Partial<StudyCard> = {}): StudyCard => ({
  ...makeCard(),
  intervals: { again: 60, hard: 360, good: 600, easy: 345_600 },
  ...fields,
});

// A prompt batch with one numbered candidate per status, as the generate API gives it
export function makeGeneration(
  statuses: Candidate['status'][],
  fields: Partial<IndexedGeneration> = {},
): IndexedGeneration {
  const cards = statuses.map((status, index) => ({
    index, front: `Sample question ${index + 1}`, back: `Sample answer ${index + 1}`, status,
  }));
  return {
    id: 7,
    deck_id: 2,
    mode: 'prompt',
    prompt: null,
    source_filename: null,
    requested_count: cards.length,
    model: 'fake',
    verification: null,
    empty: false,
    candidates: cards,
    cards,
    created_at: '2026-10-09T14:00:00Z',
    ...fields,
  };
}

// An uploaded file that has finished processing, with two suggested topics
export const makeMaterial = (fields: Partial<Material> = {}): Material => ({
  id: 7,
  filename: 'notes.pdf',
  status: 'ready',
  stage: 'finding_topics',
  chunks_total: 3,
  chunks_done: 3,
  suggested_topics: ['Mitosis', 'Enzymes'],
  error: null,
  job_id: null,
  created_at: CREATED_AT,
  updated_at: CREATED_AT,
  ...fields,
});
