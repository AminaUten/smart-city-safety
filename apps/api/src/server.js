/**
 * Entry point: `npm run dev:api` (watch mode) or `npm start --workspace @jaryq/api`.
 */
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { assertProductionReady, createServerConfig, loadEnvFile } from './config.js';
import { openDatabase } from './db.js';
import { createMailer } from './mailer.js';
import { createSmsSender } from './sms.js';
import { createApp } from './app.js';

const log = {
  info: (...a) => console.log(new Date().toISOString(), ...a),
  warn: (...a) => console.warn(new Date().toISOString(), ...a),
  error: (...a) => console.error(new Date().toISOString(), ...a),
};

/** `deps` lets tests inject a fake mailer or SMS sender. */
export function startServer(config, { quiet = false, deps = {} } = {}) {
  const logger = quiet ? { info() {}, warn() {}, error() {} } : log;
  const db = openDatabase(config.databaseFile);
  const handler = createApp({
    config, db, log: logger, mailer: deps.mailer || createMailer(config, logger), sms: deps.sms || createSmsSender(config),
  });
  const server = createServer(handler);
  server.headersTimeout = 15_000;
  server.requestTimeout = 30_000;
  const close = () => new Promise((resolve) => {
    handler.close();
    server.close(() => { db.close(); resolve(); });
    server.closeAllConnections?.();
  });
  return new Promise((resolve) => {
    server.listen(config.port, config.host, () => resolve({ server, db, close, port: server.address().port }));
  });
}

const isMain = import.meta.url === pathToFileURL(process.argv[1] || '').href;
if (isMain) {
  loadEnvFile();
  const config = createServerConfig();
  try {
    assertProductionReady(config);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
  const { close, port } = await startServer(config);
  log.info(`Lumière API on http://localhost:${port}/api  (env: ${config.nodeEnv})`);
  log.info(`  database: ${config.databaseFile}`);
  log.info(`  email:    ${config.email.provider === 'resend' ? 'Resend' : 'console — NO EMAIL IS SENT, codes are printed here'}`);
  log.info(`  SMS:      ${config.sms.provider === 'twilio' ? 'Twilio' : 'not configured — SOS cannot send SMS; apps offer a labelled fallback'}`);
  if (config.serveWeb) log.info(`  web app:  serving ${config.webDist}`);
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => close().then(() => process.exit(0)));
}
