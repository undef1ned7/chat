import { validateIsolatedDatabase } from './support/database-safety';
validateIsolatedDatabase(process.env);
