import { initEmbeddingExtension } from "./embed-init";
import { searchWorkspace, type RagHit, type SearchWorkspaceOptions } from "./rag";

export interface RetrievedDocument {
  /** Stable composite identifier (e.g. "chunk:42", "page:7"). */
  id: string;
  kind: RagHit["kind"];
  refId: number;
  pageId: number | null;
  sourceId: number | null;
  title: string;
  /** Full content when available, falling back to snippet. */
  content: string;
  snippet: string;
  score: number;
}

export interface WorkspaceRetrieverOptions {
  userId: string;
  limit?: number;
  mode?: SearchWorkspaceOptions["mode"];
}

export type WorkspaceRetriever = (query: string) => Promise<RetrievedDocument[]>;

/**
 * Ensures pgvector is initialized before running retrieval outside the main HTTP server
 * (e.g. in standalone evaluation scripts). Safe to call multiple times.
 */
export async function ensureRetrieverReady(): Promise<void> {
  await initEmbeddingExtension();
}

function toRetrievedDocument(hit: RagHit): RetrievedDocument {
  return {
    id: `${hit.kind}:${hit.refId}`,
    kind: hit.kind,
    refId: hit.refId,
    pageId: hit.pageId,
    sourceId: hit.sourceId,
    title: hit.title,
    content: hit.content ?? hit.snippet,
    snippet: hit.snippet,
    score: hit.score,
  };
}

/**
 * Direct retrieval function that queries the workspace RAG pipeline and returns
 * normalized documents with full content for evaluation.
 */
export async function retrieveWorkspaceDocuments(
  userId: string,
  query: string,
  options: Omit<WorkspaceRetrieverOptions, "userId"> = {},
): Promise<RetrievedDocument[]> {
  const hits = await searchWorkspace(userId, query, {
    limit: options.limit ?? 12,
    mode: options.mode ?? "hybrid",
    includeContent: true,
  });
  return hits.map(toRetrievedDocument);
}

/**
 * Factory returning a bound `(query: string) => Promise<RetrievedDocument[]>`
 * adapter for use in evaluation runners.
 */
export function createWorkspaceRetriever(
  options: WorkspaceRetrieverOptions,
): WorkspaceRetriever {
  const { userId, limit, mode } = options;
  return (query: string) => retrieveWorkspaceDocuments(userId, query, { limit, mode });
}
