'use strict';

const express = require('express');

module.exports = (repository) => {
  const router = express.Router();

  router.get('/products', (request, response) => {
    response.json({ products: repository.listProducts() });
  });

  return router;
};
