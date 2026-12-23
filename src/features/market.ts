// The catalogue on the Extensions page: MCP servers people use most, checked by hand. Adding one is a click; nothing here runs before that.
export type Offer = { name: string; title: string; by: string; about: string; group: 'Code' | 'Browser' | 'Design' | 'Docs' | 'Data' | 'Work' | 'Cloud'; url?: string; command?: string; args?: string[]; account?: boolean; site: string };

const REF = 'https://github.com/modelcontextprotocol/servers';

export const MARKET: Offer[] = [
  { name: 'github', title: 'GitHub', by: 'GitHub', about: 'Issues, pull requests, code search', group: 'Code', url: 'https://api.githubcopilot.com/mcp/', account: true, site: 'https://github.com/github/github-mcp-server' },
  { name: 'sentry', title: 'Sentry', by: 'Sentry', about: 'Errors from production', group: 'Code', url: 'https://mcp.sentry.dev/mcp', account: true, site: 'https://docs.sentry.io/product/sentry-mcp/' },
  { name: 'git', title: 'Git', by: 'Anthropic', about: 'Read and change a local repository', group: 'Code', command: 'uvx', args: ['mcp-server-git'], site: `${REF}/tree/main/src/git` },
  { name: 'deepwiki', title: 'DeepWiki', by: 'Cognition', about: 'Docs of public repositories', group: 'Code', url: 'https://mcp.deepwiki.com/mcp', site: 'https://docs.devin.ai/work-with-devin/deepwiki-mcp' },
  { name: 'next-devtools', title: 'Next.js DevTools', by: 'Vercel', about: 'Errors and routes of a Next.js app', group: 'Code', command: 'npx', args: ['-y', 'next-devtools-mcp@latest'], site: 'https://github.com/vercel/next-devtools-mcp' },
  { name: 'svelte', title: 'Svelte', by: 'Svelte', about: 'Svelte docs and code checks', group: 'Code', url: 'https://mcp.svelte.dev/mcp', site: 'https://svelte.dev/docs/mcp' },
  { name: 'huggingface', title: 'Hugging Face', by: 'Hugging Face', about: 'Models, datasets and papers', group: 'Code', url: 'https://huggingface.co/mcp', site: 'https://huggingface.co/docs/hub/agents-mcp' },

  { name: 'playwright', title: 'Playwright', by: 'Microsoft', about: 'A browser to test pages with', group: 'Browser', command: 'npx', args: ['-y', '@playwright/mcp@latest'], site: 'https://github.com/microsoft/playwright-mcp' },
  { name: 'chrome-devtools', title: 'Chrome DevTools', by: 'Google', about: 'Console, network and performance', group: 'Browser', command: 'npx', args: ['-y', 'chrome-devtools-mcp@latest'], site: 'https://github.com/ChromeDevTools/chrome-devtools-mcp' },

  { name: 'figma', title: 'Figma', by: 'Figma', about: 'Designs from the Figma app', group: 'Design', url: 'http://127.0.0.1:3845/mcp', site: 'https://help.figma.com/hc/en-us/articles/32132100833559' },
  { name: 'canva', title: 'Canva', by: 'Canva', about: 'Create and edit Canva designs', group: 'Design', url: 'https://mcp.canva.com/mcp', account: true, site: 'https://www.canva.dev/docs/connect/canva-mcp-server-setup/' },
  { name: 'webflow', title: 'Webflow', by: 'Webflow', about: 'Sites and content in Webflow', group: 'Design', url: 'https://mcp.webflow.com/mcp', account: true, site: 'https://developers.webflow.com/data/docs/ai-tools' },

  { name: 'context7', title: 'Context7', by: 'Upstash', about: 'Current library docs', group: 'Docs', url: 'https://mcp.context7.com/mcp', site: 'https://github.com/upstash/context7' },
  { name: 'microsoft-learn', title: 'Microsoft Learn', by: 'Microsoft', about: 'Microsoft and Azure docs', group: 'Docs', url: 'https://learn.microsoft.com/api/mcp', site: 'https://learn.microsoft.com/en-us/training/support/mcp' },
  { name: 'aws-docs', title: 'AWS Documentation', by: 'AWS', about: 'Search and read AWS docs', group: 'Docs', command: 'uvx', args: ['awslabs.aws-documentation-mcp-server@latest'], site: 'https://awslabs.github.io/mcp/servers/aws-documentation-mcp-server/' },
  { name: 'cloudflare-docs', title: 'Cloudflare Docs', by: 'Cloudflare', about: 'Search Cloudflare docs', group: 'Docs', url: 'https://docs.mcp.cloudflare.com/mcp', site: 'https://github.com/cloudflare/mcp-server-cloudflare' },
  { name: 'astro-docs', title: 'Astro Docs', by: 'Astro', about: 'Search Astro docs', group: 'Docs', url: 'https://mcp.docs.astro.build/mcp', site: 'https://docs.astro.build/en/guides/build-with-ai/' },
  { name: 'exa', title: 'Exa', by: 'Exa', about: 'Web and code search', group: 'Docs', url: 'https://mcp.exa.ai/mcp', site: 'https://docs.exa.ai/reference/exa-mcp' },
  { name: 'fetch', title: 'Fetch', by: 'Anthropic', about: 'Read a web page as text', group: 'Docs', command: 'uvx', args: ['mcp-server-fetch'], site: `${REF}/tree/main/src/fetch` },

  { name: 'supabase', title: 'Supabase', by: 'Supabase', about: 'Projects, tables and SQL', group: 'Data', url: 'https://mcp.supabase.com/mcp', account: true, site: 'https://supabase.com/docs/guides/getting-started/mcp' },
  { name: 'neon', title: 'Neon', by: 'Neon', about: 'Postgres branches and queries', group: 'Data', url: 'https://mcp.neon.tech/mcp', account: true, site: 'https://neon.com/docs/ai/neon-mcp-server' },
  { name: 'prisma', title: 'Prisma', by: 'Prisma', about: 'Postgres databases and migrations', group: 'Data', url: 'https://mcp.prisma.io/mcp', account: true, site: 'https://www.prisma.io/docs/postgres/integrations/mcp-server' },

  { name: 'linear', title: 'Linear', by: 'Linear', about: 'Issues and projects', group: 'Work', url: 'https://mcp.linear.app/mcp', account: true, site: 'https://linear.app/docs/mcp' },
  { name: 'notion', title: 'Notion', by: 'Notion', about: 'Pages and databases', group: 'Work', url: 'https://mcp.notion.com/mcp', account: true, site: 'https://developers.notion.com/docs/mcp' },
  { name: 'slack', title: 'Slack', by: 'Slack', about: 'Messages and channels', group: 'Work', url: 'https://mcp.slack.com/mcp', account: true, site: 'https://docs.slack.dev/ai/mcp-server' },
  { name: 'atlassian', title: 'Atlassian', by: 'Atlassian', about: 'Jira and Confluence', group: 'Work', url: 'https://mcp.atlassian.com/v1/mcp', account: true, site: 'https://www.atlassian.com/platform/remote-mcp-server' },
  { name: 'asana', title: 'Asana', by: 'Asana', about: 'Tasks and projects', group: 'Work', url: 'https://mcp.asana.com/v2/mcp', account: true, site: 'https://developers.asana.com/docs/using-asanas-mcp-server' },
  { name: 'monday', title: 'monday.com', by: 'monday.com', about: 'Boards and items', group: 'Work', url: 'https://mcp.monday.com/mcp', account: true, site: 'https://developer.monday.com/apps/docs/mondaycom-mcp-integration' },
  { name: 'intercom', title: 'Intercom', by: 'Intercom', about: 'Conversations and contacts', group: 'Work', url: 'https://mcp.intercom.com/mcp', account: true, site: 'https://developers.intercom.com/docs/guides/mcp' },
  { name: 'stripe', title: 'Stripe', by: 'Stripe', about: 'Payments, customers and docs', group: 'Work', url: 'https://mcp.stripe.com', account: true, site: 'https://docs.stripe.com/mcp' },
  { name: 'paypal', title: 'PayPal', by: 'PayPal', about: 'Invoices, orders and payments', group: 'Work', url: 'https://mcp.paypal.com/mcp', account: true, site: 'https://docs.paypal.ai/developer/tools/ai/mcp-quickstart' },
  { name: 'memory', title: 'Memory', by: 'Anthropic', about: 'A small knowledge graph', group: 'Work', command: 'npx', args: ['-y', '@modelcontextprotocol/server-memory'], site: `${REF}/tree/main/src/memory` },
  { name: 'sequential-thinking', title: 'Sequential Thinking', by: 'Anthropic', about: 'Step by step problem solving', group: 'Work', command: 'npx', args: ['-y', '@modelcontextprotocol/server-sequential-thinking'], site: `${REF}/tree/main/src/sequentialthinking` },

  { name: 'vercel', title: 'Vercel', by: 'Vercel', about: 'Projects and deployments', group: 'Cloud', url: 'https://mcp.vercel.com', account: true, site: 'https://vercel.com/docs/mcp/vercel-mcp' },
  { name: 'netlify', title: 'Netlify', by: 'Netlify', about: 'Sites and deploys', group: 'Cloud', command: 'npx', args: ['-y', '@netlify/mcp'], site: 'https://github.com/netlify/netlify-mcp' },
];
