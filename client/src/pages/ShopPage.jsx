import { useEffect, useRef, useState } from 'react';

import { api } from '../services/api.js';
import { store } from '../services/store.js';
import { selectedItems, syncCart } from '../services/cart-service.js';
import ProductCard from '../components/ProductCard.jsx';
import CartPanel from '../components/CartPanel.jsx';

// The cart is priced on the server after a short pause, so quick clicks send one request.
const SYNC_DELAY_MILLISECONDS = 250;

function removeUnknownProducts(selection, products) {
  const knownProductIds = new Set(products.map((product) => product.id));

  return Object.fromEntries(
    Object.entries(selection).filter(([productId]) => knownProductIds.has(productId)),
  );
}

export default function ShopPage() {
  const [products, setProducts] = useState([]);
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const [loadErrorMessage, setLoadErrorMessage] = useState('');
  const [selection, setSelection] = useState(() => store.getSelection());
  const [cart, setCart] = useState(null);
  const [cartErrorMessage, setCartErrorMessage] = useState('');
  const latestSyncNumber = useRef(0);

  useEffect(() => {
    document.title = 'Electro Shop';
  }, []);

  useEffect(() => {
    let ignore = false;

    api
      .getProducts()
      .then((loadedProducts) => {
        if (ignore) return;

        setProducts(loadedProducts);
        setSelection((currentSelection) => removeUnknownProducts(currentSelection, loadedProducts));
        setCatalogLoaded(true);
      })
      .catch((error) => {
        if (!ignore) setLoadErrorMessage(`The application failed to load: ${error.message}`);
      });

    return () => {
      ignore = true;
    };
  }, []);

  // Every change of the selection is saved locally and priced again on the server.
  useEffect(() => {
    if (!catalogLoaded) return undefined;

    store.setSelection(selection);
    setCart(null);
    setCartErrorMessage('');

    const syncTimer = setTimeout(() => refreshCart(selection), SYNC_DELAY_MILLISECONDS);

    return () => clearTimeout(syncTimer);
  }, [selection, catalogLoaded]);

  async function refreshCart(currentSelection) {
    const syncNumber = ++latestSyncNumber.current;
    const items = selectedItems(currentSelection);

    if (items.length === 0) {
      store.setCartId(null);
      return;
    }

    try {
      const pricedCart = await syncCart(items);
      if (syncNumber === latestSyncNumber.current) setCart(pricedCart);
    } catch (error) {
      if (syncNumber === latestSyncNumber.current) {
        setCartErrorMessage(`The cart could not be priced: ${error.message}`);
      }
    }
  }

  function changeQuantity(productId, quantity) {
    setSelection((currentSelection) => {
      const nextSelection = { ...currentSelection };

      if (quantity > 0) nextSelection[productId] = quantity;
      else delete nextSelection[productId];

      return nextSelection;
    });
  }

  const hasSelection = selectedItems(selection).length > 0;

  function renderCatalog() {
    if (loadErrorMessage) return <p className="error">{loadErrorMessage}</p>;
    if (!catalogLoaded) return <p className="muted">Loading…</p>;

    return products.map((product) => (
      <ProductCard
        key={product.id}
        product={product}
        quantity={selection[product.id] ?? 0}
        onQuantityChange={changeQuantity}
      />
    ));
  }

  return (
    <main className="layout">
      <section aria-labelledby="catalog-title">
        <div className="section-head">
          <h1 id="catalog-title">Products</h1>
          {catalogLoaded && <span className="muted small">{products.length} products</span>}
        </div>

        <div className="catalog" aria-live="polite">
          {renderCatalog()}
        </div>
      </section>

      <CartPanel cart={cart} hasSelection={hasSelection} errorMessage={cartErrorMessage} />
    </main>
  );
}
