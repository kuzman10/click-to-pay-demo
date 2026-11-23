// Cart helpers shared by the shop and the checkout page.
import { api } from './api.js';
import { store } from './store.js';

/** Items with a positive quantity, in the shape POST /cart expects. */
export function selectedItems(selection) {
  return Object.entries(selection)
    .filter(([, quantity]) => quantity > 0)
    .map(([productId, quantity]) => ({ productId, quantity }));
}

/**
 * Sends the selection to the backend and returns the priced cart.
 * An unknown or already completed cart is replaced by a new one.
 */
export async function syncCart(items) {
  const cartId = store.getCartId();
  let cart;
  if (!cartId) {
    cart = await api.saveCart(items);
  } else {
    try {
      cart = await api.saveCart(items, cartId);
    } catch (error) {
      if (error.status !== 404 && error.code !== 'CART_ALREADY_COMPLETED') throw error;
      cart = await api.saveCart(items);
    }
  }
  store.setCartId(cart.cartId);
  return cart;
}
