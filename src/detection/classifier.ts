import Anthropic from '@anthropic-ai/sdk';
import type { BlockType, BlockResponse } from '../shared/types.js';

interface ClassificationResult {
  blockType: BlockType;
  confidence: number;
  reasoning: string;
  recommendedResponse: BlockResponse;
}

const RESPONSE_MAP: Record<BlockType, BlockResponse> = {
  'captcha': 'human-handoff',
  'ip-ban': 'rotate-proxy',
  'js-challenge': 'change-fingerprint',
  'rate-limit': 'retry-later',
  'not-blocked': 'clear',
  'unknown': 'human-handoff',
};

export async function classifyBlock(
  pageTitle: string,
  pageText: string,
  url: string,
  apiKey: string,
): Promise<ClassificationResult> {
  const client = new Anthropic({ apiKey });

  const prompt = `You are an expert in browser automation and bot detection. Classify the block/challenge on this webpage.

URL: ${url}
Page title: ${pageTitle}
Page text (first 1200 chars): ${pageText.slice(0, 1200)}

Classify the block type. Return ONLY valid JSON, no markdown:
{
  "blockType": "<captcha|ip-ban|js-challenge|rate-limit|not-blocked|unknown>",
  "confidence": <0-100>,
  "reasoning": "<one sentence explaining the classification>",
  "recommendedResponse": "<retry-later|human-handoff|rotate-proxy|change-fingerprint|clear>"
}`;

  const message = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 256,
    messages: [{ role: 'user', content: prompt }],
  });

  const block = message.content[0];
  if (!block || block.type !== 'text') {
    return {
      blockType: 'unknown',
      confidence: 0,
      reasoning: 'Claude response was unexpected',
      recommendedResponse: 'human-handoff',
    };
  }

  try {
    const jsonMatch = block.text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('No JSON');
    const parsed = JSON.parse(jsonMatch[0]) as ClassificationResult;
    // Ensure valid blockType
    const validTypes: BlockType[] = ['captcha', 'ip-ban', 'js-challenge', 'rate-limit', 'not-blocked', 'unknown'];
    if (!validTypes.includes(parsed.blockType)) parsed.blockType = 'unknown';
    parsed.recommendedResponse = RESPONSE_MAP[parsed.blockType];
    return parsed;
  } catch {
    return {
      blockType: 'unknown',
      confidence: 50,
      reasoning: block.text.slice(0, 100),
      recommendedResponse: 'human-handoff',
    };
  }
}
