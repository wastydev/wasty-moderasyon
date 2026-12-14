/**
 * @file src/utils/logger.js
 * @description Structured, color-coded console logger with timestamps and log levels.
 * Provides INFO, WARN, ERROR, and DEBUG levels with ANSI color coding.
 */

// ANSI color codes for terminal output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  white: '\x1b[37m',
  gray: '\x1b[90m',
};

/**
 * Log levels supported by the logger.
 * @readonly
 * @enum {string}
 */
const LogLevel = {
  INFO: 'INFO',
  WARN: 'WARN',
  ERROR: 'ERROR',
  DEBUG: 'DEBUG',
};

/**
 * Color mapping for each log level.
 * @type {Record<string, string>}
 */
const levelColors = {
  [LogLevel.INFO]: colors.green,
  [LogLevel.WARN]: colors.yellow,
  [LogLevel.ERROR]: colors.red,
  [LogLevel.DEBUG]: colors.cyan,
};

/**
 * Formats a timestamp string in ISO 8601 format.
 * @returns {string} Formatted timestamp like [2024-01-15 10:30:45]
 */
function formatTimestamp() {
  const now = new Date();
  const pad = (n) => n.toString().padStart(2, '0');
  return `[${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}]`;
}

/**
 * Logs a message with the specified level and optional context.
 * @param {string} level - The log level (INFO, WARN, ERROR, DEBUG)
 * @param {string} message - The message to log
 * @param {string} [context] - Optional context label (e.g., module name)
 */
function log(level, message, context = '') {
  const timestamp = formatTimestamp();
  const color = levelColors[level] || colors.white;
  const contextStr = context ? `${colors.gray}[${context}]${colors.reset} ` : '';
  const levelStr = `${color}${colors.bright}[${level}]${colors.reset}`;
  console.log(`${timestamp} ${levelStr} ${contextStr}${message}`);
}

/**
 * Logs an informational message.
 * @param {string} message - The message to log
 * @param {string} [context] - Optional context label
 */
function info(message, context = '') {
  log(LogLevel.INFO, message, context);
}

/**
 * Logs a warning message.
 * @param {string} message - The message to log
 * @param {string} [context] - Optional context label
 */
function warn(message, context = '') {
  log(LogLevel.WARN, message, context);
}

/**
 * Logs an error message.
 * @param {string} message - The message to log
 * @param {string} [context] - Optional context label
 */
function error(message, context = '') {
  log(LogLevel.ERROR, message, context);
}

/**
 * Logs a debug message.
 * @param {string} message - The message to log
 * @param {string} [context] - Optional context label
 */
function debug(message, context = '') {
  log(LogLevel.DEBUG, message, context);
}

export { log, info, warn, error, debug, LogLevel };
