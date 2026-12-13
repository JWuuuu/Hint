import express, { type Express } from "express";
import cors from "cors";
import router from "./routes";
import { errorHandler } from "./lib/errorHandler";
import { logger } from "./lib/logger";
import { allowedOrigin, trustedProxies } from "./lib/accessPolicy";
import { requestContext, safeRequestPath } from "./lib/requestContext";
import { requestLogger } from "./lib/requestLogger";
import { jsonBodyBytes } from "./lib/requestLimits";

const app: Express = express();
app.disable("x-powered-by");
app.set("trust proxy", trustedProxies(process.env.HINT_TRUSTED_PROXIES));
app.use(requestContext);

// Baseline response hardening for a JSON API behind a TLS-terminating proxy.
app.use((req, res, next) => {
  res.set("X-Content-Type-Options", "nosniff");
  res.set("Referrer-Policy", "no-referrer");
  res.set("X-Frame-Options", "DENY");
  res.set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  res.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (req.secure) {
    res.set("Strict-Transport-Security", "max-age=15552000; includeSubDomains");
  }
  // Private, per-device responses must never be stored by a shared cache.
  res.set("Cache-Control", "no-store");
  next();
});

app.use(requestLogger(logger, safeRequestPath));
app.use(cors({
  origin(origin, callback) {
    if (allowedOrigin(origin)) callback(null, true);
    else callback(Object.assign(new Error("Origin not allowed"), { status: 403 }));
  },
  methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  exposedHeaders: ["Retry-After", "X-Request-Id"],
  maxAge: 600,
}));
app.use(express.json({ limit: jsonBodyBytes, type: ["application/json", "application/*+json"] }));

app.use("/api", router);
app.use((_req, res) => { res.status(404).json({ error: "API route not found.", code: "ROUTE_NOT_FOUND" }); });
app.use(errorHandler);

export default app;
