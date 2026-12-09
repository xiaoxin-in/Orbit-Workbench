declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    LLM_BASE_URL?: string;
    LLM_API_KEY?: string;
    LLM_MODEL?: string;
    LLM_VISION_MODEL?: string;
    SEARCH_PROVIDER?: string;
    SEARCH_API_KEY?: string;
    GITHUB_TOKEN?: string;
  }
}
