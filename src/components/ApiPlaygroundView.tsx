/**
 * Programmatic REST API Playground & Draft 2020-12 JSON Schema Viewer.
 * Lets developers test all /api/v1/* endpoints live, inspect the formal JSON Schema,
 * and copy ready-to-run curl, TypeScript, and Python snippets.
 */

import { useEffect, useState } from 'react';
import { Check, Copy, Play } from 'lucide-react';

interface EndpointSpec {
  id: string;
  method: 'GET' | 'POST';
  path: string;
  title: string;
  description: string;
  defaultBody?: string;
}

const ENDPOINTS: EndpointSpec[] = [
  {
    id: 'lookup',
    method: 'POST',
    path: '/api/v1/lookup',
    title: 'Lookup Lemma',
    description:
      'Unified lexical and paradigm lookup for any Greek noun, adjective, pronoun, verb, participle, indeclinable, or gloss-only lemma—returning declension tables or six principal parts & conjugation matrices, plus any attested homographs (optional partOfSpeech disambiguation).',
    defaultBody: JSON.stringify(
      { lemma: 'ὁράω', dialectMode: 'attic', quantityMode: 'macrons', allowAiFallback: false },
      null,
      2,
    ),
  },
  {
    id: 'lemmatize',
    method: 'POST',
    path: '/api/v1/lemmatize',
    title: 'Lemmatize Token',
    description: 'Resolves any inflected Attic, Koine, uncontracted, or Beta Code Greek form to ranked candidate lemmas and morphological parses.',
    defaultBody: JSON.stringify(
      { token: 'οἴδαμεν', dialectMode: 'koine', allowAiFallback: false },
      null,
      2,
    ),
  },
  {
    id: 'analyze-excerpt',
    method: 'POST',
    path: '/api/v1/analyze-excerpt',
    title: 'Analyze Multi-Word Excerpt',
    description: 'Analyzes morphological, phonological, accentual/sandhi, crasis, elision, and orthographic phenomena across connected Greek text (syntax out of scope).',
    defaultBody: JSON.stringify(
      {
        text: 'ἄνθρωπός τις ἀγαθὸς κἀγὼ καθ’ ἡμέραν τἀγαθὰ πράττομεν.',
        dialectMode: 'attic',
        allowAiFallback: false,
      },
      null,
      2,
    ),
  },
  {
    id: 'lexicon',
    method: 'GET',
    path: '/api/v1/lexicon?source=open-corpus&q=%CE%B4%CE%B7%CE%BC%CE%BF%CE%BA%CF%81%CE%B1%CF%84&limit=15',
    title: 'Search Unified Lexicon Index',
    description: 'Paginated search across curated (~600), Firestore curator overrides, and the 103k+ SQLite open-corpus lexicon (source=all|curated|open-corpus|koine, pos, q, offset, limit).',
  },
  {
    id: 'about',
    method: 'GET',
    path: '/api/v1/about',
    title: 'Accuracy, Provenance & Methodology',
    description: 'Returns four provenance tiers (curated-lexicon, open-corpus, deterministic-rules, ai-assisted), live SQLite & override counts, Unicode policy, and open-corpus bibliography.',
  },
  {
    id: 'schema',
    method: 'GET',
    path: '/api/v1/schema',
    title: 'Fetch JSON Schema (Draft 2020-12 · v1.2.0)',
    description: 'Returns the complete formal JSON Schema (v1.2.0) governing all Grammatikē programmatic responses.',
  },
];

export function ApiPlaygroundView() {
  const [selectedId, setSelectedId] = useState<string>('lookup');
  const endpoint = ENDPOINTS.find((e) => e.id === selectedId) ?? ENDPOINTS[0];

  const [requestBody, setRequestBody] = useState<string>(endpoint.defaultBody ?? '');
  const [responseStatus, setResponseStatus] = useState<number | null>(null);
  const [responseText, setResponseText] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [snippetLang, setSnippetLang] = useState<'curl' | 'ts' | 'py'>('curl');
  const [copied, setCopied] = useState<'snippet' | 'response' | 'schema' | null>(null);
  const [schemaJson, setSchemaJson] = useState<string>('');

  useEffect(() => {
    setRequestBody(endpoint.defaultBody ?? '');
    setResponseStatus(null);
    setResponseText('');
  }, [endpoint.id, endpoint.defaultBody]);

  useEffect(() => {
    fetch('/api/v1/schema')
      .then((r) => r.json())
      .then((data) => setSchemaJson(JSON.stringify(data, null, 2)))
      .catch(() => setSchemaJson('Unable to load schema from /api/v1/schema.'));
  }, []);

  const runRequest = async () => {
    setLoading(true);
    setResponseStatus(null);
    try {
      const init: RequestInit =
        endpoint.method === 'POST'
          ? {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: requestBody,
            }
          : { method: 'GET' };

      const res = await fetch(endpoint.path, init);
      setResponseStatus(res.status);
      const data = await res.json();
      setResponseText(JSON.stringify(data, null, 2));
    } catch (err) {
      setResponseText(JSON.stringify({ error: err instanceof Error ? err.message : 'Request failed' }, null, 2));
    } finally {
      setLoading(false);
    }
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const fullUrl = `${origin}${endpoint.path}`;

  const snippet =
    snippetLang === 'curl'
      ? endpoint.method === 'POST'
        ? `curl -X POST "${fullUrl}" \\\n  -H "Content-Type: application/json" \\\n  -d '${requestBody.replace(/\n\s*/g, ' ')}'`
        : `curl "${fullUrl}"`
      : snippetLang === 'ts'
        ? endpoint.method === 'POST'
          ? `const res = await fetch("${fullUrl}", {\n  method: "POST",\n  headers: { "Content-Type": "application/json" },\n  body: JSON.stringify(${requestBody}),\n});\nconst data = await res.json();`
          : `const res = await fetch("${fullUrl}");\nconst data = await res.json();`
        : endpoint.method === 'POST'
          ? `import requests\n\nres = requests.post(\n    "${fullUrl}",\n    json=${requestBody.replace(/true/g, 'True').replace(/false/g, 'False')},\n)\nprint(res.json())`
          : `import requests\n\nres = requests.get("${fullUrl}")\nprint(res.json())`;

  const copyText = (text: string, tag: 'snippet' | 'response' | 'schema') => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(tag);
      setTimeout(() => setCopied(null), 1500);
    });
  };

  return (
    <div className="space-y-6">
      <header className="bg-surface border border-border-subtle rounded p-5 space-y-1.5">
        <h1 className="font-serif text-[28px] font-semibold text-ink leading-tight text-balance">
          Programmatic REST API &amp; JSON Schema
        </h1>
        <p className="text-[13.5px] font-sans text-ink-muted leading-relaxed max-w-3xl">
          All morphological operations exposed by the Grammatikē workbench are available over versioned JSON REST
          endpoints validated against a formal Draft 2020-12 JSON Schema (<code className="font-mono text-[12px] text-attic">GET /api/v1/schema</code>).
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-5 items-start">
        {/* Endpoint Selector */}
        <nav className="bg-surface border border-border-subtle rounded divide-y divide-border-subtle">
          {ENDPOINTS.map((ep) => {
            const active = ep.id === endpoint.id;
            return (
              <button
                key={ep.id}
                type="button"
                onClick={() => setSelectedId(ep.id)}
                className={`w-full text-left px-3.5 py-3 transition-colors cursor-pointer ${
                  active ? 'bg-attic-subtle/70' : 'hover:bg-surface-muted/60'
                }`}
              >
                <div className="flex items-center gap-2 font-mono text-[11px]">
                  <span className={ep.method === 'POST' ? 'text-attic font-semibold' : 'text-koine font-semibold'}>
                    {ep.method}
                  </span>
                  <span className="text-ink truncate">{ep.path.split('?')[0]}</span>
                </div>
                <div className="text-[12.5px] font-sans font-medium text-ink mt-0.5">{ep.title}</div>
              </button>
            );
          })}
        </nav>

        {/* Live Request / Response Workbench */}
        <div className="space-y-4 min-w-0">
          <section className="bg-surface border border-border-subtle rounded p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-mono text-[12.5px] text-ink">
                  <span className="font-semibold text-attic mr-2">{endpoint.method}</span>
                  {endpoint.path}
                </div>
                <p className="text-[12.5px] font-sans text-ink-muted mt-0.5">{endpoint.description}</p>
              </div>
              <button
                type="button"
                onClick={runRequest}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12.5px] font-sans font-medium bg-attic text-white rounded hover:bg-attic-hover disabled:opacity-45 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{loading ? 'Executing…' : 'Execute Live'}</span>
              </button>
            </div>

            {endpoint.method === 'POST' && (
              <div className="space-y-1">
                <label className="text-[11px] font-sans font-semibold uppercase tracking-wider text-ink-muted">
                  Request Body (JSON)
                </label>
                <textarea
                  value={requestBody}
                  onChange={(e) => setRequestBody(e.target.value)}
                  rows={6}
                  className="w-full font-mono text-[12.5px] leading-relaxed p-3 bg-canvas border border-border-strong rounded focus:outline-none focus:border-attic text-ink"
                />
              </div>
            )}

            {/* Code Snippets */}
            <div className="space-y-1.5 pt-2 border-t border-border-subtle">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3 text-[11.5px] font-sans">
                  {(['curl', 'ts', 'py'] as const).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => setSnippetLang(lang)}
                      className={`cursor-pointer ${
                        snippetLang === lang ? 'text-attic font-semibold underline underline-offset-4' : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {lang === 'curl' ? 'cURL' : lang === 'ts' ? 'TypeScript' : 'Python'}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => copyText(snippet, 'snippet')}
                  className="inline-flex items-center gap-1 text-[11.5px] font-sans text-ink-muted hover:text-ink cursor-pointer"
                >
                  {copied === 'snippet' ? <Check className="w-3.5 h-3.5 text-koine" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied === 'snippet' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <pre className="p-3 bg-canvas border border-border-subtle rounded text-[12px] font-mono text-ink overflow-x-auto leading-relaxed">
                {snippet}
              </pre>
            </div>

            {/* Live Response */}
            {responseText && (
              <div className="space-y-1.5 pt-2 border-t border-border-subtle">
                <div className="flex items-center justify-between text-[11.5px] font-sans">
                  <span className="font-semibold uppercase tracking-wider text-ink-muted">
                    Response{' '}
                    {responseStatus !== null && (
                      <span className={`font-mono tabular-nums ml-1 ${responseStatus < 300 ? 'text-koine' : 'text-irregular'}`}>
                        HTTP {responseStatus}
                      </span>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(responseText, 'response')}
                    className="inline-flex items-center gap-1 text-ink-muted hover:text-ink cursor-pointer"
                  >
                    {copied === 'response' ? <Check className="w-3.5 h-3.5 text-koine" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied === 'response' ? 'Copied' : 'Copy JSON'}</span>
                  </button>
                </div>
                <pre className="p-3 bg-canvas border border-border-subtle rounded text-[12px] font-mono text-ink overflow-auto max-h-[420px] leading-relaxed">
                  {responseText}
                </pre>
              </div>
            )}
          </section>

          {/* Formal JSON Schema Viewer */}
          <section className="bg-surface border border-border-subtle rounded overflow-hidden">
            <div className="px-4 py-2.5 bg-surface-muted/70 border-b border-border-subtle flex items-center justify-between gap-2">
              <h2 className="text-[13px] font-sans font-semibold text-ink">
                Canonical JSON Schema{' '}
                <span className="font-mono text-[11.5px] font-normal text-ink-subtle">· Draft 2020-12 · /api/v1/schema</span>
              </h2>
              <button
                type="button"
                onClick={() => copyText(schemaJson, 'schema')}
                className="inline-flex items-center gap-1 text-[11.5px] font-sans text-ink-muted hover:text-ink cursor-pointer"
              >
                {copied === 'schema' ? <Check className="w-3.5 h-3.5 text-koine" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied === 'schema' ? 'Copied' : 'Copy Schema'}</span>
              </button>
            </div>
            <pre className="p-4 bg-canvas/50 text-[12px] font-mono text-ink overflow-auto max-h-[420px] leading-relaxed">
              {schemaJson || 'Loading schema…'}
            </pre>
          </section>
        </div>
      </div>
    </div>
  );
}
