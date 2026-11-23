// Displays the Click to Pay output. The output only lives in page memory.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';

import { formatDateTime } from '../services/api.js';

const FLOW_LABELS = { SAVED_CARD: 'Saved card', NEW_CARD: 'Manually entered card' };
const COPY_LABEL = 'Copy output';
const COPY_LABEL_RESET_MILLISECONDS = 1500;

export default function CheckoutResult({ result, recordStatus }) {
  const [copyLabel, setCopyLabel] = useState(COPY_LABEL);
  const section = useRef(null);

  const output =
    typeof result.output === 'string' ? result.output : JSON.stringify(result.output, null, 2);

  useEffect(() => {
    section.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  async function copyOutput() {
    try {
      await navigator.clipboard.writeText(output);
      setCopyLabel('Copied');
    } catch {
      setCopyLabel('Copy failed');
    }

    setTimeout(() => setCopyLabel(COPY_LABEL), COPY_LABEL_RESET_MILLISECONDS);
  }

  return (
    <section ref={section} className="result" aria-labelledby="result-title">
      <div className="result-head">
        <h2 id="result-title">Click to Pay checkout completed</h2>
        <Link to="/" className="back-link">← Return to shop</Link>
      </div>

      <p className="muted">
        Not stored. In a live integration, this output would go to the payment provider for authorization.
      </p>

      <dl className="meta">
        <dt>Flow</dt>
        <dd>{FLOW_LABELS[result.flow] ?? result.flow}</dd>
        <dt>Card scheme</dt>
        <dd>{result.creditCardBrand ?? '—'}</dd>
        <dt>Completed</dt>
        <dd>{formatDateTime(result.completedAt)}</dd>
      </dl>

      <pre className="output">{output}</pre>

      <button type="button" onClick={copyOutput}>{copyLabel}</button>

      {/* Recording runs silently; only a failure is shown, with a retry when it makes sense. */}
      {recordStatus?.state === 'failed' && (
        <div className="record record-failed">
          The checkout could not be recorded. {recordStatus.message}{' '}
          {recordStatus.onRetry && (
            <button type="button" onClick={recordStatus.onRetry}>Retry</button>
          )}
        </div>
      )}
    </section>
  );
}
