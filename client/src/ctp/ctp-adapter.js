// The only module that knows about the G+D Netcetera Click to Pay SDK (version 5.0.0,
// https://srci-docs.prod.srci.cloud.netcetera.com/). It does not depend on React.
//
// The SDK is the <click-to-pay> web component. It is configured through attributes and
// properties (config, transactionamount) and reports the outcome through events. For manual
// card entry the application renders the form and calls checkout() on the same element.
//
// start() resolves with { flow: 'SAVED_CARD' | 'NEW_CARD', outputLabel, output, creditCardBrand,
// completedAt } for both flows; amounts are passed in minor units.

export const ClickToPayErrorCode = Object.freeze({
  NOT_CONFIGURED: 'SDK_NOT_CONFIGURED',
  LOAD_FAILED: 'SDK_LOAD_FAILED',
  CANCELLED: 'CANCELLED',
  SDK_ERROR: 'SDK_ERROR',
});

export class ClickToPayError extends Error {
  constructor(code, message, detail) {
    super(message);
    this.code = code;
    this.detail = detail;
  }
}

// Mastercard: without this value (or if the issuer does not support tokenization) a PAN payload is returned.
const MASTERCARD_DYNAMIC_DATA_TYPE = 'CARD_APPLICATION_CRYPTOGRAM_SHORT_FORM';
const OUTPUT_FIELD = 'checkoutResponseSignature';
const CANCELLED_BY_USER_MESSAGE = 'The Click to Pay checkout was cancelled by the user.';

let sdkLoadPromise = null;

function loadSdkScript(url) {
  if (customElements.get('click-to-pay')) return Promise.resolve();

  if (!sdkLoadPromise) {
    sdkLoadPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = url;
      script.onload = () => customElements.whenDefined('click-to-pay').then(resolve);
      script.onerror = () => {
        sdkLoadPromise = null;
        script.remove();
        reject(new ClickToPayError(ClickToPayErrorCode.LOAD_FAILED, `Failed to load the SDK script: ${url}`));
      };
      document.head.appendChild(script);
    });
  }

  return sdkLoadPromise;
}

/** Converts minor units to a dot-separated decimal string, e.g. 9980 -> "99.80". */
export function toDecimalAmount(amountInMinorUnits) {
  return (amountInMinorUnits / 100).toFixed(2);
}

function buildSchemeConfig(config) {
  return {
    mastercard: {
      srcInitiatorId: config.srcInitiatorId,
      srciDpaId: config.srciDpaId,
      dpaData: {
        dpaName: config.dpaName,
        dpaPresentationName: config.dpaName,
      },
      dpaTransactionOptions: {
        dpaLocale: config.locale,
        dpaBillingPreference: 'NONE',
        dpaShippingPreference: 'NONE',
        paymentOptions: { dynamicDataType: MASTERCARD_DYNAMIC_DATA_TYPE },
      },
    },
  };
}

function describeSdkError(detail) {
  if (!detail) return 'Unknown SDK error.';
  if (typeof detail === 'string') return detail;

  const reason = detail.reason ?? detail.error?.reason;
  const message = detail.message ?? detail.error?.message;
  return [reason, message].filter(Boolean).join(': ') || JSON.stringify(detail);
}

export function createClickToPay({ config, container, onStatus = () => {}, onConsumerStatus = () => {} }) {
  let clickToPayElement = null;
  let pendingCheckout = null; // { resolve, reject } while a checkout is in progress

  const isConfigured = () => Boolean(config?.sdkUrl && config?.srcInitiatorId && config?.srciDpaId);

  function completeCheckout(result) {
    if (!pendingCheckout) return;
    const { resolve } = pendingCheckout;
    pendingCheckout = null;
    resolve(result);
  }

  function failCheckout(error) {
    if (!pendingCheckout) return;
    const { reject } = pendingCheckout;
    pendingCheckout = null;
    reject(error);
  }

  function toResult(flow, checkoutResponse) {
    return {
      flow,
      outputLabel: OUTPUT_FIELD,
      output: checkoutResponse[OUTPUT_FIELD],
      creditCardBrand: checkoutResponse.creditCardBrand,
      completedAt: new Date().toISOString(),
    };
  }

  /** Handles a CheckoutResponse (from the paymentSuccess event or the checkout() method). */
  function handleCheckoutResponse(flow, checkoutResponse) {
    const userAction = checkoutResponse?.userAction;

    if (userAction === 'COMPLETE' && checkoutResponse[OUTPUT_FIELD]) {
      return completeCheckout(toResult(flow, checkoutResponse));
    }

    if (userAction === 'CANCEL') {
      return failCheckout(new ClickToPayError(ClickToPayErrorCode.CANCELLED, CANCELLED_BY_USER_MESSAGE, checkoutResponse));
    }

    return failCheckout(
      new ClickToPayError(
        ClickToPayErrorCode.SDK_ERROR,
        `The checkout did not complete (userAction: ${userAction}).`,
        checkoutResponse,
      ),
    );
  }

  function createClickToPayElement(transaction) {
    const element = document.createElement('click-to-pay');

    element.setAttribute('locale', config.locale);
    element.setAttribute('sandbox', String(config.environment !== 'production'));
    element.setAttribute('dcfopeningbehaviour', 'full');
    element.setAttribute('dpapresentationname', config.dpaName);
    if (config.debugLogs) element.setAttribute('debuglogs', 'true');

    // Complex properties can only be set programmatically.
    element.config = buildSchemeConfig(config);
    element.transactionamount = {
      amount: toDecimalAmount(transaction.amount),
      currencyCode: transaction.currency,
    };

    element.addEventListener('consumerStatus', (event) => {
      onConsumerStatus(event.detail);
    });

    element.addEventListener('paymentSuccess', (event) => {
      handleCheckoutResponse('SAVED_CARD', event.detail);
    });

    element.addEventListener('paymentError', (event) => {
      const message = describeSdkError(event.detail);
      failCheckout(
        new ClickToPayError(ClickToPayErrorCode.SDK_ERROR, message, event.detail),
      );
    });

    element.addEventListener('generalEvents', (event) => {
      if (event.detail === 'ON_DCF_CANCEL') {
        failCheckout(
          new ClickToPayError(ClickToPayErrorCode.CANCELLED, CANCELLED_BY_USER_MESSAGE),
        );
      } else if (event.detail === 'ON_DCF_CHANGE_CARD') {
        onStatus('Card selection has been reopened.');
      }
    });

    return element;
  }

  async function start({ transaction }) {
    if (pendingCheckout) {
      throw new ClickToPayError(ClickToPayErrorCode.SDK_ERROR, 'A Click to Pay checkout is already in progress.');
    }

    if (!isConfigured()) {
      throw new ClickToPayError(
        ClickToPayErrorCode.NOT_CONFIGURED,
        'The Click to Pay SDK is not configured. Set CTP_SRC_INITIATOR_ID and CTP_SRCI_DPA_ID in the .env file.',
      );
    }

    onStatus('Loading the Click to Pay SDK…');
    await loadSdkScript(config.sdkUrl);

    destroy();
    const result = new Promise((resolve, reject) => {
      pendingCheckout = { resolve, reject };
    });

    clickToPayElement = createClickToPayElement(transaction);
    container.append(clickToPayElement);
    onStatus('');

    return result;
  }

  /**
   * Manual entry: card/consumer enrollment and checkout in a single step (SDK Checkout API).
   * Card data goes only to the SDK and never to our backend.
   */
  async function checkoutWithCard({ card, profileDetails, skipVerificationNextTime }) {
    if (!clickToPayElement || !pendingCheckout) {
      throw new ClickToPayError(ClickToPayErrorCode.SDK_ERROR, 'The Click to Pay component has not been started.');
    }

    const checkoutParameters = { card };
    if (profileDetails) checkoutParameters.profileDetails = profileDetails;
    if (skipVerificationNextTime) checkoutParameters.skipVerificationNextTime = true;

    onStatus('Processing the card through Click to Pay…');
    try {
      const checkoutResponse = await clickToPayElement.checkout(checkoutParameters);
      handleCheckoutResponse('NEW_CARD', checkoutResponse);
    } catch (error) {
      // A manual entry error does not end the whole flow; the user can correct the data.
      throw new ClickToPayError(ClickToPayErrorCode.SDK_ERROR, describeSdkError(error), error);
    } finally {
      onStatus('');
    }
  }

  /** Sets the component button style: 'FILLED' (default) or 'OUTLINED'. */
  function setButtonStyle(style) {
    clickToPayElement?.setAttribute('buttonstyle', style);
  }

  /** Opens the SDK's Click to Pay explanation modal (follows the scheme UX guidelines). */
  function showExplanationModal() {
    clickToPayElement?.displayClickToPayExplanationModal?.();
  }

  /** Mastercard Terms and Privacy Notice URLs from the SDK Compliance Resource API. */
  function getMastercardComplianceUrls() {
    try {
      return clickToPayElement?.getComplianceResourceURLsForMastercard?.() ?? null;
    } catch {
      return null;
    }
  }

  function cancel() {
    destroy();
    failCheckout(new ClickToPayError(ClickToPayErrorCode.CANCELLED, 'The Click to Pay checkout was cancelled.'));
  }

  function destroy() {
    // The documentation names no teardown method; the component is removed from the DOM.
    clickToPayElement?.remove();
    clickToPayElement = null;
  }

  return {
    isConfigured,
    start,
    checkoutWithCard,
    setButtonStyle,
    showExplanationModal,
    getMastercardComplianceUrls,
    cancel,
    destroy,
  };
}
