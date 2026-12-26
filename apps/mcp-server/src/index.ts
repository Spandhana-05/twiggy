import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import cors from 'cors';
import express, { type Request, type Response } from 'express';
import { requireMcpAuth, type AuthContext } from './auth.js';
import { mcpConfig } from './config.js';
import { createTwiggyMcpServer, MCP_TOOL_NAMES } from './tools.js';

export function createMcpApp(options?: { commerceApiUrl?: string; allowedOrigins?: string[] }) {
  const commerceApiUrl = options?.commerceApiUrl ?? mcpConfig.commerceApiUrl;
  const allowedOrigins = options?.allowedOrigins ?? mcpConfig.allowedOrigins;

  const app = express();
  app.disable('x-powered-by');
  app.use(
    cors({
      origin(origin, cb) {
        if (!origin || allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
          return cb(null, true);
        }
        return cb(null, false);
      },
      credentials: true,
      exposedHeaders: ['Mcp-Session-Id'],
    })
  );
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'twiggy-mcp-server',
      transport: 'streamable-http',
      endpoint: '/mcp',
      toolsCount: MCP_TOOL_NAMES.length,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/.well-known/mcp-info', (_req, res) => {
    res.json({
      name: 'twiggy-mcp-server',
      version: '1.0.0',
      transport: 'Streamable HTTP',
      endpoint: '/mcp',
      authentication: 'Bearer JWT (issued by Twiggy Commerce API /api/auth/login)',
      tools: MCP_TOOL_NAMES,
      safetyGuarantees: [
        'Independent server-side allergen & vegetarian verification against live menu data',
        'Unknown allergen status is treated as UNSAFE for allergy-sensitive requests',
        'Strict per-user cart and order isolation',
        'Explicit user confirmation required for add_to_cart and place_order',
      ],
    });
  });

  const authMiddleware = requireMcpAuth(commerceApiUrl);

  // Remote Streamable HTTP transport (stateless per request for reliability & horizontal scaling)
  app.post('/mcp', authMiddleware, async (req: Request, res: Response) => {
    const authContext = (req as Request & { authContext: AuthContext }).authContext;
    const server = createTwiggyMcpServer(authContext, commerceApiUrl);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });

    res.on('close', () => {
      transport.close().catch(() => undefined);
      server.close().catch(() => undefined);
    });

    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      console.error('[MCP POST /mcp error]', err);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: { code: -32603, message: 'Internal MCP server error' },
          id: null,
        });
      }
    }
  });

  app.get('/mcp', authMiddleware, (_req: Request, res: Response) => {
    res.status(405).json({
      jsonrpc: '2.0',
      error: { code: -32000, message: 'Method not allowed in stateless Streamable HTTP mode. Use POST /mcp.' },
      id: null,
    });
  });

  app.delete('/mcp', authMiddleware, (_req: Request, res: Response) => {
    res.status(405).json({
      jsonrpc: '2.0',
      error: { code: -32000, message: 'Session termination not required in stateless mode.' },
      id: null,
    });
  });

  return app;
}

// Start server when executed directly
const isDirectRun =
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').slice(-1)[0]);

if (isDirectRun) {
  const app = createMcpApp();
  app.listen(mcpConfig.port, mcpConfig.host, () => {
    console.log(`\n🔌 TWIGGY MCP Server (Streamable HTTP) running at http://${mcpConfig.host}:${mcpConfig.port}/mcp`);
    console.log(`   Info:         http://${mcpConfig.host}:${mcpConfig.port}/.well-known/mcp-info`);
    console.log(`   Commerce API: ${mcpConfig.commerceApiUrl}`);
    console.log(`   Tools:        ${MCP_TOOL_NAMES.length} verified tools registered\n`);
  });
}
