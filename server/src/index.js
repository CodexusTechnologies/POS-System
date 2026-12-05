import { config } from './config.js';
import { openDb, get } from './db/index.js';
import { createApp } from './app.js';
import { seed } from './seed.js';

openDb();

const hasUsers = get('SELECT COUNT(*) AS n FROM users').n > 0;
if (!hasUsers) {
  console.log('[codexus-pos] Fresh database detected, creating starter data...');
  seed({ demo: config.seedDemo });
}

const app = createApp();
app.listen(config.port, config.host, () => {
  console.log(`\n  Codexus POS is running`);
  console.log(`  Local:   http://localhost:${config.port}`);
  console.log(`  API:     http://localhost:${config.port}/api/health\n`);
});
