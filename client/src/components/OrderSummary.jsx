import { formatMoney } from '../services/api.js';

export default function OrderSummary({ cart }) {
  return (
    <table className="receipt-table">
      <tbody>
        {cart.items.map((item) => (
          <tr key={item.productId}>
            <td>{item.name}</td>
            <td className="num qty-col">{`× ${item.quantity}`}</td>
            <td className="num">{formatMoney(item.totalAmount, cart.currency)}</td>
          </tr>
        ))}
      </tbody>

      <tfoot>
        <tr>
          <th>Total</th>
          <th />
          <th className="num">{formatMoney(cart.totalAmount, cart.currency)}</th>
        </tr>
      </tfoot>
    </table>
  );
}
