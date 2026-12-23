// without docs-assistant set up, the site hides its Ask button
export const hasAssistant = Boolean(process.env.DOCS_ASSISTANT_URL && process.env.DOCS_ASSISTANT_API_KEY);
