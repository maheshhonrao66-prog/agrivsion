const axios = require('axios');
const FormData = require('form-data');
const config = require('../config');

/**
 * Thin client for the FastAPI ML service.
 * Always resolves to the ML JSON body; transport failures and 5xx become
 * { status: 'MODEL_UNAVAILABLE', error }. FastAPI 422 validation errors arrive as
 * { status: 'UNSUPPORTED_INPUT', error, fields }.
 */
function headers(extra = {}) {
  return config.mlServiceToken ? { ...extra, 'X-Service-Token': config.mlServiceToken } : extra;
}

function unavailable(err) {
  const status = err.response?.status;
  const detail = err.response?.data?.error || err.response?.data?.detail || err.message;
  console.error(`[mlClient] ML service request failed${status ? ` (${status})` : ''}: ${detail}`);
  return {
    status: 'MODEL_UNAVAILABLE',
    error: status === 401 ? 'ML service rejected the service token (check ML_SERVICE_TOKEN on both services).'
      : 'The ML inference service could not be reached. Please try again shortly.',
  };
}

async function postJson(path, payload) {
  try {
    const res = await axios.post(`${config.mlServiceUrl}${path}`, payload, {
      headers: headers(),
      timeout: config.mlTimeouts.json,
      validateStatus: (s) => s < 500 && s !== 401 && s !== 404,
    });
    return res.data;
  } catch (err) {
    return unavailable(err);
  }
}

async function postImage(path, file, fields = {}) {
  try {
    const form = new FormData();
    form.append('file', file.buffer, { filename: file.originalname || 'image', contentType: file.mimetype });
    for (const [k, v] of Object.entries(fields)) {
      if (v !== undefined && v !== null && String(v).trim() !== '') form.append(k, String(v).trim().slice(0, 60));
    }
    const res = await axios.post(`${config.mlServiceUrl}${path}`, form, {
      headers: headers(form.getHeaders()),
      timeout: config.mlTimeouts.image,
      maxBodyLength: 20 * 1024 * 1024,
      validateStatus: (s) => s < 500 && s !== 401 && s !== 404,
    });
    return res.data;
  } catch (err) {
    return unavailable(err);
  }
}

async function get(path, timeout = 5000) {
  try {
    const res = await axios.get(`${config.mlServiceUrl}${path}`, { headers: headers(), timeout });
    return res.data;
  } catch (err) {
    return null;
  }
}

/** Maps an ML operational status to the backend result status. */
function mapStatus(mlStatus) {
  switch (mlStatus) {
    case 'ANALYSIS_COMPLETE': return 'success';
    case 'UNSUPPORTED_INPUT': return 'unsupported_input';
    case 'INSUFFICIENT_DATA': return 'insufficient_data';
    case 'LOW_CONFIDENCE': return 'low_confidence';
    default: return 'service_unavailable';
  }
}

module.exports = { postJson, postImage, get, mapStatus };
