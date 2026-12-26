import { createApp } from './app.js';
import { config, resolveGenieProvider } from './config.js';

const { app, orderService } = createApp({ cfg: config, persist: true, enableSimulator: true });

const server = app.listen(config.port, config.host, () => {
  const genie = resolveGenieProvider(config);
  console.log(`\n🍽️  TWIGGY Commerce API running at http://${config.host}:${config.port}`);
  console.log(`   Health:    http://${config.host}:${config.port}/health`);
  console.log(`   MCP URL:   ${config.mcpServerUrl}`);
  console.log(`   Genie AI:  ${genie.provider.toUpperCase()} (${genie.model})`);
  if (config.isDefaultSecret) {
    console.warn('   ⚠️  Using default dev JWT_SECRET — set JWT_SECRET in .env for production.');
  }
  console.log('');
});

function shutdown() {
  orderService.stopAllSimulators();
  server.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
