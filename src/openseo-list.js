// OpenSEO tools the public MCP exposes (Ben, 2026-12-24: "free stuff to public too"). Each costs us
// nothing (our own scrapes, the Keyword Planner API, our observation store) and reads no client data:
// every call runs in the sandbox "Public MCP" project. Left out on purpose: get_local_rank_grid (dozens
// of Maps scrapes per call), explore_prompt and every AI-visibility tool (paid LLM calls), and anything
// bound to a real project (Search Console, GA4, saved keywords, rank trackers, audits, reports, context).
export const PUBLIC_OPENSEO = [
  "research_keywords",
  "get_keyword_metrics",
  "search_serp_locations",
  "get_serp_results",
  "find_serp_competitors",
  "get_local_serp_results",
  "search_local_businesses",
  "list_business_categories",
  "get_business_profile",
  "get_business_reviews",
  "get_business_updates",
  "get_google_business_questions",
  "get_domain_overview",
  "get_domain_keyword_suggestions",
  "get_ranked_keywords",
  "get_backlinks_overview",
  "get_backlinks_profile",
];
