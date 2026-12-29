import { NextRequest, NextResponse } from 'next/server';
import { getSignedInUser, isOwner } from '@/lib/require-user';

// Tells the app whether the signed-in user is the owner, who can customize prompts
export async function POST(request: NextRequest) {
  const user = await getSignedInUser(request);
  if (user instanceof NextResponse) return user;
  return NextResponse.json({ isOwner: isOwner(user) });
}
