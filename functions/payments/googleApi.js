// The few Google Play Developer API calls we need. Signs in as the function's own
// service account, so there is no key file.
const PACKAGE_NAME = 'com.cricscores.live';
const BASE = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE_NAME}`;

const authRequest = () => {
  const { GoogleAuth } = require('google-auth-library');
  const auth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/androidpublisher'] });
  return (options) => auth.request(options);
};

const makePlayApi = (request = authRequest()) => {
  const call = async (method, path, data) => {
    try {
      return (await request({ method, url: `${BASE}${path}`, data, timeout: 20000 })).data;
    } catch (e) {
      // Keep only the status and Google's message: the URL contains the purchase token.
      const status = (e.response && e.response.status) || 0;
      const detail = e.response && e.response.data && e.response.data.error && e.response.data.error.message;
      throw Object.assign(new Error(`Google Play API ${status}: ${detail || 'request failed'}`), { status });
    }
  };
  const purchase = (productId, token) => `/purchases/products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(token)}`;
  return {
    getProductPurchase: (productId, token) => call('GET', purchase(productId, token)),
    consume: (productId, token) => call('POST', `${purchase(productId, token)}:consume`),
    createExternalTransaction: (id, body) => call('POST', `/externalTransactions?externalTransactionId=${encodeURIComponent(id)}`, body),
    refundExternalTransaction: (id, body) => call('POST', `/externalTransactions/${encodeURIComponent(id)}:refund`, body),
  };
};

module.exports = { makePlayApi, PACKAGE_NAME };
