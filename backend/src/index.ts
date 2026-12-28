import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import {
  JsonFileMatchRepository,
  PostgresMatchRepository,
  type MatchRepository,
} from './repositories/matchRepository.js';

const PORT = Number(process.env.PORT ?? 4300);
const DATABASE_URL = process.env.DATABASE_URL;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fallbackJsonPath = path.resolve(__dirname, '../data/matches.json');

async function bootstrap() {
  const repository: MatchRepository = DATABASE_URL
    ? new PostgresMatchRepository(DATABASE_URL)
    : new JsonFileMatchRepository(fallbackJsonPath);

  await repository.init();

  const app = createApp(repository);
  app.listen(PORT, () => {
    const mode = DATABASE_URL ? 'PostgreSQL' : `JSON Local (${fallbackJsonPath})`;
    console.log(`Era da Inovação Companion API listening on http://localhost:${PORT} [${mode}]`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start Era da Inovação Companion API:', err);
  process.exit(1);
});
