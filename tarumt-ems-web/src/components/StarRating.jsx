/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: Interactive and read-only 1-to-5 star rating widget.
 */

export default function StarRating({ value = 0, onChange, readOnly = false, size = 'md' }) {
  const sizes = { sm: '1rem', md: '1.5rem', lg: '2rem' };
  const fontSize = sizes[size] || sizes.md;

  return (
    <div className="star-rating" role={readOnly ? 'img' : 'radiogroup'} aria-label={`Rating ${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((star) => {
        const active = star <= Math.round(value);
        return (
          <button
            key={star}
            type="button"
            className={`star-btn ${active ? 'star-active' : ''}`}
            style={{ fontSize, cursor: readOnly ? 'default' : 'pointer' }}
            disabled={readOnly}
            onClick={() => !readOnly && onChange && onChange(star)}
            aria-label={`${star} star${star > 1 ? 's' : ''}`}
          >
            ★
          </button>
        );
      })}
    </div>
  );
}
