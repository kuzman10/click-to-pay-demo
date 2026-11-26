'use strict';

const express = require('express');
const { upsertCart } = require('../domain/cart');

module.exports = (repository) => {
  const router = express.Router();

  router.post('/cart', (request, response) => {
    const { cart, created } = upsertCart(repository, request.body);
    response.status(created ? 201 : 200).json(cart);
  });

  return router;
};
