import { Link } from 'react-router';

import { formatMoney } from '../services/api.js';

function CartContents({ cart, hasSelection }) {
  if (!hasSelection) {
    return <p className="muted">Your cart is empty.</p>;
  }

  if (!cart) {
    return <p className="muted">Calculating…</p>;
  }

  return (
    <table className="cart-table">
      <tbody>
        {cart.items.map((item) => (
          <tr key={item.productId}>
            <td>{`${item.name} × ${item.quantity}`}</td>
            <td className="num">{formatMoney(item.totalAmount, cart.currency)}</td>
          </tr>
        ))}
      </tbody>

      <tfoot>
        <tr>
          <th>Total</th>
          <th className="num">{formatMoney(cart.totalAmount, cart.currency)}</th>
        </tr>
      </tfoot>
    </table>
  );
}

export default function CartPanel({ cart, hasSelection, errorMessage }) {
  return (
    <aside className="panel" aria-labelledby="cart-title">
      <h2 id="cart-title">Cart</h2>

      <CartContents cart={cart} hasSelection={hasSelection} />

      {errorMessage && <p className="error">{errorMessage}</p>}

      {cart && hasSelection && (
        <Link className="button primary block" to="/checkout">
          Proceed to checkout
        </Link>
      )}
    </aside>
  );
}
