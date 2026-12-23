// Response shapes from the backend's Pydantic schemas (code/backend/app/schemas). Dates are ISO strings.

export type Rating = 'again' | 'hard' | 'good' | 'easy';
export type CardState = 'new' | 'learning' | 'review' | 'relearning';

export interface User {
  id: number;
  email: string;
  display_name: string | null;
  created_at: string;
}

export interface DueCounts {
  learning: number;
  review: number;
  new: number;
}

export interface Deck {
  id: number;
  name: string;
  description: string | null;
  card_count: number;
  due_counts: DueCounts;
  created_at: string;
  updated_at: string;
}

export interface Card {
  id: number;
  deck_id: number;
  front: string;
  back: string;
  state: CardState;
  due_at: string | null;
  origin: string;
  created_at: string;
  updated_at: string;
}

export interface StudyCard extends Card {
  intervals: Record<Rating, number>; // seconds until due, per rating
}

export type DueCards = Record<'learning' | 'review' | 'new', StudyCard[]>;

export interface CardDraft {
  front: string;
  back: string;
}

export type JobStatus = 'queued' | 'running' | 'done' | 'failed';

// One message on a job's event stream, and the shape of GET /api/jobs/:id
export interface JobEvent<Progress = Record<string, unknown>> {
  status: JobStatus;
  result?: Record<string, unknown> | null;
  error?: string | null;
  progress?: Progress | null;
}

export interface JobStarted {
  job_id: number;
}

export interface Candidate extends CardDraft {
  status: 'pending' | 'accepted' | 'rejected';
  card_id?: number;
}

export interface Generation {
  id: number;
  deck_id: number;
  mode: string;
  prompt: string | null;
  source_filename: string | null;
  requested_count: number;
  model: string;
  verification: string | null;
  empty: boolean;
  candidates: Candidate[];
  created_at: string;
}

// A generation with each candidate's position, which accept and reject refer to
export interface IndexedGeneration extends Generation {
  cards: (Candidate & { index: number })[];
}

export interface Accepted {
  cards: Card[];
  generation: Generation;
}

export interface TutorMessage {
  role: string;
  text: string;
  error: boolean;
}

export interface TutorView {
  enabled: boolean;
  status: string;
  messages: TutorMessage[];
  proposal: { id: string; cards: CardDraft[]; verification: string | null } | null;
}

export interface Material {
  id: number;
  filename: string;
  status: string;
  stage: string;
  chunks_total: number;
  chunks_done: number;
  suggested_topics: string[] | null;
  error: string | null;
  job_id: number | null;
  created_at: string;
  updated_at: string;
}

export interface ApiToken {
  id: number;
  name: string;
  created_at: string;
  last_used_at: string | null;
  expires_at: string | null;
}

export interface ApiTokenCreated extends ApiToken {
  token: string; // shown once
}

export interface ConnectedApp {
  client_id: string;
  name: string | null;
  connected_at: string;
  last_used_at: string | null;
}

export interface Consent {
  client_name: string;
  redirect_host: string;
}

export interface ConsentResult {
  redirect_url: string;
}

export interface FixOption {
  kind: string;
  reason: string;
  cards: CardDraft[];
}

export interface Recommendation {
  card_id: number;
  front: string;
  back: string;
  lapses: number;
  options: FixOption[];
}

// An option's index, "remove", or null to keep the card
export interface ProblemCardDecision {
  card_id: number;
  option: number | 'remove' | null;
}

export interface ProblemCardReview {
  id: number;
  deck_id: number;
  status: string;
  verification: string | null;
  shared_cause: string | null;
  recommendations: Recommendation[];
  decisions: { card_id: number; kind: string | null; new_card_ids: number[] }[] | null;
  created_at: string;
  completed_at: string | null;
}

export interface ReadySuggestion {
  review_id: number;
  deck_id: number;
  deck_name: string;
  card_count: number;
}

export interface ProblemCardSummary {
  processing: boolean;
  ready: ReadySuggestion[];
}
