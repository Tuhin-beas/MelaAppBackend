import { app } from './app';
import { env } from './config/env';
import { connectDatabase, disconnectDatabase } from './config/prisma';

async function bootstrap(): Promise<void> {
  await connectDatabase();
  console.log('Connected to PostgreSQL via Prisma.');

  const server = app.listen(env.port, '0.0.0.0', () => {
    console.log(
      `MelaAppBackend listening on http://0.0.0.0:${env.port} (${env.nodeEnv})`,
    );
  });

  const shutdown = async (signal: string): Promise<void> => {
    console.log(`Received ${signal}. Shutting down gracefully...`);
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
}

bootstrap().catch(async error => {
  console.error('Failed to start MelaAppBackend:', error);
  await disconnectDatabase();
  process.exit(1);
});
