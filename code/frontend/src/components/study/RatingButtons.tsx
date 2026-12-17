import type { Rating } from '../../api/types';
import { RATING_LABELS, RATINGS } from '../../study/constants';
import { formatInterval } from '../../study/formatInterval';

interface RatingButtonsProps {
  intervals?: Partial<Record<Rating, number>>; // seconds until due per rating; without them no interval shows
  disabled: boolean; // a review is in flight
  onRate: (rating: Rating) => void;
  suggested?: Rating; // typed mode's suggestion
}

/**
 * The four rating buttons, in RATINGS order, each with when the card would come back and its key,
 * 1 to 4. The suggested one gets a tag, ", suggested" in its accessible name, and focus when it
 * mounts, so Enter accepts it. The buttons mount at the reveal, so autoFocus is enough.
 */
export default function RatingButtons({ intervals, disabled, onRate, suggested }: RatingButtonsProps) {
  return <div className="rating-buttons" role="group" aria-label="Rate this card">
    {RATINGS.map((rating, index) => {
      const seconds = intervals?.[rating];
      const interval = seconds == null ? null : formatInterval(seconds);
      const key = String(index + 1);
      const isSuggested = rating === suggested;
      const name = [RATING_LABELS[rating], interval, isSuggested && 'suggested'].filter(Boolean).join(', ');
      return <button key={rating} type="button" disabled={disabled}
        className={`button secondary rating-button rating-${rating}${isSuggested ? ' rating-suggested' : ''}`}
        aria-label={name} aria-keyshortcuts={key} autoFocus={isSuggested}
        onClick={() => onRate(rating)}>
        {isSuggested && <span className="rating-suggested-tag" aria-hidden="true">Suggested</span>}
        <span className="rating-label">{RATING_LABELS[rating]}</span>
        {interval && <span className="rating-interval">{interval}</span>}
        <kbd className="rating-key" aria-hidden="true">{key}</kbd>
      </button>;
    })}
  </div>;
}
