import type { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import multer from "multer";
import { env } from "../config/env.js";
import { AppError } from "../utils/AppError.js";

const isClientError = (err: unknown): err is { status: number; expose?: boolean; message?: string } =>
  typeof err === "object" &&
  err !== null &&
  typeof (err as { status?: unknown }).status === "number" &&
  (err as { status: number }).status >= 400 &&
  (err as { status: number }).status < 500;

export const errorHandler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void => {
  let statusCode = 500;
  let message = "Internal server error";

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.message;
  } else if (err instanceof mongoose.Error.ValidationError) {
    statusCode = 400;
    message = Object.values(err.errors)
      .map((item) => item.message)
      .join(", ");
  } else if (err instanceof mongoose.Error.CastError) {
    statusCode = 400;
    message = `Invalid ${err.path}`; // the sent value is not echoed back
  } else if (err instanceof multer.MulterError) {
    statusCode = 400;
    message = err.code === "LIMIT_FILE_SIZE" ? "File is too large (max 10 MB)" : err.message;
  } else if (
    typeof err === "object" &&
    err !== null &&
    (err as { code?: number }).code === 11000
  ) {
    statusCode = 409;
    const fields = Object.keys((err as { keyValue?: object }).keyValue ?? {}).join(", ");
    message = `A record with this ${fields || "value"} already exists`;
  } else if (err instanceof SyntaxError && "body" in err) {
    statusCode = 400;
    message = "Malformed JSON body";
  } else if (isClientError(err)) {
    // errors the framework already classed as the client's fault: an undecodable URL (400),
    // a body over the size limit (413), an unsupported charset or encoding (415)
    statusCode = err.status;
    message = err.expose && err.message ? err.message : "Bad request";
  } else if (err instanceof Error && env.showErrorDetails) {
    message = err.message;
  }

  if (env.nodeEnv !== "test" && statusCode >= 500) {
    console.error("[error]", err);
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(env.showErrorDetails && statusCode >= 500 && err instanceof Error
      ? { stack: err.stack }
      : {}),
  });
};
