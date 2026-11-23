import { formatMoney } from '../services/api.js';

const MAXIMUM_QUANTITY = 99;

export default function ProductCard({ product, quantity, onQuantityChange }) {
  return (
    <article className="product">
      <img src={product.imageUrl} alt="" width="320" height="200" />
      <h3>{product.name}</h3>
      <p className="muted">{product.description}</p>

      <div className="product-footer">
        <strong>{formatMoney(product.unitPrice, product.currency)}</strong>

        <div className="qty">
          <button
            type="button"
            aria-label={`Decrease quantity: ${product.name}`}
            disabled={quantity === 0}
            onClick={() => onQuantityChange(product.id, quantity - 1)}
          >
            −
          </button>

          <output>{quantity}</output>

          <button
            type="button"
            aria-label={`Increase quantity: ${product.name}`}
            disabled={quantity >= MAXIMUM_QUANTITY}
            onClick={() => onQuantityChange(product.id, quantity + 1)}
          >
            +
          </button>
        </div>
      </div>
    </article>
  );
}
