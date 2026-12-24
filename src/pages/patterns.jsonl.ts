import data from '../../data/patterns.jsonl?raw';

export const GET = () => new Response(data, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8' } });
