import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';

import { api, formatMoney } from '../services/api.js';
import { store } from '../services/store.js';
import { selectedItems, syncCart } from '../services/cart-service.js';
import { createClickToPay, ClickToPayErrorCode } from '../ctp/ctp-adapter.js';
import OrderSummary from '../components/OrderSummary.jsx';
import ManualEntryForm from '../components/ManualEntryForm.jsx';
import CheckoutResult from '../components/CheckoutResult.jsx';

// UX guide: the "Enter card manually" button appears 3300 ms after the card loader starts.
const MANUAL_ENTRY_TOGGLE_DELAY_MILLISECONDS = 3300;

function PendingRecordNotice({ recordStatus, onRetry }) {
  if (recordStatus?.state === 'saving') {
    return <div className="warning"><p>Recording the previous checkout…</p></div>;
  }

  if (recordStatus?.state === 'saved') {
    return <div className="warning"><p>The previous checkout has been recorded.</p></div>;
  }

  if (recordStatus?.state === 'failed') {
    return (
      <div className="warning">
        <p>The checkout could not be recorded. {recordStatus.message}</p>
        {recordStatus.onRetry && (
          <button type="button" onClick={recordStatus.onRetry}>Retry recording</button>
        )}
      </div>
    );
  }

  return (
    <div className="warning">
      <p>A previous Click to Pay checkout has not been recorded yet.</p>
      <button type="button" onClick={onRetry}>Retry recording</button>
    </div>
  );
}

export default function CheckoutPage() {
  // loading | ready | empty | failed
  const [loadState, setLoadState] = useState({ status: 'loading', message: '' });
  const [cart, setCart] = useState(null);
  const [clickToPayConfig, setClickToPayConfig] = useState(null);

  // idle: payment method shown, active: Click to Pay running, completed: output shown
  const [phase, setPhase] = useState('idle');
  const [statusText, setStatusText] = useState('');
  const [clickToPayErrorMessage, setClickToPayErrorMessage] = useState('');
  const [consumerStatus, setConsumerStatus] = useState(null);
  const [manualEntryVisible, setManualEntryVisible] = useState(false);
  const [manualEntryToggleVisible, setManualEntryToggleVisible] = useState(false);

  const [checkoutResult, setCheckoutResult] = useState(null);
  const [recordStatus, setRecordStatus] = useState(null);
  const [pendingRecordShown, setPendingRecordShown] = useState(() => Boolean(store.getPendingRecord()));

  const clickToPayContainer = useRef(null);
  const clickToPay = useRef(null);
  const manualEntryToggleTimer = useRef(null);

  const amountLabel = cart ? formatMoney(cart.totalAmount, cart.currency) : '';


  useEffect(() => {
    document.title = 'Checkout — Electro Shop';

    const items = selectedItems(store.getSelection());
    if (items.length === 0) {
      setLoadState({ status: 'empty', message: 'Your cart is empty.' });
      return undefined;
    }

    let ignore = false;

    Promise.all([syncCart(items), api.getConfig()])
      .then(([pricedCart, config]) => {
        if (ignore) return;

        setCart(pricedCart);
        setClickToPayConfig(config.clickToPay);
        setLoadState({ status: 'ready', message: '' });
      })
      .catch((error) => {
        if (!ignore) {
          setLoadState({ status: 'failed', message: `The checkout failed to load: ${error.message}` });
        }
      });

    return () => {
      ignore = true;
    };
  }, []);


  useEffect(() => {
    if (!clickToPayConfig) return undefined;

    const clickToPayInstance = createClickToPay({
      config: clickToPayConfig,
      container: clickToPayContainer.current,
      onStatus: setStatusText,
      onConsumerStatus: (status) => {
        setConsumerStatus(status);

        // Consumer without a profile or without cards: open the manual entry form right away.
        if (status?.manualCardEntryMandatory) openManualEntry();
      },
    });

    clickToPay.current = clickToPayInstance;

    return () => {
      clearTimeout(manualEntryToggleTimer.current);
      clickToPayInstance.destroy();
      clickToPay.current = null;
    };
  }, [clickToPayConfig]);

  function openManualEntry() {
    clearTimeout(manualEntryToggleTimer.current);
    setManualEntryToggleVisible(false);
    setManualEntryVisible(true);

    // UX guide: the component button switches to the secondary (outlined) style while the form is open.
    clickToPay.current?.setButtonStyle('OUTLINED');
  }

  function closeClickToPay() {
    clearTimeout(manualEntryToggleTimer.current);
    clickToPay.current?.destroy();

    setManualEntryVisible(false);
    setManualEntryToggleVisible(false);
    setConsumerStatus(null);
    setStatusText('');
  }

  async function startCheckout() {
    setCheckoutResult(null);
    setRecordStatus(null);
    setClickToPayErrorMessage('');
    setPhase('active');

    let result;

    try {
      const started = clickToPay.current.start({
        transaction: { amount: cart.totalAmount, currency: cart.currency, cartId: cart.cartId },
      });

      manualEntryToggleTimer.current = setTimeout(
        () => setManualEntryToggleVisible(true),
        MANUAL_ENTRY_TOGGLE_DELAY_MILLISECONDS,
      );

      result = await started;
    } catch (error) {
      closeClickToPay();
      setPhase('idle');

      const prefix =
        error.code === ClickToPayErrorCode.CANCELLED ? 'Checkout cancelled.' : 'Click to Pay error.';
      setClickToPayErrorMessage(`${prefix} ${error.message} You can try again.`);
      return;
    }

    closeClickToPay();
    setPhase('completed');
    setCheckoutResult(result);

    // The purchase is finished, so the cart is emptied right away. A failed recording is retried
    // with the pending cartId and key, which are kept separately.
    const { cartId } = cart;
    store.setPendingRecord({ cartId, idempotencyKey: crypto.randomUUID() });
    store.clearCheckout();

    await recordCompletion(cartId);
  }


  /** Records the successful checkout; retries reuse the same key and never start a new SDK checkout. */
  async function recordCompletion(cartId) {
    const pendingRecord = store.getPendingRecord();
    const idempotencyKey =
      pendingRecord?.cartId === cartId
        ? pendingRecord.idempotencyKey
        : crypto.randomUUID();
    store.setPendingRecord({ cartId, idempotencyKey });

    setRecordStatus({ state: 'saving' });

    try {
      const payment = await api.recordPayment(cartId, idempotencyKey);

      store.setPendingRecord(null);
      setRecordStatus({ state: 'saved', payment });
    } catch (error) {
      const retryable = error.status === 0 || error.status >= 500;
      if (!retryable) store.setPendingRecord(null);

      setRecordStatus({
        state: 'failed',
        message: error.message,
        onRetry: retryable ? () => recordCompletion(cartId) : null,
      });
    }
  }

  function retryPendingRecord() {
    const pendingRecord = store.getPendingRecord();

    if (pendingRecord) recordCompletion(pendingRecord.cartId);
    else setPendingRecordShown(false);
  }


  const ready = loadState.status === 'ready' && cart;

  return (
    <main className="checkout-page">
      <h1>Checkout</h1>

      {pendingRecordShown && !checkoutResult && (
        <PendingRecordNotice recordStatus={recordStatus} onRetry={retryPendingRecord} />
      )}

      <section className="receipt" aria-labelledby="receipt-title">
        <div className="receipt-head">
          <h2 id="receipt-title">Order summary</h2>
          {ready && phase === 'idle' && <Link to="/">Edit cart</Link>}
        </div>

        {loadState.status === 'loading' && <p className="muted">Loading…</p>}

        {(loadState.status === 'empty' || loadState.status === 'failed') && (
          <>
            <p className="muted">{loadState.message}</p>
            <Link to="/">Back to the shop</Link>
          </>
        )}

        {ready && <OrderSummary cart={cart} />}
      </section>

      {ready && (
        <section className="payment" aria-labelledby="payment-title" hidden={phase === 'completed'}>
          {/* The payment method choice is hidden while the Click to Pay component is open. */}
          {phase === 'idle' && (
            <>
              <h2 id="payment-title">Payment method</h2>

              <label className="method selected">
                <input type="radio" name="method" value="card" defaultChecked />
                <img src="/images/ctp-helper.svg" alt="Click to Pay enabled" className="method-icon" />
                <span className="method-label">Click to Pay</span>
                <img src="/images/mastercard.svg" alt="Mastercard" className="method-brand" />
              </label>

              <button type="button" className="button primary block pay" onClick={startCheckout}>
                Pay {amountLabel}
              </button>
            </>
          )}

          {phase === 'active' && <h2 id="payment-title">Click to Pay</h2>}

          <p className="muted center" aria-live="polite">{statusText}</p>

          <div hidden={phase !== 'active'}>
            {/* The SDK places the <click-to-pay> element here; React does not render its content. */}
            <div ref={clickToPayContainer} className="ctp-container" />

            {manualEntryToggleVisible && !manualEntryVisible && (
              <div>
                <div className="separator"><span>OR</span></div>
                <button type="button" className="button outline block" onClick={openManualEntry}>
                  Enter card manually
                </button>
              </div>
            )}

            {manualEntryVisible && (
              <ManualEntryForm
                consumerStatus={consumerStatus}
                amountLabel={amountLabel}
                getComplianceUrls={() => clickToPay.current?.getMastercardComplianceUrls()}
                onSubmit={(checkoutParameters) => clickToPay.current.checkoutWithCard(checkoutParameters)}
                onShowInfo={() => clickToPay.current?.showExplanationModal()}
              />
            )}

            <button type="button" className="link cancel" onClick={() => clickToPay.current?.cancel()}>
              Cancel and return to payment methods
            </button>
          </div>

          {clickToPayErrorMessage && <p className="error">{clickToPayErrorMessage}</p>}
        </section>
      )}

      {checkoutResult && <CheckoutResult result={checkoutResult} recordStatus={recordStatus} />}
    </main>
  );
}
