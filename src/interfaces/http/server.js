import app from './app.js';
import dotenv from 'dotenv';
import { startReminderScheduler } from '../../infrastructure/scheduler/mealReminderScheduler.js';

dotenv.config();

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
  startReminderScheduler();
});
