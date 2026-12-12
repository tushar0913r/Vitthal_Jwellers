import mongoose from 'mongoose';
import { env } from './env.js';

export async function connectDatabase(
  uri: string = env.MONGODB_URI
): Promise<typeof mongoose> {
  mongoose.set('strictQuery', true);
  return mongoose.connect(uri);
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== mongoose.ConnectionStates.disconnected) {
    await mongoose.disconnect();
  }
}

export function getDbConnectionState(): {
  readyState: number;
  status: 'disconnected' | 'connected' | 'connecting' | 'disconnecting';
} {
  const state: number = mongoose.connection.readyState;
  const statusMap: Record<
    number,
    'disconnected' | 'connected' | 'connecting' | 'disconnecting'
  > = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  return {
    readyState: state,
    status: statusMap[state] ?? 'disconnected',
  };
}
