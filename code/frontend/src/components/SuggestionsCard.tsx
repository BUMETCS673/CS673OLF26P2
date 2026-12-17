import { plural } from '../plural';
import { useSuggestions } from '../suggestions/SuggestionsContext';
import '../problemCards.css';

// The home page's list of ready suggestions, across all decks
export default function SuggestionsCard({ onReview }: { onReview: (deckId: number) => void }) {
  const { ready } = useSuggestions();
  if (ready.length === 0) return null;

  return <section className="panel problem-cards-home" aria-labelledby="suggestions-heading">
    <h2 id="suggestions-heading">Suggestions for you</h2>
    <ul>
      {ready.map((item) => <li key={item.review_id}>
        <span>{item.deck_name}: {plural(item.card_count, 'card')}</span>
        <button type="button" className="button secondary"
          aria-label={`Review suggestions for ${item.deck_name}`}
          onClick={() => onReview(item.deck_id)}>Review</button>
      </li>)}
    </ul>
  </section>;
}
