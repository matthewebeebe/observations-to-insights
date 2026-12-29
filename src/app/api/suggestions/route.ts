import Anthropic from '@anthropic-ai/sdk';
import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';
import { getSignedInUser, isOwner } from '@/lib/require-user';
import { buildSuggestionRequest } from '@/lib/suggestion-prompt';

// Load API key from .env.local directly as a workaround
function getApiKey(): string {
  // First try environment variable
  if (process.env.ANTHROPIC_API_KEY) {
    return process.env.ANTHROPIC_API_KEY;
  }

  // Fallback: read from .env.local file directly
  try {
    const envPath = path.join(process.cwd(), '.env.local');
    const envContent = fs.readFileSync(envPath, 'utf-8');
    const match = envContent.match(/ANTHROPIC_API_KEY=(.+)/);
    if (match && match[1]) {
      return match[1].trim();
    }
  } catch (e) {
    console.error('Could not read .env.local:', e);
  }

  throw new Error('ANTHROPIC_API_KEY not found');
}

// Initialize client lazily to ensure env vars are loaded
function getAnthropicClient() {
  const apiKey = getApiKey();
  return new Anthropic({ apiKey });
}

export async function POST(request: NextRequest) {
  const user = await getSignedInUser(request);
  if (user instanceof NextResponse) return user;

  try {
    const body = await request.json();
    const built = buildSuggestionRequest(body, isOwner(user));
    if ('error' in built) {
      return NextResponse.json({ error: built.error }, { status: 400 });
    }

    const anthropic = getAnthropicClient();
    // The beta client is used only because this SDK version types `effort` there
    const message = await anthropic.beta.messages.create({
      model: 'claude-sonnet-5-6',
      // This model always thinks first, and thinking counts toward max_tokens
      max_tokens: 8000,
      output_config: { effort: 'low' },
      ...(built.system ? { system: built.system } : {}),
      messages: [
        {
          role: 'user',
          content: built.prompt,
        },
      ],
    });

    // Extract text from response
    const textContent = message.content.find(block => block.type === 'text');
    const responseText = textContent ? textContent.text : '';

    if (!responseText.trim() || message.stop_reason === 'refusal' || message.stop_reason === 'max_tokens') {
      throw new Error(`Claude returned no usable answer (stop reason: ${message.stop_reason})`);
    }

    // Parse the response into individual suggestions (split by newlines)
    const suggestions = responseText
      .split('\n')
      .map(line => line.trim())
      .filter(line => line.length > 0)
      // Remove any leading bullets, numbers, or dashes
      .map(line => line.replace(/^[-•*]\s*/, '').replace(/^\d+[.)]\s*/, ''));

    return NextResponse.json({
      type: body.type,
      suggestions,
    });
  } catch (error) {
    console.error('Error generating suggestions:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json(
      { error: 'Failed to generate suggestions', details: errorMessage },
      { status: 500 }
    );
  }
}
