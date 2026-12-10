// Fonction Vercel : toute l'API Nest (/api/…) dans une seule fonction, gardée chaude entre deux appels.
const { createHandler } = require('../dist/serverless');

let ready;
module.exports = async (req, res) => {
  ready ??= createHandler();
  const handler = await ready;
  handler(req, res);
};
