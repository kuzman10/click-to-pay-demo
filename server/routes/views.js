'use strict';

const express = require('express');
const { toPublic } = require('../domain/checkout');

module.exports = (repository) => {
  const router = express.Router();

  router.get('/orders', (request, response) => {
    response.json({ orders: repository.listOrders() });
  });

  router.get('/payments', (request, response) => {
    response.json({ payments: repository.listPayments().map(toPublic) });
  });

  return router;
};
