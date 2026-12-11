import app from "./app.js";
import { config } from "./config.js";
import { db } from "./db.js";

app.listen(config.API_PORT, "127.0.0.1", () => console.log(`[api] listening on 127.0.0.1:${config.API_PORT} (db: ${db.kind})`));
