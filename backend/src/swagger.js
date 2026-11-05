const swaggerDefinition = {
  openapi: '3.0.0',
  info: {
    title: 'AgriVision AI - Production API Layer',
    version: '1.0.0',
    description: 'Real-time multi-module agricultural AI API layer coordinating Farm Context, Computer Vision, Soil Analysis, GDD Phenology, and Market Forecasting.',
    contact: {
      name: 'AgriVision Engineering Team',
    },
  },
  servers: [
    {
      url: 'http://localhost:5000',
      description: 'Local Development Server',
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  security: [
    {
      bearerAuth: [],
    },
  ],
  paths: {
    '/health': {
      get: {
        summary: 'Root Health Check',
        responses: {
          200: {
            description: 'System health status and component connectivity',
          },
        },
      },
    },
    '/api/health': {
      get: {
        summary: 'API Detailed Health Check',
        responses: {
          200: {
            description: 'Comprehensive health status',
          },
        },
      },
    },
    '/api/auth/register': {
      post: {
        summary: 'Register Farmer Account',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  email: { type: 'string' },
                  password: { type: 'string' },
                  full_name: { type: 'string' },
                  phone: { type: 'string' },
                  preferred_language: { type: 'string', enum: ['en', 'hi', 'mr'] },
                },
              },
            },
          },
        },
        responses: { 201: { description: 'User registered' } },
      },
    },
    '/api/auth/login': {
      post: {
        summary: 'Login to AgriVision AI',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  email: { type: 'string' },
                  password: { type: 'string' },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Login successful with JWT token' } },
      },
    },
    '/api/farms/{farmId}/context': {
      get: {
        summary: 'Get Persistent Farm Context',
        parameters: [
          { name: 'farmId', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: { 200: { description: 'Aggregated real farm context' } },
      },
    },
    '/api/ai/crop-recommendation': {
      post: {
        summary: 'ML Crop Suitability Recommendation',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  farm_id: { type: 'string' },
                  nitrogen: { type: 'number' },
                  phosphorus: { type: 'number' },
                  potassium: { type: 'number' },
                  temperature: { type: 'number' },
                  humidity: { type: 'number' },
                  ph: { type: 'number' },
                  rainfall: { type: 'number' },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Ranked crop recommendations with evidence' } },
      },
    },
    '/api/ai/disease-scan': {
      post: {
        summary: 'Computer Vision Crop Disease Detection',
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                properties: {
                  image: { type: 'string', format: 'binary' },
                  farm_id: { type: 'string' },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Pathogen detected with confidence and RAG treatments' } },
      },
    },
    '/api/ai/copilot/{farmId}': {
      get: {
        summary: 'Daily What Should I Do Today Copilot Guidance',
        parameters: [
          { name: 'farmId', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: { 200: { description: 'Ranked actionable recommendations with evidence' } },
      },
    },
  },
};

module.exports = swaggerDefinition;
