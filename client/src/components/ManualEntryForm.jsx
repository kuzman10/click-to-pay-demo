// Manual card entry form, built by the integrator as described in the Netcetera UX Integration Guide:
//  1. card information (number, MM/YY, CVV) with a Pay button that stays inactive until filled in;
//  2. the Click to Pay checkbox, shown once the card information is complete (Mastercard text);
//  3. profile details, shown for a new or not yet validated Mastercard consumer.
// The values are passed to the SDK checkout() method; they are never stored or sent to our server.
import { useEffect, useRef, useState } from 'react';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const COUNTRIES = [
  ['RS', 'Serbia'],
  ['AT', 'Austria'],
  ['BA', 'Bosnia and Herzegovina'],
  ['HR', 'Croatia'],
  ['DE', 'Germany'],
  ['ME', 'Montenegro'],
  ['MK', 'North Macedonia'],
  ['SI', 'Slovenia'],
  ['CH', 'Switzerland'],
  ['GB', 'United Kingdom'],
  ['US', 'United States'],
];

const INITIAL_VALUES = {
  cardNumber: '',
  expiry: '',
  securityCode: '',
  enroll: true,
  email: '',
  country: '',
  firstName: '',
  lastName: '',
  phoneCountryCode: '+381',
  phoneNumber: '',
  rememberMe: false,
};

const onlyDigits = (value) => String(value ?? '').replace(/\D/g, '');

/** Luhn checksum used by payment card numbers. */
function passesLuhnCheck(cardNumber) {
  let sum = 0;

  for (let position = 0; position < cardNumber.length; position++) {
    let digit = Number(cardNumber[cardNumber.length - 1 - position]);

    if (position % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }

    sum += digit;
  }

  return sum % 10 === 0;
}

function isMastercard(cardNumber) {
  const firstTwoDigits = Number(cardNumber.slice(0, 2));
  const firstFourDigits = Number(cardNumber.slice(0, 4));

  return (
    (firstTwoDigits >= 51 && firstTwoDigits <= 55) ||
    (firstFourDigits >= 2221 && firstFourDigits <= 2720)
  );
}

/** Groups the card number in blocks of four digits. */
function formatCardNumber(value) {
  return onlyDigits(value)
    .slice(0, 19)
    .replace(/(\d{4})(?=\d)/g, '$1 ');
}

/** Inserts the slash in MM/YY. */
function formatExpiry(value) {
  const expiryDigits = onlyDigits(value).slice(0, 4);

  return expiryDigits.length > 2
    ? `${expiryDigits.slice(0, 2)}/${expiryDigits.slice(2)}`
    : expiryDigits;
}

/** Form state derived from the input values and the consumerStatus event. */
function deriveFormState(values, consumerStatus) {
  const cardNumber = onlyDigits(values.cardNumber);
  const [expiryMonth = '', expiryYear = ''] = values.expiry.split('/').map(onlyDigits);
  const securityCode = onlyDigits(values.securityCode);

  const cardComplete =
    cardNumber.length >= 13 &&
    cardNumber.length <= 19 &&
    passesLuhnCheck(cardNumber) &&
    /^(0[1-9]|1[0-2])$/.test(expiryMonth) &&
    /^\d{2}$/.test(expiryYear) &&
    /^\d{3,4}$/.test(securityCode);

  const mastercard = isMastercard(cardNumber);

  // Mastercard needs profile details unless the consumer already has a validated Mastercard profile.
  const validatedMastercardProfile = Boolean(
    consumerStatus?.hasBeenValidated && consumerStatus?.hasProfileInSchemes?.includes('Mastercard'),
  );
  const showEnroll = cardComplete && mastercard;
  const showProfile = showEnroll && values.enroll && !validatedMastercardProfile;

  const email = values.email.trim();
  const countryCode = onlyDigits(values.phoneCountryCode);
  const phoneNumber = onlyDigits(values.phoneNumber);

  const profileComplete =
    EMAIL_PATTERN.test(email) &&
    countryCode.length >= 1 &&
    countryCode.length <= 4 &&
    phoneNumber.length >= 4 &&
    phoneNumber.length <= 14;

  return {
    cardNumber,
    expiryMonth,
    expiryYear,
    securityCode,
    cardComplete,
    mastercard,
    showEnroll,
    showProfile,
    email,
    countryCode,
    phoneNumber,
    profileComplete,
  };
}

function buildCheckoutParameters(values, formState) {
  const checkoutParameters = {
    card: {
      primaryAccountNumber: formState.cardNumber,
      panExpirationMonth: formState.expiryMonth,
      panExpirationYear: formState.expiryYear,
      cardSecurityCode: formState.securityCode,
    },
  };

  if (formState.showProfile) {
    const firstName = values.firstName.trim();
    const lastName = values.lastName.trim();

    const profileDetails = {
      email: formState.email,
      mobileNumber: { countryCode: formState.countryCode, phoneNumber: formState.phoneNumber },
    };

    if (firstName) profileDetails.firstName = firstName;
    if (lastName) profileDetails.lastName = lastName;
    if (firstName && lastName) profileDetails.fullName = `${firstName} ${lastName}`;
    if (values.country) profileDetails.country = values.country;

    checkoutParameters.profileDetails = profileDetails;
    if (values.rememberMe) checkoutParameters.skipVerificationNextTime = true;
  }

  return checkoutParameters;
}

export default function ManualEntryForm({
  consumerStatus,
  amountLabel,
  getComplianceUrls,
  onSubmit,
  onShowInfo,
}) {
  const [values, setValues] = useState(INITIAL_VALUES);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [complianceUrls] = useState(() => getComplianceUrls());
  const cardNumberInput = useRef(null);

  useEffect(() => {
    cardNumberInput.current?.focus();
  }, []);

  // Prefill the email address the component already knows about.
  useEffect(() => {
    const identity = consumerStatus?.consumerIdentity;
    if (identity?.identityType !== 'EMAIL_ADDRESS') return;

    setValues((currentValues) =>
      currentValues.email ? currentValues : { ...currentValues, email: identity.identityValue },
    );
  }, [consumerStatus]);

  const formState = deriveFormState(values, consumerStatus);

  const payLabel =
    formState.showEnroll && values.enroll
      ? `Save card to Click to Pay and pay ${amountLabel}`
      : `Pay ${amountLabel}`;

  const payDisabled =
    busy || !formState.cardComplete || (formState.showProfile && !formState.profileComplete);

  function updateValue(name, value) {
    setValues((currentValues) => ({ ...currentValues, [name]: value }));
  }

  function handleChange(event) {
    const { name, type, checked, value } = event.target;
    updateValue(name, type === 'checkbox' ? checked : value);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage('');

    if (!formState.cardComplete) return;

    if (!formState.mastercard || !values.enroll) {
      setErrorMessage(
        'Without saving the card to Click to Pay it would be processed as a regular card payment ' +
          'by the payment service provider, which is outside the scope of this demo.',
      );
      return;
    }

    setBusy(true);

    try {
      await onSubmit(buildCheckoutParameters(values, formState));
    } catch (error) {
      setErrorMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="manual-entry" noValidate onSubmit={handleSubmit}>
      <div className="separator"><span>OR</span></div>

      <label className="field">
        Card number
        <input
          ref={cardNumberInput}
          name="cardNumber"
          inputMode="numeric"
          autoComplete="cc-number"
          placeholder="Card number"
          value={values.cardNumber}
          onChange={(event) => updateValue('cardNumber', formatCardNumber(event.target.value))}
        />
      </label>

      <div className="row">
        <label className="field grow">
          Expiration date (MM/YY)
          <input
            name="expiry"
            inputMode="numeric"
            autoComplete="cc-exp"
            placeholder="Expires (MM/YY)"
            maxLength={5}
            value={values.expiry}
            onChange={(event) => updateValue('expiry', formatExpiry(event.target.value))}
          />
        </label>

        <label className="field cvv">
          CVV
          <input
            name="securityCode"
            inputMode="numeric"
            autoComplete="cc-csc"
            placeholder="CVV"
            maxLength={4}
            value={values.securityCode}
            onChange={handleChange}
          />
        </label>
      </div>

      {formState.cardComplete && !formState.mastercard && (
        <p className="muted small">Only Mastercard is enabled for Click to Pay in this demo.</p>
      )}

      {formState.showEnroll && (
        <label className="check enroll">
          <input type="checkbox" name="enroll" checked={values.enroll} onChange={handleChange} />
          <img src="/images/ctp-mark.svg" alt="" className="ctp-mark" />
          <span>
            Save my information with Mastercard{' '}
            <button type="button" className="link" onClick={onShowInfo}>Click to Pay</button>{' '}
            for fast, secure checkout
          </span>
        </label>
      )}

      {formState.showProfile && (
        <fieldset className="profile">
          <legend className="visually-hidden">Click to Pay profile</legend>

          <label className="field">
            Email address
            <input
              type="email"
              name="email"
              autoComplete="email"
              value={values.email}
              onChange={handleChange}
            />
          </label>

          <label className="field">
            Country (optional)
            <select name="country" autoComplete="country" value={values.country} onChange={handleChange}>
              <option value="" />
              {COUNTRIES.map(([countryCode, countryName]) => (
                <option key={countryCode} value={countryCode}>{countryName}</option>
              ))}
            </select>
          </label>

          <div className="row">
            <label className="field grow">
              First name (optional)
              <input
                name="firstName"
                autoComplete="given-name"
                value={values.firstName}
                onChange={handleChange}
              />
            </label>

            <label className="field grow">
              Last name (optional)
              <input
                name="lastName"
                autoComplete="family-name"
                value={values.lastName}
                onChange={handleChange}
              />
            </label>
          </div>

          <div className="row">
            <label className="field code">
              Country code
              <input
                name="phoneCountryCode"
                inputMode="numeric"
                maxLength={5}
                value={values.phoneCountryCode}
                onChange={handleChange}
              />
            </label>

            <label className="field grow">
              Mobile number
              <input
                name="phoneNumber"
                inputMode="tel"
                autoComplete="tel-national"
                value={values.phoneNumber}
                onChange={handleChange}
              />
            </label>
          </div>

          <p className="small muted">
            Your email or mobile number will be used to verify you. Message/data rates may apply.
          </p>

          <label className="check">
            <input
              type="checkbox"
              name="rememberMe"
              checked={values.rememberMe}
              onChange={handleChange}
            />
            <span>Remember me in this browser</span>
            <span className="tooltip" tabIndex={0} aria-label="About remember me">
              i
              <span role="tooltip">
                When remembered you&apos;ll skip verification and securely access your saved cards when
                paying with Click to Pay. Not recommended for public or shared devices because this uses
                cookies.
              </span>
            </span>
          </label>

          <p className="small muted">
            By continuing, you agree to Mastercard&apos;s{' '}
            <a href={complianceUrls?.termsAndConditionsUrl} target="_blank" rel="noopener">Terms</a>{' '}
            and understand your data will be processed according to the{' '}
            <a href={complianceUrls?.privacyPolicyUrl} target="_blank" rel="noopener">Privacy Notice</a>.
          </p>
        </fieldset>
      )}

      {errorMessage && <p className="error">{errorMessage}</p>}

      <button type="submit" className="button primary block pay" disabled={payDisabled}>
        {payLabel}
      </button>
    </form>
  );
}
