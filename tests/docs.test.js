const request = require('supertest');
const app = require('../app');

test('Swagger UI charge la description locale et les fichiers de son interface', async () => {
  await request(app).get('/api-docs/').expect(200).expect(/swagger-ui-bundle.js/);
  await request(app).get('/api-docs/swagger-ui-init.js').expect(200).expect(/api-docs\.json/);
  await request(app).get('/api-docs/swagger-ui.css').expect(200).expect('Content-Type', /css/);
});

test('OpenAPI décrit les routes publiques et les routes protégées de la partie 2', async () => {
  const { body } = await request(app).get('/api-docs.json').expect(200);
  expect(body.openapi).toBe('3.0.3');
  expect(body.servers[0].url).toBe('/api/v1');
  const routes = {
    '/health': ['get'],
    '/auth/register': ['post'],
    '/auth/login': ['post'],
    '/auth/refresh': ['post'],
    '/auth/logout': ['post'],
    '/auth/me': ['get'],
    '/products': ['get', 'post'],
    '/products/categories': ['get'],
    '/products/{id}': ['get', 'put', 'delete'],
    '/orders': ['get', 'post'],
    '/orders/{id}': ['get'],
    '/users': ['get'],
  };
  for (const [path, methods] of Object.entries(routes)) {
    for (const method of methods) {
      expect(body.paths[path][method].responses).toBeDefined();
    }
  }
  expect(body.paths['/products'].get.security).toBeUndefined();
  expect(body.paths['/users'].get.security).toEqual([{ bearerAuth: [] }]);
  expect(body.paths['/orders'].post.responses['201']).toBeDefined();
});
