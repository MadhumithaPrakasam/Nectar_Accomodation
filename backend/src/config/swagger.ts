export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'HavenStaff — Staff Accommodation Management API',
    version: '1.0.0',
    description:
      'REST API for managing staff accommodation buildings, floors, rooms, beds, resident allocations, maintenance workflows, prorated monthly billing, and AI-assisted planning.'
  },
  servers: [{ url: '/api', description: 'API Base Path' }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT'
      }
    }
  },
  security: [{ bearerAuth: [] }],
  paths: {
    '/health': {
      get: {
        tags: ['System'],
        summary: 'Health check',
        security: [],
        responses: { '200': { description: 'Service healthy' } }
      }
    },
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Authenticate and obtain JWT',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', example: 'manager@nectar.local' },
                  password: { type: 'string', example: 'Manager123!' }
                }
              }
            }
          }
        },
        responses: { '200': { description: 'JWT issued' }, '401': { description: 'Invalid credentials' } }
      }
    },
    '/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register a resident user account',
        security: [],
        responses: { '201': { description: 'Account created' }, '409': { description: 'Email exists' } }
      }
    },
    '/dashboard': {
      get: {
        tags: ['Dashboard'],
        summary: 'Role-aware dashboard metrics',
        responses: { '200': { description: 'Dashboard data' } }
      }
    },
    '/properties/buildings': {
      get: { tags: ['Properties'], summary: 'List buildings, floors, rooms, and beds', responses: { '200': { description: 'OK' } } },
      post: { tags: ['Properties'], summary: 'Create building (Admin/Manager)', responses: { '201': { description: 'Created' } } }
    },
    '/properties/beds/search': {
      get: {
        tags: ['Properties'],
        summary: 'Search vacant beds by building, roomType, gender, amenity, maxRate',
        responses: { '200': { description: 'Matching beds' } }
      }
    },
    '/residents': {
      get: { tags: ['Residents'], summary: 'List residents', responses: { '200': { description: 'OK' } } },
      post: { tags: ['Residents'], summary: 'Create resident record', responses: { '201': { description: 'Created' } } }
    },
    '/residents/import': {
      post: { tags: ['Residents'], summary: 'Bulk import residents from Excel/CSV', responses: { '200': { description: 'Import summary' } } }
    },
    '/allocations': {
      get: { tags: ['Allocations'], summary: 'List allocations', responses: { '200': { description: 'OK' } } },
      post: { tags: ['Allocations'], summary: 'Assign resident to bed with server-side rule checks', responses: { '201': { description: 'Allocated' } } }
    },
    '/allocations/{id}/checkout': {
      post: { tags: ['Allocations'], summary: 'Check out resident with handover checklist', responses: { '200': { description: 'Checked out' } } }
    },
    '/allocations/{id}/transfer': {
      post: { tags: ['Allocations'], summary: 'Atomically transfer resident to another bed', responses: { '200': { description: 'Transferred' } } }
    },
    '/maintenance': {
      get: { tags: ['Maintenance'], summary: 'List maintenance requests', responses: { '200': { description: 'OK' } } },
      post: { tags: ['Maintenance'], summary: 'Create maintenance request', responses: { '201': { description: 'Created' } } }
    },
    '/billing/generate': {
      post: { tags: ['Billing'], summary: 'Generate prorated monthly rent statements (YYYY-MM)', responses: { '201': { description: 'Statements generated' } } }
    },
    '/ai/recommend-bed': {
      post: { tags: ['AI'], summary: 'Suggest best bed for a resident', responses: { '200': { description: 'Ranked recommendations' } } }
    },
    '/ai/nl-search': {
      post: { tags: ['AI'], summary: 'Natural-language vacant bed search', responses: { '200': { description: 'Parsed query & beds' } } }
    },
    '/ai/forecast': {
      get: { tags: ['AI'], summary: '3-month occupancy forecast', responses: { '200': { description: 'Forecast projections' } } }
    }
  }
};
