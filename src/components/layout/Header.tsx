'use client';

import Link from 'next/link';
import { LoginButton } from '@/components/auth/LoginButton';
import { useIsOwner } from '@/lib/use-is-owner';

interface HeaderProps {
  projectName?: string;
  // Makes the project name a button, for getting back to the board from an open card
  onProjectClick?: () => void;
}

export function Header({ projectName, onProjectClick }: HeaderProps) {
  const isOwner = useIsOwner();

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex h-14 max-w-screen-2xl items-center px-4">
        <div className="flex items-center gap-4">
          <Link
            href="/dashboard"
            className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="10" />
              <path d="M12 16v-4" />
              <path d="M12 8h.01" />
            </svg>
            <span className="hidden sm:inline">Observations to Insights</span>
          </Link>

          {projectName && (
            <>
              <span className="text-muted-foreground/50">/</span>
              {onProjectClick ? (
                <button
                  onClick={onProjectClick}
                  title="Back to all cards"
                  className="text-sm font-medium truncate max-w-[200px] text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  {projectName}
                </button>
              ) : (
                <span className="text-sm font-medium truncate max-w-[200px]">
                  {projectName}
                </span>
              )}
            </>
          )}
        </div>

        <div className="flex flex-1 items-center justify-end gap-4">
          {isOwner && (
            <Link
              href="/settings"
              aria-label="Prompt settings"
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </Link>
          )}
          <LoginButton />
        </div>
      </div>
    </header>
  );
}
