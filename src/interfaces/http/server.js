import dotenv from 'dotenv';
dotenv.config();

import app from './app.js';
import { startReminderScheduler } from '../../infrastructure/scheduler/mealReminderScheduler.js';

const PORT = process.env.PORT || 3000;

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server is running on port ${PORT}`);
  console.log(`Database URL is: ${process.env.DATABASE_URL ? 'SET' : 'NOT SET'}`);
  startReminderScheduler();
});
