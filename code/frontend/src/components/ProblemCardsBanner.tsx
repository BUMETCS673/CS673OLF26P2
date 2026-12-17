import type { Id } from '../api/request';
import { plural } from '../plural';
import { useSuggestions } from '../suggestions/SuggestionsContext';
import '../problemCards.css';

interface ProblemCardsBannerProps {
  deckId: Id;
  onReview: () => void; // opens the review page
}

// The deck page's notice that suggestions are ready for this deck
export default function ProblemCardsBanner({ deckId, onReview }: ProblemCardsBannerProps) {
  const { ready } = useSuggestions();
  const suggestion = ready.find((item) => String(item.deck_id) === String(deckId));
  if (!suggestion) return null;

  return <section className="panel problem-cards-banner">
    <p>You keep forgetting {plural(suggestion.card_count, 'card')}. I have some suggestions.</p>
    <button type="button" className="button primary" onClick={onReview}>See suggestions</button>
  </section>;
}
