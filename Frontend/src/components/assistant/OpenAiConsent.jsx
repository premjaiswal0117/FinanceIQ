import React from 'react';

export function OpenAiConsent({ checked, onChange, disabled }) {
  return (
    <label className="openai-consent">
      <input type="checkbox" checked={checked} disabled={disabled}
        onChange={(event) => onChange(event.target.checked)} />
      <span>
        Use OpenAI for the next message. Your message, financial summaries, selected expense details,
        and savings goals may be sent to OpenAI.
      </span>
    </label>
  );
}
