// Lets the app's seed code run under Node for generating the demo SQL.
const c = require('crypto');
module.exports = {
  CryptoDigestAlgorithm: { SHA256: 'sha256' },
  digestStringAsync: async (_a, s) => c.createHash('sha256').update(s).digest('hex'),
  randomUUID: () => c.randomUUID(),
};
