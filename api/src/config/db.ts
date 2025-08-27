import mongoose from "mongoose";
import { env } from "./env";
import { logger } from "../utils/logger";

export async function connectToDatabase(uri: string = env.MONGODB_URI) {
  mongoose.set("strictQuery", true);
  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 10000,
      maxConnecting: 10,
      maxPoolSize: 50,
      minPoolSize: 5,
      socketTimeoutMS: 30000,
    } as any);
    logger.info({ uri: sanitizeMongoUri(uri) }, "Connected to MongoDB");
  } catch (err) {
    logger.error({ err }, "Failed to connect to MongoDB");
    throw err;
  }
}

function sanitizeMongoUri(uri: string) {
  try {
    const u = new URL(uri);
    if (u.password) u.password = "***";
    return u.toString();
  } catch {
    return uri;
  }
}

