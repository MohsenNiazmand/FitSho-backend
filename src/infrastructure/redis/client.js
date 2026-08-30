import { createClient } from 'redis';
import dotenv from 'dotenv';

dotenv.config();

const client = process.env.REDIS_URL ? createClient({
  url: process.env.REDIS_URL
}) : null;

if (client) {
  client.on('error', (err) => console.log('Redis Client Error', err));

  (async () => {
    if (!client.isOpen) {
      await client.connect();
    }
  })();
}

export default client;
