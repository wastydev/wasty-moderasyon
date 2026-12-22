/**
 * @file tests/setup.js
 * @description Sets dummy env values before any module that imports
 * src/config/config.js is loaded, so fail-fast validation does not exit tests.
 */

process.env.DISCORD_TOKEN ||= 'dummy';
process.env.CLIENT_ID ||= '123456789012345678';
process.env.GUILD_ID ||= '123456789012345678';
process.env.OWNER_ID ||= '111111111111111111';
