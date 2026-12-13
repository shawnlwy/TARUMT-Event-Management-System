/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: Interactive and read-only 1-to-5 star rating widget.
 */

import { useState } from 'react';

export default function StarRating({ value = 0, onChange, readOnly = false, size = 'md' }) {
  const [hovered, setHovered] = useState(0);
  const sizes = { sm: '1rem', md: '1.5rem', lg: '2rem' };
  const fontSize = sizes[size] || sizes.md;
  const activeValue = !readOnly && hovered > 0 ? hovered : Math.round(value);

  return (
    <div
      className="star-rating"
      role={readOnly ? 'img' : 'radiogroup'}
      aria-label={`Rating ${value} out of 5`}
      onMouseLeave={() => !readOnly && setHovered(0)}
    >
      {[1, 2, 3, 4, 5].map((star) => {
        const active = star <= activeValue;
        const isHoverPreview = !readOnly && hovered > 0 && star <= hovered;
        return (
          <button
            key={star}
            type="button"
            className={`star-btn ${active ? 'star-active' : ''} ${isHoverPreview ? 'star-hover' : ''}`}
            style={{ fontSize, cursor: readOnly ? 'default' : 'pointer' }}
            disabled={readOnly}
            onMouseEnter={() => !readOnly && setHovered(star)}
            onFocus={() => !readOnly && setHovered(star)}
            onBlur={() => !readOnly && setHovered(0)}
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
