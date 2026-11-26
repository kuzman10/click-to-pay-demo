'use strict';

const express = require('express');
const { recordCompletion } = require('../domain/checkout');

module.exports = (repository) => {
  const router = express.Router();

  router.post('/payment', (request, response) => {
    const { payment, created } = recordCompletion(repository, {
      idempotencyKey: request.get('Idempotency-Key'),
      body: request.body,
    });
    response.status(created ? 201 : 200).json(payment);
  });

  return router;
};
