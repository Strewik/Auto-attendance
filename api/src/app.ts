import express from "express";
import compression from "compression";
import helmet from "helmet";
import cors from "cors";
import pinoHttp from "pino-http";
import { env } from "./config/env";
import { apiRateLimiter } from "./middleware/rateLimiter";
import { notFound } from "./middleware/notFound";
import { errorHandler } from "./middleware/errorHandler";
import routes from "./routes";

export function buildApp() {
  const app = express();

  app.set("etag", "strong");
  app.set("x-powered-by", false);
  // Use a safe trust proxy configuration to satisfy express-rate-limit
  app.set("trust proxy", ["loopback", "linklocal", "uniquelocal"]);

  app.use(pinoHttp());
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGIN === "*" ? true : env.CORS_ORIGIN }));
  app.use(compression());
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true }));

  app.get("/health", (_req, res) => res.json({ status: "ok" }));

  app.use("/api/v1", apiRateLimiter, routes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

