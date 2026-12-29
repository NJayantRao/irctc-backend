import app from "./app.js";
import { ENV } from "./config/env.js";
import logger from "./config/logger.js";

const PORT = process.env.PORT;

app.listen(PORT, () => {
  logger.info(`${ENV.SERVICE_NAME} Server is running on port ${PORT}`);
});
