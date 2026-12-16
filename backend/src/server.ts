import { createApp } from './app';
import { env } from './config/env';
import { prisma } from './config/prisma';

const app = createApp();

async function start() {
  try {
    await prisma.$connect();
    app.listen(env.port, () => {
      console.log(`HavenStaff API listening on http://localhost:${env.port}`);
      console.log(`Swagger docs available at http://localhost:${env.port}/api/docs`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

start();
