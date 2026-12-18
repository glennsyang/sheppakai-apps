import { randomUUID } from 'node:crypto';

export const generateId = () => randomUUID();

export { withTimestampsForCreate, withTimestampsForUpdate } from '@sheppakai/shared/timestamps';
