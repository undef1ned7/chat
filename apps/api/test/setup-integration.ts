import { validateIsolatedDatabase } from './support/database-safety.cjs';
validateIsolatedDatabase(process.env);
